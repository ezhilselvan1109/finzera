import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  getDaysInMonth,
  getMonthBounds,
  getWeekBounds,
  nowUtcIso,
  parsePeriodMonth,
  parseUtcIsoTimestamp,
  todayLocalDate,
  type LocalDate,
  type WeekStartDay,
} from '@core/domain/LocalDate';
import {
  addMinorUnits,
  subtractMinorUnits,
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import type { SQLiteConnection } from '@database/types';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import {
  evaluateHomeMultiCurrencyValuation,
  resolveTransactionReportingAmount,
  type FxRateEntry,
  type HomeMultiCurrencyValuationSummary,
} from '@features/fx/domain/FxConversionPolicy';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import {
  DEFAULT_FX_REFRESH_METADATA,
  type ApplicationSettingsRepository,
  type FxRefreshMetadata,
} from '@features/settings/repositories/ApplicationSettingsRepository';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import type {
  CurrencyCashflowSubtotal,
  TransactionQueryRepository,
} from '@features/transactions/repositories/TransactionQueryRepository';

export type HomePeriodOption = 'TODAY' | 'WEEK' | 'MONTH' | 'YEAR';

export interface HomeAccountBucket {
  readonly currencyCode: string;
  readonly liquidAssetsMinor: MoneyMinorUnits;
  readonly cardOutstandingMinor: MoneyMinorUnits;
  readonly netBalanceMinor: MoneyMinorUnits;
}

export interface HomeDebtBucket {
  readonly currencyCode: string;
  readonly lentMinor: MoneyMinorUnits;
  readonly borrowedMinor: MoneyMinorUnits;
}

export interface HomeCashflowValuation {
  readonly consolidatedAvailable: boolean;
  readonly consolidatedIncomeMinor: MoneyMinorUnits;
  readonly consolidatedExpenseMinor: MoneyMinorUnits;
  readonly consolidatedNetSavingsMinor: MoneyMinorUnits;
  readonly missingHistoricalPairs: readonly string[];
}

export interface HomeDashboardSnapshot {
  readonly period: HomePeriodOption;
  readonly periodStart: LocalDate;
  readonly periodEnd: LocalDate;
  readonly reportingCurrencyCode: string;
  readonly balanceBuckets: readonly HomeAccountBucket[];
  readonly primaryBalanceBucket: HomeAccountBucket;
  readonly balanceFxUnavailable: boolean;
  readonly valuation: HomeMultiCurrencyValuationSummary;
  readonly cashflowByCurrency: readonly CurrencyCashflowSubtotal[];
  readonly primaryCashflow: CurrencyCashflowSubtotal;
  readonly cashflowFxUnavailable: boolean;
  readonly cashflowValuation: HomeCashflowValuation;
  readonly fxRefreshMetadata: FxRefreshMetadata;
  readonly fxRates: readonly FxRateEntry[];
  readonly activeAccounts: readonly AccountRecord[];
  readonly recentTransactions: readonly TransactionRecord[];
  readonly debtBuckets: readonly HomeDebtBucket[];
  readonly activeDebtCount: number;
  readonly activeBudgetsCount: number;
  readonly unreadNotificationsCount: number;
}

export function resolveHomePeriodBounds(
  period: HomePeriodOption,
  today: LocalDate,
  weekStartsOn: WeekStartDay,
  firstDayOfMonth: number
): { startDate: LocalDate; endDate: LocalDate } {
  if (period === 'TODAY') {
    return { startDate: today, endDate: today };
  }
  if (period === 'WEEK') {
    const w = getWeekBounds(today, weekStartsOn);
    return { startDate: w.start, endDate: w.end };
  }
  if (period === 'YEAR') {
    const year = today.slice(0, 4);
    return {
      startDate: `${year}-01-01` as LocalDate,
      endDate: `${year}-12-31` as LocalDate,
    };
  }

  // MONTH honoring regional firstDayOfMonth (1..28)
  const clampedStartDay = Math.max(1, Math.min(28, Math.trunc(firstDayOfMonth || 1)));
  if (clampedStartDay === 1) {
    const m = getMonthBounds(parsePeriodMonth(today.slice(0, 7)));
    return { startDate: m.start, endDate: m.end };
  }

  const dayOfMonth = Number(today.slice(8, 10));
  const yearNum = Number(today.slice(0, 4));
  const monthNum = Number(today.slice(5, 7));
  let cycleStartMonthDate: LocalDate;
  if (dayOfMonth >= clampedStartDay) {
    const maxDay = getDaysInMonth(yearNum, monthNum);
    const dd = String(Math.min(clampedStartDay, maxDay)).padStart(2, '0');
    cycleStartMonthDate = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-${dd}` as LocalDate;
  } else {
    const firstOfThisMonth = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-01` as LocalDate;
    const prevMonthFirst = addMonthsToLocalDate(firstOfThisMonth, -1, clampedStartDay);
    cycleStartMonthDate = prevMonthFirst;
  }
  const nextCycleStart = addMonthsToLocalDate(cycleStartMonthDate, 1, clampedStartDay);
  const endDate = addDaysToLocalDate(nextCycleStart, -1);
  return { startDate: cycleStartMonthDate, endDate };
}

export function buildHomeBalanceBuckets(accounts: readonly AccountRecord[]): HomeAccountBucket[] {
  const byCurrency = new Map<string, { liquid: MoneyMinorUnits; cardDue: MoneyMinorUnits }>();
  for (const acc of accounts) {
    if (acc.isArchived) continue;
    const existing = byCurrency.get(acc.currencyCode) ?? {
      liquid: toMoneyMinorUnits(0),
      cardDue: toMoneyMinorUnits(0),
    };
    if (acc.accountType === 'CREDIT_CARD') {
      existing.cardDue = addMinorUnits(existing.cardDue, acc.outstandingMinor);
    } else {
      existing.liquid = addMinorUnits(existing.liquid, acc.currentBalanceMinor);
    }
    byCurrency.set(acc.currencyCode, existing);
  }

  return Array.from(byCurrency.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, sums]) => ({
      currencyCode,
      liquidAssetsMinor: sums.liquid,
      cardOutstandingMinor: sums.cardDue,
      netBalanceMinor: subtractMinorUnits(sums.liquid, sums.cardDue),
    }));
}

