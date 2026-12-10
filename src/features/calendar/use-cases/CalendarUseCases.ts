import { nowUtcIso, type LocalDate } from '@core/domain/LocalDate';
import type { SQLiteConnection } from '@database/types';
import type { DebtRecord } from '@features/debts/domain/DebtPolicy';
import type { DebtRepository } from '@features/debts/repositories/DebtRepository';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { ScheduledTransactionRecord } from '@features/scheduled/domain/RecurrencePolicy';
import type { ScheduledTransactionRepository } from '@features/scheduled/repositories/ScheduledTransactionRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import type { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import {
  buildCalendarMonthGrid,
  expandScheduledOccurrencesInRange,
  sortDayTransactions,
  summarizeDayCashflow,
  type CalendarDayPresence,
  type CalendarMonthGrid,
  type DayCashflowSummary,
  type DaySortOrder,
} from '../domain/CalendarPolicy';

interface DayPresenceSqlRow {
  tx_date: string;
  has_income: number;
  has_expense: number;
  has_transfer: number;
  has_sched_or_debt: number;
}

export interface MonthOverviewSnapshot {
  readonly grid: CalendarMonthGrid;
  readonly presenceByDate: ReadonlyMap<LocalDate, CalendarDayPresence>;
  readonly scheduledByDate: ReadonlyMap<LocalDate, readonly ScheduledTransactionRecord[]>;
  readonly debtsByDueDate: ReadonlyMap<LocalDate, readonly DebtRecord[]>;
}

export interface DayViewSnapshot {
  readonly date: LocalDate;
  readonly transactions: readonly TransactionRecord[];
  readonly cashflow: DayCashflowSummary;
  readonly scheduledDue: readonly ScheduledTransactionRecord[];
  readonly debtsDue: readonly DebtRecord[];
}

export class CalendarUseCases {
  constructor(
    private readonly db: SQLiteConnection,
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly scheduledRepo: ScheduledTransactionRepository,
    private readonly debtRepo: DebtRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository
  ) {}

  async getMonthOverview(params: {
    readonly year: number;
    readonly month: number;
  }): Promise<MonthOverviewSnapshot> {
    const prefs = await this.settingsRepo.loadPreferences();
    const grid = buildCalendarMonthGrid(
      params.year,
      params.month,
      prefs.regional.weekStartsOn
    );

    const [presenceRows, activeSchedules, dueDebts] = await Promise.all([
      this.db.getAllAsync<DayPresenceSqlRow>(
        `SELECT
           tx_date,
           MAX(CASE WHEN tx_type = 'INCOME' THEN 1 ELSE 0 END) AS has_income,
           MAX(CASE WHEN tx_type IN ('EXPENSE', 'REFUND') THEN 1 ELSE 0 END) AS has_expense,
           MAX(CASE WHEN tx_type = 'TRANSFER' THEN 1 ELSE 0 END) AS has_transfer,
           MAX(
             CASE
               WHEN tx_type IN ('DEBT_LEND', 'DEBT_BORROW', 'DEBT_REPAY_IN', 'DEBT_REPAY_OUT')
                 OR scheduled_transaction_id IS NOT NULL
               THEN 1
               ELSE 0
             END
           ) AS has_sched_or_debt
         FROM transactions
         WHERE deleted_at_utc IS NULL
           AND tx_date >= ?
           AND tx_date <= ?
         GROUP BY tx_date;`,
        [grid.rangeStart, grid.rangeEnd]
      ),
      this.scheduledRepo.listAll({ status: 'ACTIVE' }),
      this.debtRepo.listDebts({ status: 'ACTIVE_ONLY' }),
    ]);

    const scheduledByDate = expandScheduledOccurrencesInRange(
      activeSchedules,
      grid.rangeStart,
      grid.rangeEnd
    );

    const debtsByDueDate = new Map<LocalDate, DebtRecord[]>();
    for (const d of dueDebts) {
      if (d.dueDate && d.dueDate >= grid.rangeStart && d.dueDate <= grid.rangeEnd) {
        const list = debtsByDueDate.get(d.dueDate) ?? [];
        list.push(d);
        debtsByDueDate.set(d.dueDate, list);
      }
    }

    const presenceByDate = new Map<LocalDate, CalendarDayPresence>();
    for (const row of presenceRows) {
      const d = row.tx_date as LocalDate;
      presenceByDate.set(d, {
        hasIncome: row.has_income === 1,
        hasExpense: row.has_expense === 1,
        hasTransfer: row.has_transfer === 1,
        hasScheduledOrDebt:
          row.has_sched_or_debt === 1 || scheduledByDate.has(d) || debtsByDueDate.has(d),
      });
    }

    for (const d of scheduledByDate.keys()) {
      const existing = presenceByDate.get(d);
      if (existing) {
        presenceByDate.set(d, { ...existing, hasScheduledOrDebt: true });
      } else {
        presenceByDate.set(d, {
          hasIncome: false,
          hasExpense: false,
          hasTransfer: false,
          hasScheduledOrDebt: true,
        });
      }
    }

    for (const d of debtsByDueDate.keys()) {
      const existing = presenceByDate.get(d);
      if (existing) {
        presenceByDate.set(d, { ...existing, hasScheduledOrDebt: true });
      } else {
        presenceByDate.set(d, {
          hasIncome: false,
          hasExpense: false,
          hasTransfer: false,
          hasScheduledOrDebt: true,
        });
      }
    }

    return {
      grid,
      presenceByDate,
      scheduledByDate,
      debtsByDueDate,
    };
  }

  async getDayDetails(params: {
    readonly date: LocalDate;
    readonly sortOrder?: DaySortOrder;
  }): Promise<DayViewSnapshot> {
    const sortOrder = params.sortOrder ?? 'TIME_DESC';
    const [prefs, fxRates, ledger, activeSchedules, activeDebts] = await Promise.all([
      this.settingsRepo.loadPreferences(),
      this.fxRateRepo.listAll(),
      this.txQueryRepo.queryLedger({
        startDate: params.date,
        endDate: params.date,
        limit: 500,
      }),
      this.scheduledRepo.listAll({ status: 'ACTIVE' }),
      this.debtRepo.listDebts({ status: 'ACTIVE_ONLY' }),
    ]);

    const scheduledMap = expandScheduledOccurrencesInRange(
      activeSchedules,
      params.date,
      params.date
    );
    const scheduledDue = scheduledMap.get(params.date) ?? [];
    const debtsDue = activeDebts.filter((d) => d.dueDate === params.date);
    const transactions = sortDayTransactions(ledger.items, sortOrder);
    const cashflow = summarizeDayCashflow(
      transactions,
      prefs.regional.reportingCurrencyCode,
      fxRates,
      nowUtcIso()
    );

    return {
      date: params.date,
      transactions,
      cashflow,
      scheduledDue,
      debtsDue,
    };
  }
}
