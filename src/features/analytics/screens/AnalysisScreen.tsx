import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  DatePickerField,
  FilterChipGroup,
  FxConversionBanner,
  GradientHeader,
  IconButton,
  KeyValueRow,
  ListCard,
  MetricCard,
  PageSurface,
  StateBanner,
} from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { DonutChartCard } from '../components/DonutChartCard';
import { DeterministicInsightsSection } from '../components/DeterministicInsightsSection';
import { GroupedBarChartCard } from '../components/GroupedBarChartCard';
import { TrendLineChartCard } from '../components/TrendLineChartCard';
import {
  buildDeterministicInsights,
  type DeterministicInsightCard,
} from '../domain/DeterministicInsightsEngine';
import {
  stepAnalysisReferenceDate,
  type AnalysisPeriodMode,
  type AnalyticsPeriodSnapshot,
} from '../domain/AnalyticsPolicy';

interface AnalysisScreenProps {
  readonly navigation: NativeStackNavigationProp<RootStackParamList>;
}

const PERIOD_CHIPS: readonly { value: AnalysisPeriodMode; label: string }[] = [
  { value: 'DAY', label: 'Day' },
  { value: 'WEEK', label: 'Week' },
  { value: 'MONTH', label: 'Month' },
  { value: 'YEAR', label: 'Year' },
  { value: 'CUSTOM', label: 'Custom' },
];