interface DebtAggSqlRow {
  direction: 'LENDING' | 'BORROWING';
  currency_code: string;
  total_remaining: number;
  cnt: number;
}

export class HomeDashboardUseCase {
  constructor(
    private readonly connection: SQLiteConnection,
    private readonly accountRepo: AccountRepository,
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly fxRateRepo?: FxRateRepository,
    private readonly settingsRepo?: ApplicationSettingsRepository
  ) {}

  async getSnapshot(params: {
    readonly period: HomePeriodOption;
    readonly reportingCurrencyCode: string;
    readonly weekStartsOn: WeekStartDay;
    readonly firstDayOfMonth: number;
    readonly referenceDate?: LocalDate;
  }): Promise<HomeDashboardSnapshot> {
    const today = params.referenceDate ?? todayLocalDate();
    const referenceNowUtc = parseUtcIsoTimestamp(nowUtcIso());
    const { startDate, endDate } = resolveHomePeriodBounds(
      params.period,
      today,
      params.weekStartsOn,
      params.firstDayOfMonth
    );

    const [
      activeAccounts,
      periodLedger,
      recentTransactions,
      debtRows,
      notifRow,
      budgetRow,
      fxRates,
      fxRefreshMetadata,
    ] = await Promise.all([
      this.accountRepo.listAll({ includeArchived: false }),
      this.txQueryRepo.queryLedger({
        startDate,
        endDate,
        limit: 1000,
        skipTagLoad: true,
      }),
      this.txQueryRepo.listRecentTransactions(5),
      this.connection.getAllAsync<DebtAggSqlRow>(
        `SELECT d.direction, a.currency_code, COALESCE(SUM(d.remaining_minor), 0) AS total_remaining, COUNT(*) AS cnt
         FROM debts d
         INNER JOIN accounts a ON a.id = d.account_id
         WHERE d.deleted_at_utc IS NULL AND d.status <> 'SETTLED'
         GROUP BY d.direction, a.currency_code;`
      ),
      this.connection.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM notifications WHERE is_read = 0;`
      ),
      this.connection.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM budgets WHERE is_active = 1;`
      ),
      this.fxRateRepo ? this.fxRateRepo.listAll() : Promise.resolve<FxRateEntry[]>([]),
      this.settingsRepo
        ? this.settingsRepo.loadFxRefreshMetadata()
        : Promise.resolve(DEFAULT_FX_REFRESH_METADATA),
    ]);

    const cashflowByCurrency = periodLedger.cashflowByCurrency;
    const balanceBuckets = buildHomeBalanceBuckets(activeAccounts);

    // OD-012 + Contract 2A + 3A + 4A current valuation
    const valuation = evaluateHomeMultiCurrencyValuation({
      accounts: activeAccounts,
      reportingCurrencyCode: params.reportingCurrencyCode,
      rates: fxRates,
      referenceNowUtc,
    });

    const primaryBalanceBucket: HomeAccountBucket = valuation.consolidatedAvailable
      ? {
          currencyCode: params.reportingCurrencyCode,
          liquidAssetsMinor:
            valuation.consolidatedLiquidAssetsMinor ?? toMoneyMinorUnits(0),
          cardOutstandingMinor:
            valuation.consolidatedCardOutstandingMinor ?? toMoneyMinorUnits(0),
          netBalanceMinor:
            valuation.consolidatedNetBalanceMinor ?? toMoneyMinorUnits(0),
        }
      : balanceBuckets.find((b) => b.currencyCode === params.reportingCurrencyCode) ?? {
          currencyCode: params.reportingCurrencyCode,
          liquidAssetsMinor: toMoneyMinorUnits(0),
          cardOutstandingMinor: toMoneyMinorUnits(0),
          netBalanceMinor: toMoneyMinorUnits(0),
        };
    const balanceFxUnavailable = !valuation.consolidatedAvailable;

