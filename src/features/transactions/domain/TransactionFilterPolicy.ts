import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  getMonthBounds,
  parsePeriodMonth,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import {
  addMinorUnits,
  subtractMinorUnits,
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import {
  resolveTransactionReportingAmount,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import type { TransactionRecord } from './TransactionPolicy';

export type LedgerTypeTab = 'ALL' | 'EXPENSE' | 'INCOME' | 'TRANSFER';
export type LedgerPeriodMode = 'DAY' | 'CALENDAR' | 'CUSTOM';

export interface CurrencyCashflowSubtotal {
  readonly currencyCode: string;
  readonly incomeMinor: MoneyMinorUnits;
  readonly expenseMinor: MoneyMinorUnits;
  readonly netSavingsMinor: MoneyMinorUnits;
}

export interface TransactionFilterSpec {
  readonly txTypes: readonly ('EXPENSE' | 'INCOME' | 'TRANSFER')[];
  readonly fromDate: LocalDate | null;
  readonly toDate: LocalDate | null;
  readonly accountIds: readonly string[];
  readonly categoryIds: readonly string[];
  readonly tagIds: readonly string[];
  readonly minAmountMinor: MoneyMinorUnits | null;
  readonly maxAmountMinor: MoneyMinorUnits | null;
  readonly includeScheduledOnly: boolean;
}

export const EMPTY_TRANSACTION_FILTER_SPEC: TransactionFilterSpec = {
  txTypes: [],
  fromDate: null,
  toDate: null,
  accountIds: [],
  categoryIds: [],
  tagIds: [],
  minAmountMinor: null,
  maxAmountMinor: null,
  includeScheduledOnly: false,
};

export function countActiveFilterFacets(spec: TransactionFilterSpec): number {
  let count = 0;
  if (spec.txTypes.length > 0) count += 1;
  if (spec.fromDate || spec.toDate) count += 1;
  if (spec.accountIds.length > 0) count += 1;
  if (spec.categoryIds.length > 0) count += 1;
  if (spec.tagIds.length > 0) count += 1;
  if (spec.minAmountMinor !== null || spec.maxAmountMinor !== null) count += 1;
  if (spec.includeScheduledOnly) count += 1;
  return count;
}

export function validateFilterSpec(spec: TransactionFilterSpec): void {
  if (spec.fromDate && spec.toDate && spec.fromDate > spec.toDate) {
    throw new ValidationError('Start date cannot be after end date.');
  }
  if (
    spec.minAmountMinor !== null &&
    spec.maxAmountMinor !== null &&
    spec.minAmountMinor > spec.maxAmountMinor
  ) {
    throw new ValidationError('Minimum amount cannot exceed maximum amount.');
  }
}

/**
 * Escapes SQL LIKE wildcards (`%`, `_`, `\`) safely using ESCAPE '\'.
 */
export function escapeSqlLikePattern(rawQuery: string): string {
  const trimmed = rawQuery.trim().slice(0, 100);
  const escaped = trimmed.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return `%${escaped}%`;
}

export function resolveLedgerPeriodRange(
  mode: LedgerPeriodMode,
  anchorDate: LocalDate,
  customRange?: { fromDate: LocalDate; toDate: LocalDate }
): { startDate: LocalDate; endDate: LocalDate } {
  if (mode === 'DAY') {
    return { startDate: anchorDate, endDate: anchorDate };
  }
  if (mode === 'CUSTOM' && customRange) {
    if (customRange.fromDate > customRange.toDate) {
      throw new ValidationError('Custom start date cannot be after end date.');
    }
    return { startDate: customRange.fromDate, endDate: customRange.toDate };
  }
  const periodMonth = parsePeriodMonth(anchorDate.slice(0, 7));
  const bounds = getMonthBounds(periodMonth);
  return { startDate: bounds.start, endDate: bounds.end };
}

export function shiftLedgerAnchorDate(
  mode: LedgerPeriodMode,
  anchorDate: LocalDate,
  delta: -1 | 1
): LocalDate {
  if (mode === 'DAY') {
    return addDaysToLocalDate(anchorDate, delta);
  }
  return addMonthsToLocalDate(anchorDate, delta, 1);
}

export interface HistoricalLedgerCashflowSummary {
  readonly rowResolution: ReadonlyMap<
    string,
    ReturnType<typeof resolveTransactionReportingAmount>
  >;
  readonly consolidatedAvailable: boolean;
  readonly consolidatedIncomeMinor: MoneyMinorUnits;
  readonly consolidatedExpenseMinor: MoneyMinorUnits;
  readonly consolidatedNetMinor: MoneyMinorUnits;
  readonly missingHistoricalSample: { baseCurrency: string; txDate: LocalDate } | null;
}

/**
 * Computes consolidated historical ledger cashflow in reportingCurrencyCode using
 * immutable snapshots + Rule 3H-ExactDate.
 * BR-FIN-001/012/013: INCOME adds income, EXPENSE adds expense, REFUND subtracts expense,
 * TRANSFER and ADJUSTMENT are excluded from cashflow KPIs.
 */
export function computeHistoricalLedgerCashflow(params: {
  readonly items: readonly TransactionRecord[];
  readonly reportingCurrencyCode: string;
  readonly rates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}): HistoricalLedgerCashflowSummary {
  const rowResolution = new Map<
    string,
    ReturnType<typeof resolveTransactionReportingAmount>
  >();

  let consolidatedIncomeMinor = toMoneyMinorUnits(0);
  let consolidatedExpenseMinor = toMoneyMinorUnits(0);
  let missingHistoricalSample: { baseCurrency: string; txDate: LocalDate } | null = null;

  for (const row of params.items) {
    if (row.txType === 'TRANSFER') {
      continue;
    }
    const res = resolveTransactionReportingAmount({
      transaction: row,
      targetReportingCurrencyCode: params.reportingCurrencyCode,
      rates: params.rates,
      referenceNowUtc: params.referenceNowUtc,
    });
    rowResolution.set(row.id, res);

    if (row.txType === 'ADJUSTMENT') {
      continue;
    }
    if (row.txType === 'INCOME') {
      if (res.available) {
        consolidatedIncomeMinor = addMinorUnits(consolidatedIncomeMinor, res.amountMinor);
      } else if (!missingHistoricalSample) {
        missingHistoricalSample = { baseCurrency: row.currencyCode, txDate: row.txDate };
      }
    } else if (row.txType === 'EXPENSE') {
      if (res.available) {
        consolidatedExpenseMinor = addMinorUnits(consolidatedExpenseMinor, res.amountMinor);
      } else if (!missingHistoricalSample) {
        missingHistoricalSample = { baseCurrency: row.currencyCode, txDate: row.txDate };
      }
    } else if (row.txType === 'REFUND') {
      if (res.available) {
        consolidatedExpenseMinor = subtractMinorUnits(consolidatedExpenseMinor, res.amountMinor);
      } else if (!missingHistoricalSample) {
        missingHistoricalSample = { baseCurrency: row.currencyCode, txDate: row.txDate };
      }
    }
  }

  return {
    rowResolution,
    consolidatedAvailable: missingHistoricalSample === null,
    consolidatedIncomeMinor,
    consolidatedExpenseMinor,
    consolidatedNetMinor: subtractMinorUnits(consolidatedIncomeMinor, consolidatedExpenseMinor),
    missingHistoricalSample,
  };
}
