import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  getDaysInMonth,
  getMonthBounds,
  getWeekBounds,
  parsePeriodMonth,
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

export interface HomeDashboardSnapshot {
  readonly period: HomePeriodOption;
  readonly periodStart: LocalDate;
  readonly periodEnd: LocalDate;
  readonly reportingCurrencyCode: string;
  readonly balanceBuckets: readonly HomeAccountBucket[];
  readonly primaryBalanceBucket: HomeAccountBucket;
  readonly balanceFxUnavailable: boolean;
  readonly cashflowByCurrency: readonly CurrencyCashflowSubtotal[];
  readonly primaryCashflow: CurrencyCashflowSubtotal;
  readonly cashflowFxUnavailable: boolean;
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
    private readonly txQueryRepo: TransactionQueryRepository
  ) {}

  async getSnapshot(params: {
    readonly period: HomePeriodOption;
    readonly reportingCurrencyCode: string;
    readonly weekStartsOn: WeekStartDay;
    readonly firstDayOfMonth: number;
    readonly referenceDate?: LocalDate;
  }): Promise<HomeDashboardSnapshot> {
    const today = params.referenceDate ?? todayLocalDate();
    const { startDate, endDate } = resolveHomePeriodBounds(
      params.period,
      today,
      params.weekStartsOn,
      params.firstDayOfMonth
    );

    const [activeAccounts, cashflowByCurrency, recentTransactions, debtRows, notifRow, budgetRow] =
      await Promise.all([
        this.accountRepo.listAll({ includeArchived: false }),
        this.txQueryRepo.getPeriodCashflowByCurrency(startDate, endDate),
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
      ]);

    // OD-012 + strict currency isolation (PHASE-03 never adds distinct currencies raw)
    const balanceBuckets = buildHomeBalanceBuckets(activeAccounts);
    const reportingBucket = balanceBuckets.find(
      (b) => b.currencyCode === params.reportingCurrencyCode
    ) ?? {
      currencyCode: params.reportingCurrencyCode,
      liquidAssetsMinor: toMoneyMinorUnits(0),
      cardOutstandingMinor: toMoneyMinorUnits(0),
      netBalanceMinor: toMoneyMinorUnits(0),
    };
    const balanceFxUnavailable = balanceBuckets.some(
      (b) => b.currencyCode !== params.reportingCurrencyCode
    );

    const primaryCashflow = cashflowByCurrency.find(
      (c) => c.currencyCode === params.reportingCurrencyCode
    ) ?? {
      currencyCode: params.reportingCurrencyCode,
      incomeMinor: toMoneyMinorUnits(0),
      expenseMinor: toMoneyMinorUnits(0),
      netSavingsMinor: toMoneyMinorUnits(0),
    };
    const cashflowFxUnavailable = cashflowByCurrency.some(
      (c) => c.currencyCode !== params.reportingCurrencyCode
    );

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
      primaryBalanceBucket: reportingBucket,
      balanceFxUnavailable,
      cashflowByCurrency,
      primaryCashflow,
      cashflowFxUnavailable,
      activeAccounts,
      recentTransactions,
      debtBuckets,
      activeDebtCount,
      activeBudgetsCount: budgetRow?.cnt ?? 0,
      unreadNotificationsCount: notifRow?.cnt ?? 0,
    };
  }
}