    // Historical period cashflow conversion strictly via immutable snapshots + Rule 3H-ExactDate
    let cashflowConsolidatedAvailable = true;
    let totalIncMinor = toMoneyMinorUnits(0);
    let totalExpMinor = toMoneyMinorUnits(0);
    const missingHistSet = new Set<string>();

    for (const tx of periodLedger.items) {
      if (tx.txType !== 'EXPENSE' && tx.txType !== 'INCOME' && tx.txType !== 'REFUND') {
        continue;
      }
      const res = resolveTransactionReportingAmount({
        transaction: tx,
        targetReportingCurrencyCode: params.reportingCurrencyCode,
        rates: fxRates,
        referenceNowUtc,
      });
      if (!res.available) {
        cashflowConsolidatedAvailable = false;
        missingHistSet.add(`${res.sourceCurrencyCode}/${res.targetCurrencyCode} (${res.txDate})`);
        continue;
      }
      if (tx.txType === 'INCOME') {
        totalIncMinor = addMinorUnits(totalIncMinor, res.amountMinor);
      } else if (tx.txType === 'EXPENSE') {
        totalExpMinor = addMinorUnits(totalExpMinor, res.amountMinor);
      } else if (tx.txType === 'REFUND') {
        totalExpMinor = subtractMinorUnits(totalExpMinor, res.amountMinor);
      }
    }

    const cashflowValuation: HomeCashflowValuation = cashflowConsolidatedAvailable
      ? {
          consolidatedAvailable: true,
          consolidatedIncomeMinor: totalIncMinor,
          consolidatedExpenseMinor: totalExpMinor,
          consolidatedNetSavingsMinor: subtractMinorUnits(totalIncMinor, totalExpMinor),
          missingHistoricalPairs: [],
        }
      : {
          consolidatedAvailable: false,
          consolidatedIncomeMinor: toMoneyMinorUnits(0),
          consolidatedExpenseMinor: toMoneyMinorUnits(0),
          consolidatedNetSavingsMinor: toMoneyMinorUnits(0),
          missingHistoricalPairs: Array.from(missingHistSet),
        };

    const primaryCashflow: CurrencyCashflowSubtotal = cashflowValuation.consolidatedAvailable
      ? {
          currencyCode: params.reportingCurrencyCode,
          incomeMinor: cashflowValuation.consolidatedIncomeMinor,
          expenseMinor: cashflowValuation.consolidatedExpenseMinor,
          netSavingsMinor: cashflowValuation.consolidatedNetSavingsMinor,
        }
      : cashflowByCurrency.find((c) => c.currencyCode === params.reportingCurrencyCode) ?? {
          currencyCode: params.reportingCurrencyCode,
          incomeMinor: toMoneyMinorUnits(0),
          expenseMinor: toMoneyMinorUnits(0),
          netSavingsMinor: toMoneyMinorUnits(0),
        };
    const cashflowFxUnavailable = !cashflowValuation.consolidatedAvailable;

    const debtByCurrency = new Map<string, { lent: MoneyMinorUnits; borrowed: MoneyMinorUnits }>();
    let activeDebtCount = 0;
    for (const row of debtRows) {
      activeDebtCount += row.cnt ?? 0;
      const entry = debtByCurrency.get(row.currency_code) ?? {
        lent: toMoneyMinorUnits(0),
        borrowed: toMoneyMinorUnits(0),
      };
      const rem = toMoneyMinorUnits(row.total_remaining);
      if (row.direction === 'LENDING') {
        entry.lent = addMinorUnits(entry.lent, rem);
      } else {
        entry.borrowed = addMinorUnits(entry.borrowed, rem);
      }
      debtByCurrency.set(row.currency_code, entry);
    }

    const debtBuckets: HomeDebtBucket[] = Array.from(debtByCurrency.entries()).map(
      ([currencyCode, sums]) => ({
        currencyCode,
        lentMinor: sums.lent,
        borrowedMinor: sums.borrowed,
      })
    );

    return {
      period: params.period,
      periodStart: startDate,
      periodEnd: endDate,
      reportingCurrencyCode: params.reportingCurrencyCode,
      balanceBuckets,
      primaryBalanceBucket,
      balanceFxUnavailable,
      valuation,
      cashflowByCurrency,
      primaryCashflow,
      cashflowFxUnavailable,
      cashflowValuation,
      fxRefreshMetadata,
      fxRates,
      activeAccounts,
      recentTransactions,
      debtBuckets,
      activeDebtCount,
      activeBudgetsCount: budgetRow?.cnt ?? 0,
      unreadNotificationsCount: notifRow?.cnt ?? 0,
    };
  }
}