export function AnalysisScreen({ navigation }: AnalysisScreenProps) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const setHideBalancesSessionOverride = useSessionStore((s) => s.setHideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const today = todayLocalDate();
  const [periodMode, setPeriodMode] = useState<AnalysisPeriodMode>('MONTH');
  const [referenceDate, setReferenceDate] = useState<LocalDate>(today);
  const [customStartDate, setCustomStartDate] = useState<LocalDate>(today);
  const [customEndDate, setCustomEndDate] = useState<LocalDate>(today);
  const [snapshot, setSnapshot] = useState<AnalyticsPeriodSnapshot | null>(null);
  const [insights, setInsights] = useState<DeterministicInsightCard[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    try {
      setErrorMessage(null);
      const container = getAppContainer();
      const [data, budgets, subOverview] = await Promise.all([
        container.ledger.analyticsUseCase.getPeriodAnalytics({
          periodMode,
          referenceDate,
          customStartDate,
          customEndDate,
        }),
        container.ledger.budgetUseCases.listUtilizationSummaries({ referenceDate }),
        container.ledger.subscriptionUseCases.listSubscriptionsOverview(),
      ]);
      setSnapshot(data);
      setInsights(
        buildDeterministicInsights({
          snapshot: data,
          hideBalances: isMasked,
          formatAmount: (m) =>
            MoneyFormatter.format(m, {
              currencyCode: data.reportingCurrencyCode,
              grouping: regional.numberGrouping,
              decimalSeparator: regional.decimalSeparator,
              symbolPlacement: regional.currencySymbolPlacement,
              masked: isMasked,
            }),
          exceededBudgetNames: budgets.filter((b) => b.tone === 'danger').map((b) => b.budget.name),
          warningBudgetNames: budgets.filter((b) => b.tone === 'warning').map((b) => b.budget.name),
          activeSubscriptionCount: subOverview.summary.activeCount,
          monthlySubscriptionBurnMinor: subOverview.summary.totalMonthlyNormalizedMinor,
        })
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to compute period analytics.');
    }
  }, [
    customEndDate,
    customStartDate,
    isMasked,
    periodMode,
    referenceDate,
    regional.currencySymbolPlacement,
    regional.decimalSeparator,
    regional.numberGrouping,
  ]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, focusTick]);

  const fmt = useCallback(
    (minor: number, currencyCode = regional.reportingCurrencyCode) =>
      MoneyFormatter.format(minor, {
        currencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
        masked: isMasked,
      }),
    [
      isMasked,
      regional.currencySymbolPlacement,
      regional.decimalSeparator,
      regional.numberGrouping,
      regional.reportingCurrencyCode,
    ]
  );

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="analysis-header"
        title="Analysis"
        subtitle={snapshot ? `${snapshot.window.label} · ${snapshot.reportingCurrencyCode}` : 'Visual Analytics'}
        rightSlot={
          <IconButton
            testID="analysis-eye-toggle"
            icon={isMasked ? 'eyeOff' : 'eye'}
            variant="tinted"
            accessibilityLabel={isMasked ? 'Show balances' : 'Hide balances'}
            onPress={() => setHideBalancesSessionOverride(!isMasked)}
          />
        }
        includeTopSafeArea
      />

      <PageSurface contentContainerStyle={styles.scrollContent}>
        <FilterChipGroup
          testID="analysis-period-chips"
          options={PERIOD_CHIPS}
          value={periodMode}
          onChange={setPeriodMode}
        />

        {periodMode === 'CUSTOM' ? (
          <ListCard>
            <View style={styles.customDatesRow}>
              <View style={styles.halfCol}>
                <DatePickerField label="From" value={customStartDate} onChange={setCustomStartDate} />
              </View>
              <View style={styles.halfCol}>
                <DatePickerField label="To" value={customEndDate} onChange={setCustomEndDate} />
              </View>
            </View>
          </ListCard>
        ) : (
          <View style={styles.stepperRow}>
            <IconButton
              testID="analysis-prev-period-btn"
              icon="chevronLeft"
              accessibilityLabel="Previous period"
              onPress={() =>
                setReferenceDate((prev) =>
                  stepAnalysisReferenceDate(periodMode, prev, -1, regional.firstDayOfMonth)
                )
              }
            />
            <Text
              testID="analysis-period-label"
              style={{
                color: tokens.colors.textPrimary,
                fontSize: 15,
                fontWeight: '700',
                flex: 1,
                textAlign: 'center',
              }}
            >
              {snapshot?.window.label ?? referenceDate}
            </Text>
            <IconButton
              testID="analysis-next-period-btn"
              icon="chevronRight"
              accessibilityLabel="Next period"
              onPress={() =>
                setReferenceDate((prev) =>
                  stepAnalysisReferenceDate(periodMode, prev, 1, regional.firstDayOfMonth)
                )
              }
            />
          </View>
        )}

        {errorMessage ? (
          <StateBanner kind="error" title="Analytics error" description={errorMessage} />
        ) : null}

        {snapshot && (!snapshot.consolidatedAvailable || snapshot.seriesConsolidatedAvailable === false) ? (
          <FxConversionBanner
            testID="analysis-fx-banner"
            mode="UNAVAILABLE"
            title={`Missing FX snapshot for ${snapshot.missingFxPairs.join(', ')}`}
            metaText="OD-P7-03: Consolidated charts pause when historical FX snapshots are unavailable; native currency subtotals remain visible below."
            onPressManualRate={() => navigation.navigate('Settings')}
          />
        ) : null}

        {snapshot ? (
          <>
            <View style={styles.kpiRow}>
              <View style={styles.kpiItem}>
                <MetricCard
                  testID="analysis-kpi-income"
                  label="Income"
                  value={
                    snapshot.consolidatedAvailable && snapshot.totalIncomeMinor !== null
                      ? fmt(snapshot.totalIncomeMinor, snapshot.reportingCurrencyCode)
                      : 'Unavailable'
                  }
                  tone="income"
                />
              </View>
              <View style={styles.kpiItem}>
                <MetricCard
                  testID="analysis-kpi-expense"
                  label="Expense"
                  value={
                    snapshot.consolidatedAvailable && snapshot.totalExpenseMinor !== null
                      ? fmt(snapshot.totalExpenseMinor, snapshot.reportingCurrencyCode)
                      : 'Unavailable'
                  }
                  tone="expense"
                />
              </View>
            </View>

            <MetricCard
              testID="analysis-kpi-net"
              label={
                snapshot.savingsRatePct !== null
                  ? `Net Savings (${snapshot.savingsRatePct}% rate)`
                  : 'Net Savings'
              }
              value={
                snapshot.consolidatedAvailable && snapshot.netSavingsMinor !== null
                  ? fmt(snapshot.netSavingsMinor, snapshot.reportingCurrencyCode)
                  : 'FX Unavailable'
              }
            />

            {snapshot.nativeSubtotals.length > 0 &&
            (!snapshot.consolidatedAvailable ||
              snapshot.nativeSubtotals.some(
                (n) => n.currencyCode !== snapshot.reportingCurrencyCode
              )) ? (
              <ListCard testID="analysis-native-subtotals">
                <View style={styles.nativeCol}>
                  <Text style={{ color: tokens.colors.textPrimary, fontSize: 14, fontWeight: '700' }}>
                    Per-Currency Cashflow Subtotals
                  </Text>
                  {snapshot.nativeSubtotals.map((n) => (
                    <KeyValueRow
                      key={n.currencyCode}
                      label={`${n.currencyCode} (In ${fmt(n.incomeMinor, n.currencyCode)} / Out ${fmt(n.expenseMinor, n.currencyCode)})`}
                      value={fmt(n.netSavingsMinor, n.currencyCode)}
                    />
                  ))}
                </View>
              </ListCard>
            ) : null}

            <DonutChartCard
              title="Spending by Category"
              subtitle="Net expenses after split allocations & refunds"
              slices={snapshot.expenseSlices}
              totalMinor={snapshot.totalExpenseMinor}
              fxUnavailable={!snapshot.consolidatedAvailable}
              formatAmount={(m) => fmt(m, snapshot.reportingCurrencyCode)}
              onPressSlice={(slice) =>
                navigation.navigate('CustomDateView', {
                  initialFromDate: snapshot.window.startDate,
                  initialToDate: snapshot.window.endDate,
                  initialTypeTab: 'EXPENSE',
                  initialCategoryId:
                    slice.categoryId !== 'UNCATEGORIZED' ? slice.categoryId : undefined,
                  initialCategoryLabel: slice.categoryName,
                })
              }
            />

            <GroupedBarChartCard
              title="Income vs Expense"
              subtitle="Period cashflow comparison"
              series={snapshot.series}
              fxUnavailable={!snapshot.consolidatedAvailable || snapshot.seriesConsolidatedAvailable === false}
              formatAmount={(m) => fmt(m, snapshot.reportingCurrencyCode)}
            />

            <TrendLineChartCard
              title="Net Savings Trend"
              subtitle="Income minus net expense over time"
              series={snapshot.series}
              fxUnavailable={!snapshot.consolidatedAvailable || snapshot.seriesConsolidatedAvailable === false}
              formatAmount={(m) => fmt(m, snapshot.reportingCurrencyCode)}
            />

            <DeterministicInsightsSection insights={insights} />

            <AppButton
              testID="analysis-open-detailed-reports-btn"
              title="Detailed Reports & Export"
              variant="primary"
              leftIcon="fileText"
              onPress={() =>
                navigation.navigate('DetailedReports', {
                  initialPeriodMode: periodMode,
                  initialReferenceDate: referenceDate,
                })
              }
            />

            <AppButton
              testID="analysis-open-custom-date-btn"
              title="Inspect Filtered Period Transactions"
              variant="secondary"
              onPress={() =>
                navigation.navigate('CustomDateView', {
                  initialFromDate: snapshot.window.startDate,
                  initialToDate: snapshot.window.endDate,
                })
              }
            />
          </>
        ) : null}
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { gap: 12, paddingBottom: 32 },
  customDatesRow: { flexDirection: 'row', gap: 10 },
  halfCol: { flex: 1 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiItem: { flex: 1 },
  nativeCol: { gap: 6 },
});
