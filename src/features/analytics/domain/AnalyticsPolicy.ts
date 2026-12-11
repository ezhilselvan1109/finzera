import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  getDaysInMonth,
  getMonthBounds,
  getWeekBounds,
  parseLocalDate,
  parsePeriodMonth,
  type LocalDate,
  type WeekStartDay,
} from '@core/domain/LocalDate';
import {
  addMinorUnits,
  roundHalfUpBigInt,
  subtractMinorUnits,
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';

export type AnalysisPeriodMode = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM';

export interface AnalyticsPeriodWindow {
  readonly mode: AnalysisPeriodMode;
  readonly label: string;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate;
  readonly previousStartDate: LocalDate;
  readonly previousEndDate: LocalDate;
}

export interface AnalyticsFilterOptions {
  readonly accountIds?: readonly string[];
  readonly categoryIds?: readonly string[];
  readonly tagIds?: readonly string[];
}

export interface AnalyticsSeriesBucketDef {
  readonly key: string;
  readonly label: string;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate;
}

export interface CategoryBreakdownSlice {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly colorHex: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly percentInt: number;
  readonly txCount: number;
}

export interface AnalyticsSeriesPoint {
  readonly key: string;
  readonly label: string;
  readonly incomeMinor: MoneyMinorUnits;
  readonly expenseMinor: MoneyMinorUnits;
  readonly netSavingsMinor: MoneyMinorUnits;
}

export interface AnalyticsNativeSubtotal {
  readonly currencyCode: string;
  readonly incomeMinor: MoneyMinorUnits;
  readonly expenseMinor: MoneyMinorUnits;
  readonly netSavingsMinor: MoneyMinorUnits;
}

export interface AnalyticsPeriodSnapshot {
  readonly window: AnalyticsPeriodWindow;
  readonly reportingCurrencyCode: string;
  readonly consolidatedAvailable: boolean;
  readonly seriesConsolidatedAvailable?: boolean;
  readonly missingFxPairs: readonly string[];
  readonly totalIncomeMinor: MoneyMinorUnits | null;
  readonly totalExpenseMinor: MoneyMinorUnits | null;
  readonly netSavingsMinor: MoneyMinorUnits | null;
  readonly savingsRatePct: number | null;
  readonly priorIncomeMinor: MoneyMinorUnits | null;
  readonly priorExpenseMinor: MoneyMinorUnits | null;
  readonly priorNetSavingsMinor: MoneyMinorUnits | null;
  readonly expenseSlices: readonly CategoryBreakdownSlice[];
  readonly incomeSlices: readonly CategoryBreakdownSlice[];
  readonly priorExpenseSlices: readonly CategoryBreakdownSlice[];
  readonly series: readonly AnalyticsSeriesPoint[];
  readonly nativeSubtotals: readonly AnalyticsNativeSubtotal[];
  readonly queryDurationMs: number;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SLICE_PALETTE = [
  '#7C3AED',
  '#2563EB',
  '#059669',
  '#D97706',
  '#DC2626',
  '#0891B2',
  '#DB2777',
  '#4F46E5',
] as const;

export function formatShortDateLabel(d: LocalDate): string {
  const m = Number(d.slice(5, 7));
  const day = Number(d.slice(8, 10));
  return `${SHORT_MONTHS[m - 1] ?? 'M'} ${day}`;
}

export function resolveAnalysisPeriodWindow(params: {
  readonly mode: AnalysisPeriodMode;
  readonly referenceDate: LocalDate;
  readonly weekStartsOn?: WeekStartDay;
  readonly firstDayOfMonth?: number;
  readonly customStartDate?: LocalDate;
  readonly customEndDate?: LocalDate;
}): AnalyticsPeriodWindow {
  const ref = parseLocalDate(params.referenceDate);
  const weekStartsOn = params.weekStartsOn ?? 'MON';
  const firstDay = Math.max(1, Math.min(28, Math.trunc(params.firstDayOfMonth || 1)));

  if (params.mode === 'DAY') {
    const prev = addDaysToLocalDate(ref, -1);
    return {
      mode: 'DAY',
      label: formatShortDateLabel(ref) + `, ${ref.slice(0, 4)}`,
      startDate: ref,
      endDate: ref,
      previousStartDate: prev,
      previousEndDate: prev,
    };
  }

  if (params.mode === 'WEEK') {
    const w = getWeekBounds(ref, weekStartsOn);
    const prevStart = addDaysToLocalDate(w.start, -7);
    const prevEnd = addDaysToLocalDate(w.end, -7);
    return {
      mode: 'WEEK',
      label: `${formatShortDateLabel(w.start)} – ${formatShortDateLabel(w.end)}`,
      startDate: w.start,
      endDate: w.end,
      previousStartDate: prevStart,
      previousEndDate: prevEnd,
    };
  }

  if (params.mode === 'YEAR') {
    const yr = Number(ref.slice(0, 4));
    const prevYr = String(yr - 1).padStart(4, '0');
    const yrStr = String(yr).padStart(4, '0');
    return {
      mode: 'YEAR',
      label: `Year ${yrStr}`,
      startDate: `${yrStr}-01-01` as LocalDate,
      endDate: `${yrStr}-12-31` as LocalDate,
      previousStartDate: `${prevYr}-01-01` as LocalDate,
      previousEndDate: `${prevYr}-12-31` as LocalDate,
    };
  }

  if (params.mode === 'CUSTOM') {
    const s = parseLocalDate(params.customStartDate ?? ref);
    const rawEnd = parseLocalDate(params.customEndDate ?? s);
    const startDate = s <= rawEnd ? s : rawEnd;
    const endDate = s <= rawEnd ? rawEnd : s;
    const startMs = new Date(`${startDate}T00:00:00Z`).getTime();
    const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
    const prevEnd = addDaysToLocalDate(startDate, -1);
    const prevStart = addDaysToLocalDate(prevEnd, -(spanDays - 1));
    return {
      mode: 'CUSTOM',
      label: `${formatShortDateLabel(startDate)} – ${formatShortDateLabel(endDate)}`,
      startDate,
      endDate,
      previousStartDate: prevStart,
      previousEndDate: prevEnd,
    };
  }

  // MONTH
  if (firstDay === 1) {
    const m = getMonthBounds(parsePeriodMonth(ref.slice(0, 7)));
    const prevMonthEnd = addDaysToLocalDate(m.start, -1);
    const prevM = getMonthBounds(parsePeriodMonth(prevMonthEnd.slice(0, 7)));
    const monthNum = Number(m.start.slice(5, 7));
    return {
      mode: 'MONTH',
      label: `${SHORT_MONTHS[monthNum - 1] ?? 'Month'} ${m.start.slice(0, 4)}`,
      startDate: m.start,
      endDate: m.end,
      previousStartDate: prevM.start,
      previousEndDate: prevM.end,
    };
  }

  const dayOfMonth = Number(ref.slice(8, 10));
  const yearNum = Number(ref.slice(0, 4));
  const monthNum = Number(ref.slice(5, 7));
  let cycleStart: LocalDate;
  if (dayOfMonth >= firstDay) {
    const maxDay = getDaysInMonth(yearNum, monthNum);
    const dd = String(Math.min(firstDay, maxDay)).padStart(2, '0');
    cycleStart = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-${dd}` as LocalDate;
  } else {
    const firstOfThisMonth = `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-01` as LocalDate;
    cycleStart = addMonthsToLocalDate(firstOfThisMonth, -1, firstDay);
  }
  const nextCycleStart = addMonthsToLocalDate(cycleStart, 1, firstDay);
  const cycleEnd = addDaysToLocalDate(nextCycleStart, -1);
  const prevCycleStart = addMonthsToLocalDate(cycleStart, -1, firstDay);
  const prevCycleEnd = addDaysToLocalDate(cycleStart, -1);
  return {
    mode: 'MONTH',
    label: `${formatShortDateLabel(cycleStart)} – ${formatShortDateLabel(cycleEnd)}`,
    startDate: cycleStart,
    endDate: cycleEnd,
    previousStartDate: prevCycleStart,
    previousEndDate: prevCycleEnd,
  };
}

export function stepAnalysisReferenceDate(
  mode: AnalysisPeriodMode,
  referenceDate: LocalDate,
  deltaSteps: number,
  firstDayOfMonth = 1
): LocalDate {
  const valid = parseLocalDate(referenceDate);
  switch (mode) {
    case 'DAY':
      return addDaysToLocalDate(valid, deltaSteps);
    case 'WEEK':
      return addDaysToLocalDate(valid, deltaSteps * 7);
    case 'YEAR':
      return addMonthsToLocalDate(valid, deltaSteps * 12);
    case 'MONTH': {
      const anchor = Math.max(1, Math.min(28, Math.trunc(firstDayOfMonth || 1)));
      return addMonthsToLocalDate(valid, deltaSteps, anchor);
    }
    case 'CUSTOM':
    default:
      return valid;
  }
}

/**
 * Generates ordered multi-period buckets for GroupedBarChart & TrendLineChart (`5–12` buckets).
 */
export function buildSeriesBuckets(window: AnalyticsPeriodWindow): AnalyticsSeriesBucketDef[] {
  if (window.mode === 'DAY') {
    const buckets: AnalyticsSeriesBucketDef[] = [];
    for (let i = -4; i <= 0; i += 1) {
      const d = addDaysToLocalDate(window.endDate, i);
      buckets.push({
        key: d,
        label: formatShortDateLabel(d),
        startDate: d,
        endDate: d,
      });
    }
    return buckets;
  }

  if (window.mode === 'WEEK') {
    const buckets: AnalyticsSeriesBucketDef[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = addDaysToLocalDate(window.startDate, i);
      buckets.push({
        key: d,
        label: formatShortDateLabel(d),
        startDate: d,
        endDate: d,
      });
    }
    return buckets;
  }

  if (window.mode === 'MONTH') {
    const buckets: AnalyticsSeriesBucketDef[] = [];
    const anchorDay = Number(window.startDate.slice(8, 10));
    for (let i = -4; i <= 0; i += 1) {
      const s = addMonthsToLocalDate(window.startDate, i, anchorDay);
      const nextS = addMonthsToLocalDate(s, 1, anchorDay);
      const e = addDaysToLocalDate(nextS, -1);
      const mNum = Number(s.slice(5, 7));
      buckets.push({
        key: s.slice(0, 7),
        label: SHORT_MONTHS[mNum - 1] ?? s.slice(5, 7),
        startDate: s,
        endDate: e,
      });
    }
    return buckets;
  }

  if (window.mode === 'YEAR') {
    const yr = window.startDate.slice(0, 4);
    const buckets: AnalyticsSeriesBucketDef[] = [];
    for (let m = 1; m <= 12; m += 1) {
      const mm = String(m).padStart(2, '0');
      const bounds = getMonthBounds(parsePeriodMonth(`${yr}-${mm}`));
      buckets.push({
        key: `${yr}-${mm}`,
        label: SHORT_MONTHS[m - 1] ?? mm,
        startDate: bounds.start,
        endDate: bounds.end,
      });
    }
    return buckets;
  }

  // CUSTOM: up to 6 equal-ish intervals across startDate..endDate
  const startMs = new Date(`${window.startDate}T00:00:00Z`).getTime();
  const endMs = new Date(`${window.endDate}T00:00:00Z`).getTime();
  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
  const bucketCount = Math.min(6, totalDays);
  const stepDays = Math.ceil(totalDays / bucketCount);
  const buckets: AnalyticsSeriesBucketDef[] = [];
  let cursor = window.startDate;
  for (let i = 0; i < bucketCount && cursor <= window.endDate; i += 1) {
    const rawEnd = addDaysToLocalDate(cursor, stepDays - 1);
    const bEnd = rawEnd <= window.endDate ? rawEnd : window.endDate;
    buckets.push({
      key: `${cursor}_${bEnd}`,
      label: formatShortDateLabel(cursor),
      startDate: cursor,
      endDate: bEnd,
    });
    cursor = addDaysToLocalDate(bEnd, 1);
  }
  return buckets;
}

export function buildCategorySlices(params: {
  readonly totalsByCategoryId: ReadonlyMap<string, { readonly amountMinor: MoneyMinorUnits; readonly txCount: number }>;
  readonly categoriesById: ReadonlyMap<string, CategoryRecord>;
}): CategoryBreakdownSlice[] {
  const positiveEntries: Array<{
    readonly categoryId: string;
    readonly categoryName: string;
    readonly colorHex: string;
    readonly amountMinor: MoneyMinorUnits;
    readonly txCount: number;
  }> = [];

  let grandTotal = toMoneyMinorUnits(0);
  for (const [catId, data] of params.totalsByCategoryId.entries()) {
    if (data.amountMinor <= 0) continue;
    const cat = params.categoriesById.get(catId);
    const idx = positiveEntries.length;
    positiveEntries.push({
      categoryId: catId,
      categoryName: cat ? cat.name : 'Uncategorized',
      colorHex: cat?.colorHex ?? SLICE_PALETTE[idx % SLICE_PALETTE.length]!,
      amountMinor: data.amountMinor,
      txCount: data.txCount,
    });
    grandTotal = addMinorUnits(grandTotal, data.amountMinor);
  }

  positiveEntries.sort((a, b) => b.amountMinor - a.amountMinor);
  if (grandTotal <= 0) return [];

  return positiveEntries.map((item, index) => {
    const pct = Number(roundHalfUpBigInt(BigInt(item.amountMinor) * 100n, BigInt(grandTotal)));
    return {
      ...item,
      colorHex: item.colorHex || SLICE_PALETTE[index % SLICE_PALETTE.length]!,
      percentInt: pct,
    };
  });
}

export function computeSavingsRatePct(
  incomeMinor: MoneyMinorUnits,
  expenseMinor: MoneyMinorUnits
): number | null {
  if (incomeMinor <= 0) {
    return null;
  }
  const net = subtractMinorUnits(incomeMinor, expenseMinor);
  return Number(roundHalfUpBigInt(BigInt(net) * 100n, BigInt(incomeMinor)));
}
