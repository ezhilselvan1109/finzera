import {
  formatMinorUnits,
  roundHalfUpBigInt,
  subtractMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import type { AnalyticsPeriodSnapshot, CategoryBreakdownSlice } from './AnalyticsPolicy';

export type InsightSeverity = 'info' | 'positive' | 'warning' | 'danger';

export interface DeterministicInsightCard {
  readonly id: string;
  readonly severity: InsightSeverity;
  readonly title: string;
  readonly description: string;
  readonly metricBadge?: string;
}

export interface DeterministicInsightsContext {
  readonly snapshot: AnalyticsPeriodSnapshot;
  readonly hideBalances?: boolean;
  readonly formatAmount?: (minor: MoneyMinorUnits) => string;
  readonly exceededBudgetNames?: readonly string[];
  readonly warningBudgetNames?: readonly string[];
  readonly activeSubscriptionCount?: number;
  readonly monthlySubscriptionBurnMinor?: MoneyMinorUnits | null;
}

/**
 * Pure BigInt integer percentage delta vs prior baseline.
 * Returns `null` whenever prior baseline is <= 0 to prevent division-by-zero / `NaN%`.
 */
export function computeBigIntPercentDelta(
  currentMinor: MoneyMinorUnits,
  priorMinor: MoneyMinorUnits
): number | null {
  if (priorMinor <= 0) {
    return null;
  }
  const diff = BigInt(currentMinor) - BigInt(priorMinor);
  const absDiff = diff < 0n ? -diff : diff;
  const pctAbs = Number(roundHalfUpBigInt(absDiff * 100n, BigInt(priorMinor)));
  return diff < 0n ? -pctAbs : pctAbs;
}

function formatAmountSafe(
  minor: MoneyMinorUnits,
  currencyCode: string,
  ctx: DeterministicInsightsContext
): string {
  if (ctx.hideBalances) {
    return '••••';
  }
  return ctx.formatAmount ? ctx.formatAmount(minor) : formatMinorUnits(minor, currencyCode);
}

function findPriorSliceAmount(
  priorSlices: readonly CategoryBreakdownSlice[],
  categoryId: string
): MoneyMinorUnits {
  const match = priorSlices.find((s) => s.categoryId === categoryId);
  return match ? match.amountMinor : (0 as MoneyMinorUnits);
}

/**
 * Generates deterministic, offline financial insights from SQL-aggregated analytics.
 * Guarantees: zero floating-point money math, zero NaN% on empty baselines, and strict OD-016 missing-FX gating.
 */
export function buildDeterministicInsights(
  ctx: DeterministicInsightsContext
): DeterministicInsightCard[] {
  const { snapshot } = ctx;
  const insights: DeterministicInsightCard[] = [];

  if (!snapshot.consolidatedAvailable) {
    insights.push({
      id: 'insight-missing-fx',
      severity: 'warning',
      title: 'Consolidated Insights Paused',
      description:
        snapshot.missingFxPairs.length > 0
          ? `Add or refresh FX rates for ${snapshot.missingFxPairs.join(', ')} to unlock cross-currency period comparisons in ${snapshot.reportingCurrencyCode}.`
          : `Some historical transactions are missing conversion rates into ${snapshot.reportingCurrencyCode}.`,
      metricBadge: 'FX Needed',
    });
    return insights;
  }

  const totalIncome = snapshot.totalIncomeMinor ?? (0 as MoneyMinorUnits);
  const totalExpense = snapshot.totalExpenseMinor ?? (0 as MoneyMinorUnits);
  const netSavings = snapshot.netSavingsMinor ?? (0 as MoneyMinorUnits);
  const priorExpense = snapshot.priorExpenseMinor ?? (0 as MoneyMinorUnits);

  if (totalIncome === 0 && totalExpense === 0 && priorExpense === 0) {
    insights.push({
      id: 'insight-empty-period',
      severity: 'info',
      title: 'No Recorded Cashflow Yet',
      description: `No income or expense entries fall inside ${snapshot.window.label}. Record transactions to see spending trends.`,
    });
    return insights;
  }

  // 1. Period-over-period spending insight with strict zero-baseline guard
  const expenseDeltaPct = computeBigIntPercentDelta(totalExpense, priorExpense);
  const expenseDiffMinor = subtractMinorUnits(totalExpense, priorExpense);
  if (priorExpense === 0 && totalExpense > 0) {
    insights.push({
      id: 'insight-expense-new-baseline',
      severity: 'info',
      title: 'Spending Started This Period',
      description: `You spent ${formatAmountSafe(totalExpense, snapshot.reportingCurrencyCode, ctx)} during ${snapshot.window.label}. No spending was recorded in the prior comparison period.`,
      metricBadge: 'New Baseline',
    });
  } else if (expenseDeltaPct !== null) {
    if (expenseDeltaPct > 0) {
      insights.push({
        id: 'insight-expense-up',
        severity: expenseDeltaPct >= 25 ? 'warning' : 'info',
        title: `Spending Up ${expenseDeltaPct}% vs Prior Period`,
        description: `Total expenses rose by ${formatAmountSafe(expenseDiffMinor, snapshot.reportingCurrencyCode, ctx)} compared with the previous period.`,
        metricBadge: `+${expenseDeltaPct}%`,
      });
    } else if (expenseDeltaPct < 0) {
      const savedDiff = subtractMinorUnits(priorExpense, totalExpense);
      insights.push({
        id: 'insight-expense-down',
        severity: 'positive',
        title: `Spending Down ${Math.abs(expenseDeltaPct)}% vs Prior Period`,
        description: `Total expenses decreased by ${formatAmountSafe(savedDiff, snapshot.reportingCurrencyCode, ctx)} compared with the previous period.`,
        metricBadge: `${expenseDeltaPct}%`,
      });
    } else {
      insights.push({
        id: 'insight-expense-flat',
        severity: 'info',
        title: 'Steady Spending Pace',
        description: `Spending matched the previous comparison period at ${formatAmountSafe(totalExpense, snapshot.reportingCurrencyCode, ctx)}.`,
        metricBadge: '0%',
      });
    }
  }

  // 2. Top spending category & category surge check
  const topSlice = snapshot.expenseSlices[0];
  if (topSlice) {
    const priorCatMinor = findPriorSliceAmount(snapshot.priorExpenseSlices, topSlice.categoryId);
    const catDeltaPct = computeBigIntPercentDelta(topSlice.amountMinor, priorCatMinor);
    const catComparisonText =
      catDeltaPct === null
        ? 'No prior spending in this category to compare.'
        : catDeltaPct > 0
          ? `Up ${catDeltaPct}% compared with the prior period.`
          : catDeltaPct < 0
            ? `Down ${Math.abs(catDeltaPct)}% compared with the prior period.`
            : 'Unchanged from the prior period.';

    insights.push({
      id: 'insight-top-category',
      severity: catDeltaPct !== null && catDeltaPct >= 30 ? 'warning' : 'info',
      title: `Top Category: ${topSlice.categoryName} (${topSlice.percentInt}%)`,
      description: `${formatAmountSafe(topSlice.amountMinor, snapshot.reportingCurrencyCode, ctx)} across ${topSlice.txCount} entr${topSlice.txCount === 1 ? 'y' : 'ies'}. ${catComparisonText}`,
      metricBadge: `${topSlice.percentInt}% share`,
    });
  }

  // 3. Savings rate / cashflow balance insight
  if (totalIncome > 0 && snapshot.savingsRatePct !== null) {
    if (netSavings >= 0) {
      insights.push({
        id: 'insight-savings-rate',
        severity: snapshot.savingsRatePct >= 20 ? 'positive' : 'info',
        title: `Savings Rate: ${snapshot.savingsRatePct}%`,
        description: `You retained ${formatAmountSafe(netSavings, snapshot.reportingCurrencyCode, ctx)} of ${formatAmountSafe(totalIncome, snapshot.reportingCurrencyCode, ctx)} income in ${snapshot.window.label}.`,
        metricBadge: `${snapshot.savingsRatePct}% saved`,
      });
    } else {
      const deficitMinor = (-netSavings) as MoneyMinorUnits;
      insights.push({
        id: 'insight-deficit',
        severity: 'danger',
        title: 'Cashflow Deficit Detected',
        description: `Expenses exceeded income by ${formatAmountSafe(deficitMinor, snapshot.reportingCurrencyCode, ctx)} in ${snapshot.window.label}.`,
        metricBadge: 'Deficit',
      });
    }
  } else if (totalIncome === 0 && totalExpense > 0) {
    insights.push({
      id: 'insight-no-income',
      severity: 'info',
      title: 'Expenses Recorded Without Income',
      description: `No income entries exist in ${snapshot.window.label}, so a savings rate percentage is omitted.`,
    });
  }

  // 4. Budget health & subscription run-rate insights (optional cross-module context)
  if (ctx.exceededBudgetNames && ctx.exceededBudgetNames.length > 0) {
    insights.push({
      id: 'insight-budget-exceeded',
      severity: 'danger',
      title: `${ctx.exceededBudgetNames.length} Budget${ctx.exceededBudgetNames.length === 1 ? '' : 's'} Over Limit`,
      description: `Exceeded in: ${ctx.exceededBudgetNames.slice(0, 3).join(', ')}.`,
      metricBadge: 'Over Limit',
    });
  } else if (ctx.warningBudgetNames && ctx.warningBudgetNames.length > 0) {
    insights.push({
      id: 'insight-budget-warning',
      severity: 'warning',
      title: `${ctx.warningBudgetNames.length} Budget${ctx.warningBudgetNames.length === 1 ? '' : 's'} Near Limit`,
      description: `Approaching threshold in: ${ctx.warningBudgetNames.slice(0, 3).join(', ')}.`,
      metricBadge: 'Near Cap',
    });
  }

  if (
    ctx.activeSubscriptionCount &&
    ctx.activeSubscriptionCount > 0 &&
    ctx.monthlySubscriptionBurnMinor &&
    ctx.monthlySubscriptionBurnMinor > 0
  ) {
    insights.push({
      id: 'insight-subscription-burn',
      severity: 'info',
      title: `${ctx.activeSubscriptionCount} Active Subscription${ctx.activeSubscriptionCount === 1 ? '' : 's'}`,
      description: `Estimated monthly recurring commitment: ${formatAmountSafe(ctx.monthlySubscriptionBurnMinor, snapshot.reportingCurrencyCode, ctx)}.`,
      metricBadge: 'Recurring',
    });
  }

  return insights;
}
