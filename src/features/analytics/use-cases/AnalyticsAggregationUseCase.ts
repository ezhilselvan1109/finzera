import { nowUtcIso, type LocalDate, type UtcIsoTimestamp } from '@core/domain/LocalDate';
import {
  addMinorUnits,
  roundHalfUpBigInt,
  subtractMinorUnits,
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import type { SQLiteConnection, SqlBindValue } from '@database/types';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import {
  resolveTransactionReportingAmount,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import {
  buildCategorySlices,
  buildSeriesBuckets,
  computeSavingsRatePct,
  resolveAnalysisPeriodWindow,
  type AnalysisPeriodMode,
  type AnalyticsFilterOptions,
  type AnalyticsNativeSubtotal,
  type AnalyticsPeriodSnapshot,
  type AnalyticsSeriesBucketDef,
  type AnalyticsSeriesPoint,
  type CategoryBreakdownSlice,
} from '../domain/AnalyticsPolicy';

interface DirectAggRow {
  tx_type: 'INCOME' | 'EXPENSE';
  category_id: string;
  currency_code: string;
  tx_date: string;
  applied_fx_numerator: string | null;
  applied_fx_denominator: string | null;
  fx_rate_scale: number | null;
  fx_effective_date: string | null;
  fx_retrieved_utc: string | null;
  fx_source: string | null;
  fx_provider_name: string | null;
  reporting_currency_at_post: string | null;
  native_sum_minor: number;
  converted_sum_minor: number | null;
  tx_count: number;
}

interface SplitRefundAggRow {
  tx_id: string;
  parent_id: string | null;
  category_id: string;
  currency_code: string;
  tx_date: string;
  parent_tx_date: string | null;
  applied_fx_numerator: string | null;
  applied_fx_denominator: string | null;
  fx_rate_scale: number | null;
  fx_effective_date: string | null;
  fx_retrieved_utc: string | null;
  fx_source: string | null;
  fx_provider_name: string | null;
  reporting_currency_at_post: string | null;
  native_amount_minor: number;
  refund_total_minor: number;
  parent_total_minor: number | null;
  split_amount_minor: number | null;
  converted_reporting_minor: number | null;
}

interface FilterWhereClause {
  readonly sql: string;
  readonly params: readonly SqlBindValue[];
}

function buildFilterWhere(
  alias: string,
  filters?: AnalyticsFilterOptions
): FilterWhereClause {
  const parts: string[] = [];
  const params: SqlBindValue[] = [];

  if (filters?.accountIds && filters.accountIds.length > 0) {
    const placeholders = filters.accountIds.map(() => '?').join(', ');
    parts.push(`${alias}.account_id IN (${placeholders})`);
    params.push(...filters.accountIds);
  }
  if (filters?.tagIds && filters.tagIds.length > 0) {
    const placeholders = filters.tagIds.map(() => '?').join(', ');
    parts.push(
      `EXISTS (SELECT 1 FROM transaction_tags tt WHERE tt.transaction_id = ${alias}.id AND tt.tag_id IN (${placeholders}))`
    );
    params.push(...filters.tagIds);
  }

  return {
    sql: parts.length > 0 ? ` AND ${parts.join(' AND ')}` : '',
    params,
  };
}

function convertBucketAmount(params: {
  readonly nativeMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly txDate: LocalDate;
  readonly reportingCurrencyCode: string;
  readonly reportingAtPost: string | null;
  readonly preConvertedReportingMinor: number | null;
  readonly appliedFxNumerator: string | null;
  readonly appliedFxDenominator: string | null;
  readonly fxRateScale: number | null;
  readonly fxEffectiveDate: string | null;
  readonly fxRetrievedUtc: string | null;
  readonly fxSource: string | null;
  readonly fxProviderName: string | null;
  readonly fxRates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}):
  | { readonly available: true; readonly amountMinor: MoneyMinorUnits }
  | { readonly available: false; readonly pairKey: string } {
  if (params.currencyCode === params.reportingCurrencyCode) {
    return { available: true, amountMinor: params.nativeMinor };
  }
  if (
    params.reportingAtPost === params.reportingCurrencyCode &&
    params.preConvertedReportingMinor !== null
  ) {
    return { available: true, amountMinor: toMoneyMinorUnits(params.preConvertedReportingMinor) };
  }
  const res = resolveTransactionReportingAmount({
    transaction: {
      currencyCode: params.currencyCode,
      amountMinor: params.nativeMinor,
      txDate: params.txDate,
      fxSnapshot: {
        appliedFxNumerator: params.appliedFxNumerator,
        appliedFxDenominator: params.appliedFxDenominator,
        fxRateScale: params.fxRateScale,
        fxEffectiveDate: params.fxEffectiveDate as LocalDate | null,
        fxRetrievedUtc: params.fxRetrievedUtc as UtcIsoTimestamp | null,
        fxSource: params.fxSource,
        fxProviderName: params.fxProviderName,
        reportingCurrencyAtPost: params.reportingAtPost,
        convertedReportingMinor: params.preConvertedReportingMinor !== null
          ? toMoneyMinorUnits(params.preConvertedReportingMinor)
          : null,
      },
    },
    targetReportingCurrencyCode: params.reportingCurrencyCode,
    rates: params.fxRates,
    referenceNowUtc: params.referenceNowUtc,
  });
  if (!res.available) {
    return {
      available: false,
      pairKey: `${res.sourceCurrencyCode}/${res.targetCurrencyCode} (${res.txDate})`,
    };
  }
  return { available: true, amountMinor: res.amountMinor };
}

interface PeriodAggregationResult {
  readonly consolidatedAvailable: boolean;
  readonly missingFxPairs: readonly string[];
  readonly totalIncomeMinor: MoneyMinorUnits | null;
  readonly totalExpenseMinor: MoneyMinorUnits | null;
  readonly expenseSlices: readonly CategoryBreakdownSlice[];
  readonly incomeSlices: readonly CategoryBreakdownSlice[];
  readonly nativeSubtotals: readonly AnalyticsNativeSubtotal[];
  readonly byDayIncome: ReadonlyMap<LocalDate, MoneyMinorUnits>;
  readonly byDayExpense: ReadonlyMap<LocalDate, MoneyMinorUnits>;
}

export class AnalyticsAggregationUseCase {
  constructor(
    private readonly db: SQLiteConnection,
    private readonly categoryRepo: CategoryRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository
  ) {}

  private buildCategoryExpansionSet(
    filterCategoryIds: readonly string[] | undefined,
    categoriesById: ReadonlyMap<string, CategoryRecord>
  ): Set<string> | null {
    if (!filterCategoryIds || filterCategoryIds.length === 0) return null;
    const set = new Set<string>(filterCategoryIds);
    for (const cat of categoriesById.values()) {
      if (cat.parentId && set.has(cat.parentId)) {
        set.add(cat.id);
      }
    }
    return set;
  }

  private async aggregateDateSpan(params: {
    readonly startDate: LocalDate;
    readonly endDate: LocalDate;
    readonly reportingCurrencyCode: string;
    readonly categoriesById: ReadonlyMap<string, CategoryRecord>;
    readonly fxRates: readonly FxRateEntry[];
    readonly referenceNowUtc: UtcIsoTimestamp;
    readonly filters?: AnalyticsFilterOptions;
  }): Promise<PeriodAggregationResult> {
    const filterWhere = buildFilterWhere('t', params.filters);
    const allowedCatSet = this.buildCategoryExpansionSet(
      params.filters?.categoryIds,
      params.categoriesById
    );

    const hasCategoryFilterFlag = allowedCatSet !== null ? 1 : 0;

    // 1. Pre-aggregate non-split INCOME & EXPENSE rows directly in SQLite (fast <= 15ms even on 10k rows)
    const directRows = await this.db.getAllAsync<DirectAggRow>(
      `SELECT
         t.tx_type,
         COALESCE(t.category_id, 'UNCATEGORIZED') AS category_id,
         t.currency_code,
         CASE WHEN ? = 0 AND (t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL))
           THEN ''
           ELSE t.tx_date
         END AS tx_date,
         CASE WHEN t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL)
           THEN NULL ELSE t.applied_fx_numerator END AS applied_fx_numerator,
         CASE WHEN t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL)
           THEN NULL ELSE t.applied_fx_denominator END AS applied_fx_denominator,
         NULL AS fx_rate_scale,
         NULL AS fx_effective_date,
         NULL AS fx_retrieved_utc,
         NULL AS fx_source,
         NULL AS fx_provider_name,
         CASE WHEN t.reporting_currency_at_post = ? THEN t.reporting_currency_at_post ELSE NULL END AS reporting_currency_at_post,
         SUM(t.amount_minor) AS native_sum_minor,
         SUM(CASE WHEN t.reporting_currency_at_post = ? THEN t.converted_reporting_minor ELSE NULL END) AS converted_sum_minor,
         COUNT(*) AS tx_count
       FROM transactions t
       WHERE t.deleted_at_utc IS NULL
         AND t.is_split = 0
         AND t.tx_type IN ('INCOME', 'EXPENSE')
         AND t.tx_date >= ?
         AND t.tx_date <= ?
         ${filterWhere.sql}
       GROUP BY 1, 2, 3, 4, 5, 6, 12;`,
      [
        hasCategoryFilterFlag,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.startDate,
        params.endDate,
        ...filterWhere.params,
      ]
    );

    // 2. Daily grouped cashflow sums for unscoped fast series bucketing (all currencies pre-summed in SQL)
    const dailyRows = allowedCatSet
      ? []
      : await this.db.getAllAsync<{
          tx_date: string;
          tx_type: 'INCOME' | 'EXPENSE' | 'REFUND';
          currency_code: string;
          reporting_currency_at_post: string | null;
          applied_fx_numerator: string | null;
          applied_fx_denominator: string | null;
          native_sum_minor: number;
          converted_sum_minor: number | null;
        }>(
          `SELECT
             t.tx_date,
             t.tx_type,
             t.currency_code,
             CASE WHEN t.reporting_currency_at_post = ? THEN t.reporting_currency_at_post ELSE NULL END AS reporting_currency_at_post,
             CASE WHEN t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL)
               THEN NULL ELSE t.applied_fx_numerator END AS applied_fx_numerator,
             CASE WHEN t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL)
               THEN NULL ELSE t.applied_fx_denominator END AS applied_fx_denominator,
             SUM(t.amount_minor) AS native_sum_minor,
             SUM(CASE WHEN t.reporting_currency_at_post = ? THEN t.converted_reporting_minor ELSE NULL END) AS converted_sum_minor
           FROM transactions t
           WHERE t.deleted_at_utc IS NULL
             AND t.tx_type IN ('INCOME', 'EXPENSE', 'REFUND')
             AND t.tx_date >= ?
             AND t.tx_date <= ?
             ${filterWhere.sql}
           GROUP BY 1, 2, 3, 4, 5, 6;`,
          [
            params.reportingCurrencyCode,
            params.reportingCurrencyCode,
            params.reportingCurrencyCode,
            params.reportingCurrencyCode,
            params.reportingCurrencyCode,
            params.reportingCurrencyCode,
            params.startDate,
            params.endDate,
            ...filterWhere.params,
          ]
        );

    // 3. Split expense allocations (OD-P5-01)
    const splitRows = await this.db.getAllAsync<{
      category_id: string;
      currency_code: string;
      tx_date: string;
      applied_fx_numerator: string | null;
      applied_fx_denominator: string | null;
      reporting_currency_at_post: string | null;
      split_sum_minor: number;
      parent_sum_minor: number;
      parent_converted_sum_minor: number | null;
      split_count: number;
    }>(
      `SELECT
         s.category_id,
         t.currency_code,
         CASE WHEN ? = 0 AND (t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL))
           THEN '' ELSE t.tx_date END AS tx_date,
         CASE WHEN t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL)
           THEN NULL ELSE t.applied_fx_numerator END AS applied_fx_numerator,
         CASE WHEN t.currency_code = ? OR (t.reporting_currency_at_post = ? AND t.converted_reporting_minor IS NOT NULL)
           THEN NULL ELSE t.applied_fx_denominator END AS applied_fx_denominator,
         CASE WHEN t.reporting_currency_at_post = ? THEN t.reporting_currency_at_post ELSE NULL END AS reporting_currency_at_post,
         SUM(s.amount_minor) AS split_sum_minor,
         SUM(t.amount_minor) AS parent_sum_minor,
         SUM(CASE WHEN t.reporting_currency_at_post = ? THEN t.converted_reporting_minor ELSE NULL END) AS parent_converted_sum_minor,
         COUNT(*) AS split_count
       FROM transaction_splits s
       INNER JOIN transactions t ON t.id = s.transaction_id
       WHERE t.deleted_at_utc IS NULL
         AND t.is_split = 1
         AND t.tx_type = 'EXPENSE'
         AND t.tx_date >= ?
         AND t.tx_date <= ?
         ${filterWhere.sql}
       GROUP BY 1, 2, 3, 4, 5, 6;`,
      [
        hasCategoryFilterFlag,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.reportingCurrencyCode,
        params.startDate,
        params.endDate,
        ...filterWhere.params,
      ]
    );

    // 4. Refunds (including proportional Full Receipt Refund over split parents per OD-P5-02)
    const refundRows = await this.db.getAllAsync<SplitRefundAggRow>(
      `SELECT
         t.id AS tx_id,
         t.parent_transaction_id AS parent_id,
         COALESCE(t.category_id, s.category_id, 'UNCATEGORIZED') AS category_id,
         t.currency_code,
         t.tx_date,
         p.tx_date AS parent_tx_date,
         t.applied_fx_numerator,
         t.applied_fx_denominator,
         t.fx_rate_scale,
         t.fx_effective_date,
         t.fx_retrieved_utc,
         t.fx_source,
         t.fx_provider_name,
         t.reporting_currency_at_post,
         CASE
           WHEN t.category_id IS NOT NULL OR p.is_split IS NULL OR p.is_split = 0 OR p.amount_minor <= 0
             THEN t.amount_minor
           ELSE 0
         END AS native_amount_minor,
         t.amount_minor AS refund_total_minor,
         p.amount_minor AS parent_total_minor,
         s.amount_minor AS split_amount_minor,
         t.converted_reporting_minor
       FROM transactions t
       LEFT JOIN transactions p ON p.id = t.parent_transaction_id AND t.category_id IS NULL AND p.is_split = 1
       LEFT JOIN transaction_splits s ON s.transaction_id = p.id
       WHERE t.deleted_at_utc IS NULL
         AND t.tx_type = 'REFUND'
         AND t.tx_date >= ?
         AND t.tx_date <= ?
         ${filterWhere.sql};`,
      [params.startDate, params.endDate, ...filterWhere.params]
    );

    let consolidatedAvailable = true;
    const missingPairs = new Set<string>();
    const nativeMap = new Map<string, { income: MoneyMinorUnits; expense: MoneyMinorUnits }>();
    const addNative = (currency: string, kind: 'INCOME' | 'EXPENSE', delta: MoneyMinorUnits) => {
      const existing = nativeMap.get(currency) ?? {
        income: toMoneyMinorUnits(0),
        expense: toMoneyMinorUnits(0),
      };
      if (kind === 'INCOME') {
        existing.income = addMinorUnits(existing.income, delta);
      } else {
        existing.expense = addMinorUnits(existing.expense, delta);
      }
      nativeMap.set(currency, existing);
    };

    const incomeTotals = new Map<string, { amountMinor: MoneyMinorUnits; txCount: number }>();
    const expenseTotals = new Map<string, { amountMinor: MoneyMinorUnits; txCount: number }>();
    const byDayIncome = new Map<LocalDate, MoneyMinorUnits>();
    const byDayExpense = new Map<LocalDate, MoneyMinorUnits>();
    let totalIncome = toMoneyMinorUnits(0);
    let totalExpense = toMoneyMinorUnits(0);

    const addCatTotal = (
      map: Map<string, { amountMinor: MoneyMinorUnits; txCount: number }>,
      catId: string,
      delta: MoneyMinorUnits,
      cntDelta: number
    ) => {
      const prev = map.get(catId) ?? { amountMinor: toMoneyMinorUnits(0), txCount: 0 };
      map.set(catId, {
        amountMinor: addMinorUnits(prev.amountMinor, delta),
        txCount: prev.txCount + cntDelta,
      });
    };

    for (const row of directRows) {
      if (allowedCatSet && !allowedCatSet.has(row.category_id)) {
        continue;
      }
      addNative(row.currency_code, row.tx_type, toMoneyMinorUnits(row.native_sum_minor));
      const conv = convertBucketAmount({
        nativeMinor: toMoneyMinorUnits(row.native_sum_minor),
        currencyCode: row.currency_code,
        txDate: (row.tx_date || params.startDate) as LocalDate,
        reportingCurrencyCode: params.reportingCurrencyCode,
        reportingAtPost: row.reporting_currency_at_post,
        preConvertedReportingMinor: row.converted_sum_minor,
        appliedFxNumerator: row.applied_fx_numerator,
        appliedFxDenominator: row.applied_fx_denominator,
        fxRateScale: row.fx_rate_scale,
        fxEffectiveDate: row.fx_effective_date,
        fxRetrievedUtc: row.fx_retrieved_utc,
        fxSource: row.fx_source,
        fxProviderName: row.fx_provider_name,
        fxRates: params.fxRates,
        referenceNowUtc: params.referenceNowUtc,
      });
      if (!conv.available) {
        consolidatedAvailable = false;
        missingPairs.add(conv.pairKey);
      } else if (row.tx_type === 'INCOME') {
        totalIncome = addMinorUnits(totalIncome, conv.amountMinor);
        addCatTotal(incomeTotals, row.category_id, conv.amountMinor, row.tx_count);
        if (allowedCatSet && row.tx_date) {
          const d = row.tx_date as LocalDate;
          byDayIncome.set(d, addMinorUnits(byDayIncome.get(d) ?? toMoneyMinorUnits(0), conv.amountMinor));
        }
      } else {
        totalExpense = addMinorUnits(totalExpense, conv.amountMinor);
        addCatTotal(expenseTotals, row.category_id, conv.amountMinor, row.tx_count);
        if (allowedCatSet && row.tx_date) {
          const d = row.tx_date as LocalDate;
          byDayExpense.set(d, addMinorUnits(byDayExpense.get(d) ?? toMoneyMinorUnits(0), conv.amountMinor));
        }
      }
    }

    for (const row of splitRows) {
      if (allowedCatSet && !allowedCatSet.has(row.category_id)) {
        continue;
      }
      const splitNative = toMoneyMinorUnits(row.split_sum_minor);
      addNative(row.currency_code, 'EXPENSE', splitNative);
      let convAmount: MoneyMinorUnits | null = null;
      if (row.currency_code === params.reportingCurrencyCode) {
        convAmount = splitNative;
      } else if (
        row.reporting_currency_at_post === params.reportingCurrencyCode &&
        row.parent_converted_sum_minor !== null &&
        row.parent_sum_minor > 0
      ) {
        convAmount = toMoneyMinorUnits(
          Number(
            roundHalfUpBigInt(
              BigInt(row.parent_converted_sum_minor) * BigInt(row.split_sum_minor),
              BigInt(row.parent_sum_minor)
            )
          )
        );
      } else {
        const conv = convertBucketAmount({
          nativeMinor: splitNative,
          currencyCode: row.currency_code,
          txDate: (row.tx_date || params.startDate) as LocalDate,
          reportingCurrencyCode: params.reportingCurrencyCode,
          reportingAtPost: row.reporting_currency_at_post,
          preConvertedReportingMinor: null,
          appliedFxNumerator: row.applied_fx_numerator,
          appliedFxDenominator: row.applied_fx_denominator,
          fxRateScale: null,
          fxEffectiveDate: null,
          fxRetrievedUtc: null,
          fxSource: null,
          fxProviderName: null,
          fxRates: params.fxRates,
          referenceNowUtc: params.referenceNowUtc,
        });
        if (!conv.available) {
          consolidatedAvailable = false;
          missingPairs.add(conv.pairKey);
        } else {
          convAmount = conv.amountMinor;
        }
      }
      if (convAmount !== null) {
        totalExpense = addMinorUnits(totalExpense, convAmount);
        addCatTotal(expenseTotals, row.category_id, convAmount, row.split_count);
        if (allowedCatSet && row.tx_date) {
          const d = row.tx_date as LocalDate;
          byDayExpense.set(d, addMinorUnits(byDayExpense.get(d) ?? toMoneyMinorUnits(0), convAmount));
        }
      }
    }

    for (const rf of refundRows) {
      if (allowedCatSet && !allowedCatSet.has(rf.category_id)) {
        continue;
      }
      let eligibleNative: MoneyMinorUnits;
      if (
        rf.split_amount_minor !== null &&
        rf.parent_total_minor !== null &&
        rf.parent_total_minor > 0 &&
        rf.native_amount_minor === 0
      ) {
        eligibleNative = toMoneyMinorUnits(
          Number(
            roundHalfUpBigInt(
              BigInt(rf.refund_total_minor) * BigInt(rf.split_amount_minor),
              BigInt(rf.parent_total_minor)
            )
          )
        );
      } else {
        eligibleNative = toMoneyMinorUnits(rf.native_amount_minor);
      }

      if (eligibleNative <= 0) continue;
      addNative(rf.currency_code, 'EXPENSE', toMoneyMinorUnits(-eligibleNative));

      const preConvScaled =
        rf.converted_reporting_minor !== null &&
        rf.reporting_currency_at_post === params.reportingCurrencyCode &&
        rf.refund_total_minor > 0
          ? eligibleNative === rf.refund_total_minor
            ? rf.converted_reporting_minor
            : Number(
                roundHalfUpBigInt(
                  BigInt(rf.converted_reporting_minor) * BigInt(eligibleNative),
                  BigInt(rf.refund_total_minor)
                )
              )
          : null;

      const conv = convertBucketAmount({
        nativeMinor: eligibleNative,
        currencyCode: rf.currency_code,
        txDate: (rf.parent_tx_date ?? rf.tx_date) as LocalDate,
        reportingCurrencyCode: params.reportingCurrencyCode,
        reportingAtPost: rf.reporting_currency_at_post,
        preConvertedReportingMinor: preConvScaled,
        appliedFxNumerator: rf.applied_fx_numerator,
        appliedFxDenominator: rf.applied_fx_denominator,
        fxRateScale: rf.fx_rate_scale,
        fxEffectiveDate: rf.fx_effective_date,
        fxRetrievedUtc: rf.fx_retrieved_utc,
        fxSource: rf.fx_source,
        fxProviderName: rf.fx_provider_name,
        fxRates: params.fxRates,
        referenceNowUtc: params.referenceNowUtc,
      });
      if (!conv.available) {
        consolidatedAvailable = false;
        missingPairs.add(conv.pairKey);
      } else {
        totalExpense = subtractMinorUnits(totalExpense, conv.amountMinor);
        addCatTotal(expenseTotals, rf.category_id, toMoneyMinorUnits(-conv.amountMinor), 0);
        if (allowedCatSet && rf.tx_date) {
          const d = rf.tx_date as LocalDate;
          byDayExpense.set(d, subtractMinorUnits(byDayExpense.get(d) ?? toMoneyMinorUnits(0), conv.amountMinor));
        }
      }
    }

    if (!allowedCatSet) {
      for (const row of dailyRows) {
        const d = row.tx_date as LocalDate;
        const conv = convertBucketAmount({
          nativeMinor: toMoneyMinorUnits(row.native_sum_minor),
          currencyCode: row.currency_code,
          txDate: d,
          reportingCurrencyCode: params.reportingCurrencyCode,
          reportingAtPost: row.reporting_currency_at_post,
          preConvertedReportingMinor: row.converted_sum_minor,
          appliedFxNumerator: row.applied_fx_numerator,
          appliedFxDenominator: row.applied_fx_denominator,
          fxRateScale: null,
          fxEffectiveDate: null,
          fxRetrievedUtc: null,
          fxSource: null,
          fxProviderName: null,
          fxRates: params.fxRates,
          referenceNowUtc: params.referenceNowUtc,
        });
        if (!conv.available) {
          consolidatedAvailable = false;
          missingPairs.add(conv.pairKey);
          continue;
        }
        if (row.tx_type === 'INCOME') {
          byDayIncome.set(d, addMinorUnits(byDayIncome.get(d) ?? toMoneyMinorUnits(0), conv.amountMinor));
        } else if (row.tx_type === 'EXPENSE') {
          byDayExpense.set(d, addMinorUnits(byDayExpense.get(d) ?? toMoneyMinorUnits(0), conv.amountMinor));
        } else {
          byDayExpense.set(d, subtractMinorUnits(byDayExpense.get(d) ?? toMoneyMinorUnits(0), conv.amountMinor));
        }
      }
    }

    const nativeSubtotals: AnalyticsNativeSubtotal[] = Array.from(nativeMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currencyCode, v]) => ({
        currencyCode,
        incomeMinor: v.income,
        expenseMinor: v.expense,
        netSavingsMinor: subtractMinorUnits(v.income, v.expense),
      }));

    return {
      consolidatedAvailable,
      missingFxPairs: Array.from(missingPairs).sort(),
      totalIncomeMinor: consolidatedAvailable ? totalIncome : null,
      totalExpenseMinor: consolidatedAvailable ? totalExpense : null,
      expenseSlices: consolidatedAvailable
        ? buildCategorySlices({
            totalsByCategoryId: expenseTotals,
            categoriesById: params.categoriesById,
          })
        : [],
      incomeSlices: consolidatedAvailable
        ? buildCategorySlices({
            totalsByCategoryId: incomeTotals,
            categoriesById: params.categoriesById,
          })
        : [],
      nativeSubtotals,
      byDayIncome,
      byDayExpense,
    };
  }

  private async buildBucketsSeries(params: {
    readonly bucketDefs: readonly AnalyticsSeriesBucketDef[];
    readonly byDayIncome: ReadonlyMap<LocalDate, MoneyMinorUnits>;
    readonly byDayExpense: ReadonlyMap<LocalDate, MoneyMinorUnits>;
    readonly coveredStartDate: LocalDate;
    readonly coveredEndDate: LocalDate;
    readonly reportingCurrencyCode: string;
    readonly categoriesById: ReadonlyMap<string, CategoryRecord>;
    readonly fxRates: readonly FxRateEntry[];
    readonly referenceNowUtc: UtcIsoTimestamp;
    readonly filters?: AnalyticsFilterOptions;
  }): Promise<{ readonly series: AnalyticsSeriesPoint[]; readonly missingFx: readonly string[] }> {
    const firstBucketStart = params.bucketDefs[0]?.startDate ?? params.coveredStartDate;
    const lastBucketEnd =
      params.bucketDefs[params.bucketDefs.length - 1]?.endDate ?? params.coveredEndDate;

    let mergedIncome = params.byDayIncome;
    let mergedExpense = params.byDayExpense;
    const extraMissing = new Set<string>();

    if (
      firstBucketStart < params.coveredStartDate ||
      lastBucketEnd > params.coveredEndDate
    ) {
      const spanAgg = await this.aggregateDateSpan({
        startDate: firstBucketStart,
        endDate: lastBucketEnd,
        reportingCurrencyCode: params.reportingCurrencyCode,
        categoriesById: params.categoriesById,
        fxRates: params.fxRates,
        referenceNowUtc: params.referenceNowUtc,
        filters: params.filters,
      });
      mergedIncome = spanAgg.byDayIncome;
      mergedExpense = spanAgg.byDayExpense;
      spanAgg.missingFxPairs.forEach((p) => extraMissing.add(p));
    }

    const series: AnalyticsSeriesPoint[] = params.bucketDefs.map((b) => {
      let inc = toMoneyMinorUnits(0);
      let exp = toMoneyMinorUnits(0);
      for (const [d, amt] of mergedIncome.entries()) {
        if (d >= b.startDate && d <= b.endDate) {
          inc = addMinorUnits(inc, amt);
        }
      }
      for (const [d, amt] of mergedExpense.entries()) {
        if (d >= b.startDate && d <= b.endDate) {
          exp = addMinorUnits(exp, amt);
        }
      }
      return {
        key: b.key,
        label: b.label,
        incomeMinor: inc,
        expenseMinor: exp,
        netSavingsMinor: subtractMinorUnits(inc, exp),
      };
    });

    return { series, missingFx: Array.from(extraMissing) };
  }

  async getPeriodAnalytics(params: {
    readonly periodMode: AnalysisPeriodMode;
    readonly referenceDate: LocalDate;
    readonly customStartDate?: LocalDate;
    readonly customEndDate?: LocalDate;
    readonly filters?: AnalyticsFilterOptions;
  }): Promise<AnalyticsPeriodSnapshot> {
    const startMs = Date.now();
    const referenceNowUtc = nowUtcIso();
    const [prefs, categories, fxRates] = await Promise.all([
      this.settingsRepo.loadPreferences(),
      this.categoryRepo.listAll({ includeArchived: true }),
      this.fxRateRepo.listAll(),
    ]);
    const categoriesById = new Map<string, CategoryRecord>(categories.map((c) => [c.id, c]));
    const window = resolveAnalysisPeriodWindow({
      mode: params.periodMode,
      referenceDate: params.referenceDate,
      weekStartsOn: prefs.regional.weekStartsOn,
      firstDayOfMonth: prefs.regional.firstDayOfMonth,
      customStartDate: params.customStartDate,
      customEndDate: params.customEndDate,
    });

    const [currentAgg, priorAgg] = await Promise.all([
      this.aggregateDateSpan({
        startDate: window.startDate,
        endDate: window.endDate,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        categoriesById,
        fxRates,
        referenceNowUtc,
        filters: params.filters,
      }),
      this.aggregateDateSpan({
        startDate: window.previousStartDate,
        endDate: window.previousEndDate,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        categoriesById,
        fxRates,
        referenceNowUtc,
        filters: params.filters,
      }),
    ]);

    const bucketDefs = buildSeriesBuckets(window);
    const { series, missingFx } = await this.buildBucketsSeries({
      bucketDefs,
      byDayIncome: currentAgg.byDayIncome,
      byDayExpense: currentAgg.byDayExpense,
      coveredStartDate: window.startDate,
      coveredEndDate: window.endDate,
      reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
      categoriesById,
      fxRates,
      referenceNowUtc,
      filters: params.filters,
    });

    const allMissing = Array.from(new Set([...currentAgg.missingFxPairs, ...missingFx])).sort();
    const netSavingsMinor =
      currentAgg.consolidatedAvailable &&
      currentAgg.totalIncomeMinor !== null &&
      currentAgg.totalExpenseMinor !== null
        ? subtractMinorUnits(currentAgg.totalIncomeMinor, currentAgg.totalExpenseMinor)
        : null;
    const priorNetSavingsMinor =
      priorAgg.consolidatedAvailable &&
      priorAgg.totalIncomeMinor !== null &&
      priorAgg.totalExpenseMinor !== null
        ? subtractMinorUnits(priorAgg.totalIncomeMinor, priorAgg.totalExpenseMinor)
        : null;

    const savingsRatePct =
      currentAgg.consolidatedAvailable &&
      currentAgg.totalIncomeMinor !== null &&
      currentAgg.totalExpenseMinor !== null
        ? computeSavingsRatePct(currentAgg.totalIncomeMinor, currentAgg.totalExpenseMinor)
        : null;

    return {
      window,
      reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
      consolidatedAvailable: currentAgg.consolidatedAvailable,
      seriesConsolidatedAvailable: currentAgg.consolidatedAvailable && missingFx.length === 0,
      missingFxPairs: allMissing,
      totalIncomeMinor: currentAgg.totalIncomeMinor,
      totalExpenseMinor: currentAgg.totalExpenseMinor,
      netSavingsMinor,
      savingsRatePct,
      priorIncomeMinor: priorAgg.totalIncomeMinor,
      priorExpenseMinor: priorAgg.totalExpenseMinor,
      priorNetSavingsMinor,
      expenseSlices: currentAgg.expenseSlices,
      incomeSlices: currentAgg.incomeSlices,
      priorExpenseSlices: priorAgg.expenseSlices,
      series,
      nativeSubtotals: currentAgg.nativeSubtotals,
      queryDurationMs: Date.now() - startMs,
    };
  }
}
