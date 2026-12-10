import {
  addDaysToLocalDate,
  compareLocalDates,
  getDaysInMonth,
  parseLocalDate,
  type LocalDate,
  type UtcIsoTimestamp,
  type WeekStartDay,
} from '@core/domain/LocalDate';
import { addMinorUnits, subtractMinorUnits, toMoneyMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import {
  resolveTransactionReportingAmount,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import {
  computeNextOccurrenceDate,
  resolveAnchorDayOfMonth,
  type ScheduledTransactionRecord,
} from '@features/scheduled/domain/RecurrencePolicy';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';

export type DaySortOrder = 'TIME_DESC' | 'TIME_ASC' | 'AMOUNT_DESC' | 'AMOUNT_ASC';

export interface CalendarGridCell {
  readonly date: LocalDate;
  readonly dayOfMonth: number;
  readonly inCurrentMonth: boolean;
  readonly isWeekend: boolean;
}

export interface CalendarMonthGrid {
  readonly year: number;
  readonly month: number; // 1..12
  readonly periodLabel: string;
  readonly rangeStart: LocalDate;
  readonly rangeEnd: LocalDate;
  readonly cells: readonly CalendarGridCell[];
}

export interface CalendarDayPresence {
  readonly hasIncome: boolean;
  readonly hasExpense: boolean;
  readonly hasTransfer: boolean;
  readonly hasScheduledOrDebt: boolean;
}

export interface DayNativeSubtotal {
  readonly currencyCode: string;
  readonly incomeMinor: MoneyMinorUnits;
  readonly expenseMinor: MoneyMinorUnits;
}

export interface DayCashflowSummary {
  readonly reportingCurrencyCode: string;
  readonly consolidatedIncomeMinor: MoneyMinorUnits | null;
  readonly consolidatedExpenseMinor: MoneyMinorUnits | null;
  readonly fxUnavailable: boolean;
  readonly missingFxPairs: readonly string[];
  readonly nativeSubtotals: readonly DayNativeSubtotal[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function getWeekdayHeaders(weekStartsOn: WeekStartDay): readonly string[] {
  return weekStartsOn === 'SUN'
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
}

export function stepCalendarMonth(
  year: number,
  month1to12: number,
  deltaMonths: number
): { readonly year: number; readonly month: number } {
  const zeroIndexed = year * 12 + (month1to12 - 1) + deltaMonths;
  const nextYear = Math.floor(zeroIndexed / 12);
  const nextMonth = (zeroIndexed % 12 + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/**
 * Pure dynamic 6x7 (42-cell) calendar builder respecting `weekStartsOn` and leap-year rules.
 */
export function buildCalendarMonthGrid(
  year: number,
  month1to12: number,
  weekStartsOn: WeekStartDay = 'MON'
): CalendarMonthGrid {
  const firstOfMonth = `${String(year).padStart(4, '0')}-${String(month1to12).padStart(2, '0')}-01` as LocalDate;
  const parsedFirst = new Date(`${firstOfMonth}T00:00:00Z`);
  const firstDowSun0 = parsedFirst.getUTCDay(); // 0=Sun..6=Sat
  const leadingOffset =
    weekStartsOn === 'SUN' ? firstDowSun0 : (firstDowSun0 + 6) % 7;

  const gridStart = addDaysToLocalDate(firstOfMonth, -leadingOffset);
  const targetPrefix = firstOfMonth.slice(0, 7);
  const daysInThisMonth = getDaysInMonth(year, month1to12);
  const cells: CalendarGridCell[] = [];

  for (let i = 0; i < 42; i += 1) {
    const date = addDaysToLocalDate(gridStart, i);
    const inCurrentMonth = date.startsWith(targetPrefix);
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    const dayOfMonth = Number(date.slice(8, 10));
    cells.push({
      date,
      dayOfMonth: inCurrentMonth ? Math.min(daysInThisMonth, dayOfMonth) : dayOfMonth,
      inCurrentMonth,
      isWeekend: dow === 0 || dow === 6,
    });
  }

  return {
    year,
    month: month1to12,
    periodLabel: `${MONTH_NAMES[month1to12 - 1] ?? 'Month'} ${year}`,
    rangeStart: cells[0]!.date,
    rangeEnd: cells[41]!.date,
    cells,
  };
}

export function expandScheduledOccurrencesInRange(
  schedules: readonly ScheduledTransactionRecord[],
  rangeStart: LocalDate,
  rangeEnd: LocalDate
): Map<LocalDate, ScheduledTransactionRecord[]> {
  const result = new Map<LocalDate, ScheduledTransactionRecord[]>();
  const validStart = parseLocalDate(rangeStart);
  const validEnd = parseLocalDate(rangeEnd);

  for (const sch of schedules) {
    if (sch.status !== 'ACTIVE') continue;
    const anchor = resolveAnchorDayOfMonth(sch.startDate, sch.dayOfMonth);
    const ceiling =
      sch.endDate !== null && compareLocalDates(sch.endDate, validEnd) < 0
        ? sch.endDate
        : validEnd;

    let cursor = sch.nextDueDate;
    let guard = 0;
    while (guard < 120 && compareLocalDates(cursor, ceiling) <= 0) {
      guard += 1;
      if (compareLocalDates(cursor, validStart) >= 0) {
        const list = result.get(cursor) ?? [];
        list.push(sch);
        result.set(cursor, list);
      }
      const next = computeNextOccurrenceDate(
        cursor,
        sch.frequency,
        sch.intervalCount,
        anchor
      );
      if (compareLocalDates(next, cursor) <= 0) {
        break;
      }
      cursor = next;
    }
  }

  return result;
}

export function sortDayTransactions(
  items: readonly TransactionRecord[],
  sortOrder: DaySortOrder
): TransactionRecord[] {
  const copy = [...items];
  switch (sortOrder) {
    case 'TIME_ASC':
      return copy.sort((a, b) => a.txTime.localeCompare(b.txTime) || a.createdAtUtc.localeCompare(b.createdAtUtc));
    case 'AMOUNT_DESC':
      return copy.sort((a, b) => b.amountMinor - a.amountMinor || b.txTime.localeCompare(a.txTime));
    case 'AMOUNT_ASC':
      return copy.sort((a, b) => a.amountMinor - b.amountMinor || b.txTime.localeCompare(a.txTime));
    case 'TIME_DESC':
    default:
      return copy.sort((a, b) => b.txTime.localeCompare(a.txTime) || b.createdAtUtc.localeCompare(a.createdAtUtc));
  }
}

export function summarizeDayCashflow(
  transactions: readonly TransactionRecord[],
  reportingCurrencyCode: string,
  fxRates: readonly FxRateEntry[],
  referenceNowUtc: UtcIsoTimestamp
): DayCashflowSummary {
  const nativeMap = new Map<string, { inc: MoneyMinorUnits; exp: MoneyMinorUnits }>();
  let consolidatedInc = toMoneyMinorUnits(0);
  let consolidatedExp = toMoneyMinorUnits(0);
  let fxUnavailable = false;
  const missingPairs = new Set<string>();

  const getNative = (code: string) => {
    const existing = nativeMap.get(code) ?? {
      inc: toMoneyMinorUnits(0),
      exp: toMoneyMinorUnits(0),
    };
    nativeMap.set(code, existing);
    return existing;
  };

  for (const tx of transactions) {
    if (tx.deletedAtUtc !== null) continue;
    if (tx.txType !== 'INCOME' && tx.txType !== 'EXPENSE' && tx.txType !== 'REFUND') {
      continue;
    }

    const bucket = getNative(tx.currencyCode);
    if (tx.txType === 'INCOME') {
      bucket.inc = addMinorUnits(bucket.inc, tx.amountMinor);
    } else if (tx.txType === 'EXPENSE') {
      bucket.exp = addMinorUnits(bucket.exp, tx.amountMinor);
    } else {
      bucket.exp = subtractMinorUnits(bucket.exp, tx.amountMinor);
    }

    const converted = resolveTransactionReportingAmount({
      transaction: tx,
      targetReportingCurrencyCode: reportingCurrencyCode,
      rates: fxRates,
      referenceNowUtc,
    });
    if (!converted.available) {
      fxUnavailable = true;
      missingPairs.add(`${converted.sourceCurrencyCode}/${converted.targetCurrencyCode} (${converted.txDate})`);
    } else if (tx.txType === 'INCOME') {
      consolidatedInc = addMinorUnits(consolidatedInc, converted.amountMinor);
    } else if (tx.txType === 'EXPENSE') {
      consolidatedExp = addMinorUnits(consolidatedExp, converted.amountMinor);
    } else {
      consolidatedExp = subtractMinorUnits(consolidatedExp, converted.amountMinor);
    }
  }

  return {
    reportingCurrencyCode,
    consolidatedIncomeMinor: fxUnavailable ? null : consolidatedInc,
    consolidatedExpenseMinor: fxUnavailable ? null : consolidatedExp,
    fxUnavailable,
    missingFxPairs: Array.from(missingPairs).sort(),
    nativeSubtotals: Array.from(nativeMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currencyCode, v]) => ({
        currencyCode,
        incomeMinor: v.inc,
        expenseMinor: v.exp,
      })),
  };
}
