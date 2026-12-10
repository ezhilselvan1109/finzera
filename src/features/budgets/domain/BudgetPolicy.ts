import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  compareLocalDates,
  getDaysInMonth,
  getMonthBounds,
  getWeekBounds,
  parseLocalDate,
  parsePeriodMonth,
  type LocalDate,
  type UtcIsoTimestamp,
  type WeekStartDay,
} from '@core/domain/LocalDate';
import {
  addMinorUnits,
  roundHalfUpBigInt,
  subtractMinorUnits,
  toMoneyMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import {
  resolveTransactionReportingAmount,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';

export type BudgetPeriodType = 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'CUSTOM';
export type BudgetThresholdPercent = 50 | 75 | 90 | 100;
export type BudgetThresholdTone = 'safe' | 'caution' | 'warning' | 'danger';

export interface BudgetRecord {
  readonly id: string;
  readonly name: string;
  readonly limitMinor: MoneyMinorUnits;
  readonly periodType: BudgetPeriodType;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate | null;
  readonly alert50: boolean;
  readonly alert75: boolean;
  readonly alert90: boolean;
  readonly alert100: boolean;
  readonly isActive: boolean;
  readonly categoryIds: readonly string[];
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface SaveBudgetInput {
  readonly name: string;
  readonly limitMinor: MoneyMinorUnits;
  readonly periodType: BudgetPeriodType;
  readonly startDate: LocalDate;
  readonly endDate?: LocalDate | null;
  readonly categoryIds: readonly string[];
  readonly alert50?: boolean;
  readonly alert75?: boolean;
  readonly alert90?: boolean;
  readonly alert100?: boolean;
}

export interface BudgetPeriodWindow {
  readonly periodKey: string;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate;
}

export interface BudgetNativeSubtotal {
  readonly currencyCode: string;
  readonly spentMinor: MoneyMinorUnits;
}

export interface BudgetUtilizationSummary {
  readonly budget: BudgetRecord;
  readonly scope: 'OVERALL' | 'CATEGORY';
  readonly categoryNames: readonly string[];
  readonly periodWindow: BudgetPeriodWindow;
  readonly reportingCurrencyCode: string;
  readonly limitMinor: MoneyMinorUnits;
  readonly spentMinor: MoneyMinorUnits | null;
  readonly remainingMinor: MoneyMinorUnits | null;
  readonly overBudgetMinor: MoneyMinorUnits;
  readonly utilizationPct: number | null;
  readonly tone: BudgetThresholdTone;
  readonly fxUnavailable: boolean;
  readonly missingFxPairs: readonly string[];
  readonly nativeSubtotals: readonly BudgetNativeSubtotal[];
  readonly matchingTransactionIds: readonly string[];
}

export interface NormalizedSaveBudgetInput {
  readonly name: string;
  readonly limitMinor: MoneyMinorUnits;
  readonly periodType: BudgetPeriodType;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate | null;
  readonly categoryIds: readonly string[];
  readonly alert50: boolean;
  readonly alert75: boolean;
  readonly alert90: boolean;
  readonly alert100: boolean;
}

export function normalizeBudgetName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 60) {
    throw new ValidationError('Budget name must be between 1 and 60 characters.');
  }
  return trimmed;
}

export function validateBudgetInput(
  input: SaveBudgetInput,
  categoriesById: ReadonlyMap<string, CategoryRecord>,
  existingCategoryIds: ReadonlySet<string> = new Set()
): NormalizedSaveBudgetInput {
  const name = normalizeBudgetName(input.name);
  const limitMinor = toPositiveMinorUnits(input.limitMinor);
  const startDate = parseLocalDate(input.startDate);
  let endDate: LocalDate | null = null;

  if (input.periodType === 'CUSTOM') {
    if (!input.endDate) {
      throw new ValidationError('Custom period budgets require an end date.');
    }
    endDate = parseLocalDate(input.endDate);
    if (compareLocalDates(endDate, startDate) < 0) {
      throw new ValidationError('Budget end date cannot precede start date.');
    }
  } else if (input.endDate) {
    const parsedEnd = parseLocalDate(input.endDate);
    if (compareLocalDates(parsedEnd, startDate) < 0) {
      throw new ValidationError('Budget end date cannot precede start date.');
    }
    endDate = parsedEnd;
  }

  const dedupedCategoryIds = Array.from(
    new Set(input.categoryIds.map((id) => id.trim()).filter((id) => id.length > 0))
  );

  for (const catId of dedupedCategoryIds) {
    const category = categoriesById.get(catId);
    if (!category) {
      throw new ValidationError(`Selected budget category "${catId}" was not found.`);
    }
    if (category.txType !== 'EXPENSE') {
      throw new ValidationError('Budgets can only scope Expense categories.');
    }
    if (category.isArchived && !existingCategoryIds.has(catId)) {
      throw new ValidationError(`Archived category "${category.name}" cannot be added to a budget.`);
    }
  }

  return {
    name,
    limitMinor,
    periodType: input.periodType,
    startDate,
    endDate,
    categoryIds: dedupedCategoryIds,
    alert50: input.alert50 ?? true,
    alert75: input.alert75 ?? true,
    alert90: input.alert90 ?? true,
    alert100: input.alert100 ?? true,
  };
}

/**
 * Resolves the active non-rollover window (`OD-013`) containing `referenceDate`.
 */
export function resolveBudgetPeriodWindow(
  budget: Pick<BudgetRecord, 'periodType' | 'startDate' | 'endDate'>,
  referenceDate: LocalDate,
  weekStartsOn: WeekStartDay = 'MON',
  firstDayOfMonth: number = 1
): BudgetPeriodWindow {
  const validRef = parseLocalDate(referenceDate);

  if (budget.periodType === 'CUSTOM') {
    const start = parseLocalDate(budget.startDate);
    const end = parseLocalDate(budget.endDate ?? budget.startDate);
    return {
      periodKey: `C:${start}_${end}`,
      startDate: start,
      endDate: end,
    };
  }

  if (budget.periodType === 'WEEKLY') {
    const w = getWeekBounds(validRef, weekStartsOn);
    return {
      periodKey: `W:${w.start}`,
      startDate: w.start,
      endDate: w.end,
    };
  }

  if (budget.periodType === 'YEARLY') {
    const year = validRef.slice(0, 4);
    return {
      periodKey: `Y:${year}`,
      startDate: `${year}-01-01` as LocalDate,
      endDate: `${year}-12-31` as LocalDate,
    };
  }

  // MONTHLY honoring firstDayOfMonth (1..28)
  const clampedStartDay = Math.max(1, Math.min(28, Math.trunc(firstDayOfMonth || 1)));
  if (clampedStartDay === 1) {
    const m = getMonthBounds(parsePeriodMonth(validRef.slice(0, 7)));
    return {
      periodKey: `M:${m.start}`,
      startDate: m.start,
      endDate: m.end,
    };
  }

  const dayOfMonth = Number(validRef.slice(8, 10));
  const yearNum = Number(validRef.slice(0, 4));
  const monthNum = Number(validRef.slice(5, 7));
  let cycleStartDate: LocalDate;
  if (dayOfMonth >= clampedStartDay) {
    const maxDay = getDaysInMonth(yearNum, monthNum);
    const dd = String(Math.min(clampedStartDay, maxDay)).padStart(2, '0');
    cycleStartDate = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-${dd}` as LocalDate;
  } else {
    const firstOfThisMonth = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-01` as LocalDate;
    cycleStartDate = addMonthsToLocalDate(firstOfThisMonth, -1, clampedStartDay);
  }
  const nextCycleStart = addMonthsToLocalDate(cycleStartDate, 1, clampedStartDay);
  const endDate = addDaysToLocalDate(nextCycleStart, -1);

  return {
    periodKey: `M:${cycleStartDate}`,
    startDate: cycleStartDate,
    endDate,
  };
}

export function stepBudgetReferenceDate(
  periodType: BudgetPeriodType,
  referenceDate: LocalDate,
  deltaSteps: number,
  firstDayOfMonth: number = 1
): LocalDate {
  const valid = parseLocalDate(referenceDate);
  if (periodType === 'WEEKLY') {
    return addDaysToLocalDate(valid, deltaSteps * 7);
  }
  if (periodType === 'MONTHLY') {
    const anchor = Math.max(1, Math.min(28, Math.trunc(firstDayOfMonth || 1)));
    return addMonthsToLocalDate(valid, deltaSteps, anchor);
  }
  if (periodType === 'YEARLY') {
    return addMonthsToLocalDate(valid, deltaSteps * 12);
  }
  return valid;
}

export function resolveBudgetTone(utilizationPct: number | null): BudgetThresholdTone {
  if (utilizationPct === null || utilizationPct < 75) {
    return 'safe';
  }
  if (utilizationPct < 90) {
    return 'caution';
  }
  if (utilizationPct < 100) {
    return 'warning';
  }
  return 'danger';
}

function buildCategoryScopeSet(
  scopedRootOrChildIds: readonly string[],
  categoriesById: ReadonlyMap<string, CategoryRecord>
): Set<string> {
  const expanded = new Set<string>(scopedRootOrChildIds);
  for (const cat of categoriesById.values()) {
    if (cat.parentId && expanded.has(cat.parentId)) {
      expanded.add(cat.id);
    }
  }
  return expanded;
}

function convertChildMinorWithParentTx(
  childMinor: MoneyMinorUnits,
  parentTx: TransactionRecord,
  reportingCurrencyCode: string,
  fxRates: readonly FxRateEntry[],
  referenceNowUtc: UtcIsoTimestamp
):
  | { readonly available: true; readonly amountMinor: MoneyMinorUnits }
  | { readonly available: false; readonly pairKey: string } {
  const parentConverted = resolveTransactionReportingAmount({
    transaction: parentTx,
    targetReportingCurrencyCode: reportingCurrencyCode,
    rates: fxRates,
    referenceNowUtc,
  });
  if (!parentConverted.available) {
    return {
      available: false,
      pairKey: `${parentConverted.sourceCurrencyCode}/${parentConverted.targetCurrencyCode} (${parentConverted.txDate})`,
    };
  }
  if (parentTx.currencyCode === reportingCurrencyCode) {
    return { available: true, amountMinor: childMinor };
  }
  if (childMinor === parentTx.amountMinor) {
    return { available: true, amountMinor: parentConverted.amountMinor };
  }
  const scaled = roundHalfUpBigInt(
    BigInt(parentConverted.amountMinor) * BigInt(childMinor),
    BigInt(parentTx.amountMinor)
  );
  return { available: true, amountMinor: toMoneyMinorUnits(scaled) };
}

/**
 * Computes non-rollover Budget Utilization (`EXPENSE + split allocations - REFUND`)
 * respecting `OD-013`, `OD-016` historical snapshots, `OD-P5-01..02`, and `OD-P6-01`.
 */
export function evaluateBudgetUtilization(params: {
  readonly budget: BudgetRecord;
  readonly transactions: readonly TransactionRecord[];
  readonly transactionsById: ReadonlyMap<string, TransactionRecord>;
  readonly categoriesById: ReadonlyMap<string, CategoryRecord>;
  readonly reportingCurrencyCode: string;
  readonly fxRates: readonly FxRateEntry[];
  readonly referenceDate: LocalDate;
  readonly referenceNowUtc: UtcIsoTimestamp;
  readonly weekStartsOn?: WeekStartDay;
  readonly firstDayOfMonth?: number;
}): BudgetUtilizationSummary {
  const { budget } = params;
  const periodWindow = resolveBudgetPeriodWindow(
    budget,
    params.referenceDate,
    params.weekStartsOn ?? 'MON',
    params.firstDayOfMonth ?? 1
  );

  const isOverall = budget.categoryIds.length === 0;
  const scopeSet = isOverall
    ? new Set<string>()
    : buildCategoryScopeSet(budget.categoryIds, params.categoriesById);

  const categoryNames = budget.categoryIds
    .map((id) => params.categoriesById.get(id)?.name ?? id)
    .sort((a, b) => a.localeCompare(b));

  const nativeByCurrency = new Map<string, MoneyMinorUnits>();
  const addNativeDelta = (currency: string, delta: MoneyMinorUnits) => {
    const prev = nativeByCurrency.get(currency) ?? toMoneyMinorUnits(0);
    nativeByCurrency.set(currency, addMinorUnits(prev, delta));
  };

  let consolidatedMinor = toMoneyMinorUnits(0);
  let fxUnavailable = false;
  const missingPairs = new Set<string>();
  const matchingTxIds: string[] = [];

  for (const tx of params.transactions) {
    if (tx.deletedAtUtc !== null) {
      continue;
    }
    if (
      compareLocalDates(tx.txDate, periodWindow.startDate) < 0 ||
      compareLocalDates(tx.txDate, periodWindow.endDate) > 0
    ) {
      continue;
    }
    if (tx.txType !== 'EXPENSE' && tx.txType !== 'REFUND') {
      // Excludes TRANSFER, INCOME, DEBT_*, ADJUSTMENT cleanly.
      continue;
    }

    if (tx.txType === 'EXPENSE') {
      let eligibleNativeMinor = toMoneyMinorUnits(0);
      if (isOverall) {
        eligibleNativeMinor = tx.amountMinor;
      } else if (!tx.isSplit) {
        const matchesCat =
          (tx.categoryId !== null && scopeSet.has(tx.categoryId)) ||
          (tx.subcategoryId !== null && scopeSet.has(tx.subcategoryId));
        if (matchesCat) {
          eligibleNativeMinor = tx.amountMinor;
        }
      } else {
        for (const split of tx.splits) {
          const matchesSplit =
            scopeSet.has(split.categoryId) ||
            (split.subcategoryId !== null && scopeSet.has(split.subcategoryId));
          if (matchesSplit) {
            eligibleNativeMinor = addMinorUnits(eligibleNativeMinor, split.amountMinor);
          }
        }
      }

      if (eligibleNativeMinor <= 0) {
        continue;
      }
      matchingTxIds.push(tx.id);
      addNativeDelta(tx.currencyCode, eligibleNativeMinor);

      const converted = convertChildMinorWithParentTx(
        eligibleNativeMinor,
        tx,
        params.reportingCurrencyCode,
        params.fxRates,
        params.referenceNowUtc
      );
      if (!converted.available) {
        fxUnavailable = true;
        missingPairs.add(converted.pairKey);
      } else {
        consolidatedMinor = addMinorUnits(consolidatedMinor, converted.amountMinor);
      }
      continue;
    }

    // REFUND subtracts eligible expense offset
    let eligibleRefundNativeMinor = toMoneyMinorUnits(0);
    if (isOverall) {
      eligibleRefundNativeMinor = tx.amountMinor;
    } else if (tx.categoryId !== null || tx.subcategoryId !== null) {
      const matchesRefundCat =
        (tx.categoryId !== null && scopeSet.has(tx.categoryId)) ||
        (tx.subcategoryId !== null && scopeSet.has(tx.subcategoryId));
      if (matchesRefundCat) {
        eligibleRefundNativeMinor = tx.amountMinor;
      }
    } else if (tx.parentTransactionId !== null) {
      // Full Receipt Refund on a Split Parent (OD-P5-02): allocate proportional share matching scoped splits
      const parentTx = params.transactionsById.get(tx.parentTransactionId);
      if (parentTx && parentTx.isSplit && parentTx.amountMinor > 0) {
        let matchedParentSplitMinor = toMoneyMinorUnits(0);
        for (const split of parentTx.splits) {
          const matchesSplit =
            scopeSet.has(split.categoryId) ||
            (split.subcategoryId !== null && scopeSet.has(split.subcategoryId));
          if (matchesSplit) {
            matchedParentSplitMinor = addMinorUnits(matchedParentSplitMinor, split.amountMinor);
          }
        }
        if (matchedParentSplitMinor > 0) {
          eligibleRefundNativeMinor =
            matchedParentSplitMinor === parentTx.amountMinor
              ? tx.amountMinor
              : toMoneyMinorUnits(
                  roundHalfUpBigInt(
                    BigInt(tx.amountMinor) * BigInt(matchedParentSplitMinor),
                    BigInt(parentTx.amountMinor)
                  )
                );
        }
      }
    }

    if (eligibleRefundNativeMinor <= 0) {
      continue;
    }
    matchingTxIds.push(tx.id);
    addNativeDelta(tx.currencyCode, toMoneyMinorUnits(-eligibleRefundNativeMinor));

    const convertedRefund = convertChildMinorWithParentTx(
      eligibleRefundNativeMinor,
      tx,
      params.reportingCurrencyCode,
      params.fxRates,
      params.referenceNowUtc
    );
    if (!convertedRefund.available) {
      fxUnavailable = true;
      missingPairs.add(convertedRefund.pairKey);
    } else {
      consolidatedMinor = subtractMinorUnits(consolidatedMinor, convertedRefund.amountMinor);
    }
  }

  const nativeSubtotals: BudgetNativeSubtotal[] = Array.from(nativeByCurrency.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, spentMinor]) => ({ currencyCode, spentMinor }));

  if (fxUnavailable) {
    return {
      budget,
      scope: isOverall ? 'OVERALL' : 'CATEGORY',
      categoryNames,
      periodWindow,
      reportingCurrencyCode: params.reportingCurrencyCode,
      limitMinor: budget.limitMinor,
      spentMinor: null,
      remainingMinor: null,
      overBudgetMinor: toMoneyMinorUnits(0),
      utilizationPct: null,
      tone: 'safe',
      fxUnavailable: true,
      missingFxPairs: Array.from(missingPairs).sort(),
      nativeSubtotals,
      matchingTransactionIds: matchingTxIds,
    };
  }

  const spentMinor = consolidatedMinor;
  const remainingMinor =
    spentMinor < budget.limitMinor
      ? subtractMinorUnits(budget.limitMinor, spentMinor)
      : toMoneyMinorUnits(0);
  const overBudgetMinor =
    spentMinor > budget.limitMinor
      ? subtractMinorUnits(spentMinor, budget.limitMinor)
      : toMoneyMinorUnits(0);

  const nonNegativeSpent = spentMinor > 0 ? BigInt(spentMinor) : 0n;
  const utilizationPct =
    budget.limitMinor > 0
      ? Number(roundHalfUpBigInt(nonNegativeSpent * 100n, BigInt(budget.limitMinor)))
      : 0;

  return {
    budget,
    scope: isOverall ? 'OVERALL' : 'CATEGORY',
    categoryNames,
    periodWindow,
    reportingCurrencyCode: params.reportingCurrencyCode,
    limitMinor: budget.limitMinor,
    spentMinor,
    remainingMinor,
    overBudgetMinor,
    utilizationPct,
    tone: resolveBudgetTone(utilizationPct),
    fxUnavailable: false,
    missingFxPairs: [],
    nativeSubtotals,
    matchingTransactionIds: matchingTxIds,
  };
}

export function buildBudgetThresholdDedupKey(
  budgetId: string,
  periodKey: string,
  thresholdPct: BudgetThresholdPercent
): string {
  return `BUDGET:${budgetId}:${periodKey}:${thresholdPct}`;
}

export function resolveTriggeredBudgetThreshold(
  budget: Pick<BudgetRecord, 'alert50' | 'alert75' | 'alert90' | 'alert100'>,
  utilizationPct: number | null
): BudgetThresholdPercent | null {
  if (utilizationPct === null || utilizationPct < 50) {
    return null;
  }
  if (budget.alert100 && utilizationPct >= 100) return 100;
  if (budget.alert90 && utilizationPct >= 90) return 90;
  if (budget.alert75 && utilizationPct >= 75) return 75;
  if (budget.alert50 && utilizationPct >= 50) return 50;
  return null;
}
