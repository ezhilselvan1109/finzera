import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso, todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import type { MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { BudgetUtilizationSummary } from '@features/budgets/domain/BudgetPolicy';
import type { NetWorthBalanceSheetSnapshot } from '@features/wealth/domain/NetWorthPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  FilterChipGroup,
  FxConversionBanner,
  GradientHeader,
  IconButton,
  KeyValueRow,
  ListCard,
  MetricCard,
  PageSurface,
  ProgressBar,
  SectionHeader,
  StateBanner,
} from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { DeterministicInsightsSection } from '../components/DeterministicInsightsSection';
import { DonutChartCard } from '../components/DonutChartCard';
import { ExportOptionsSheet } from '../components/ExportOptionsSheet';
import { GroupedBarChartCard } from '../components/GroupedBarChartCard';
import {
  stepAnalysisReferenceDate,
  type AnalysisPeriodMode,
  type AnalyticsPeriodSnapshot,
} from '../domain/AnalyticsPolicy';
import {
  buildDeterministicInsights,
  type DeterministicInsightCard,
} from '../domain/DeterministicInsightsEngine';
import {
  cleanupStaleExportFiles,
  exportFinancialReport,
  type ReportExportFormat,
} from '../infra/ReportExportAdapter';

type Props = NativeStackScreenProps<RootStackParamList, 'DetailedReports'>;
type ReportTab = 'OVERVIEW' | 'INCOME' | 'EXPENSE' | 'CATEGORY';

const TAB_OPTIONS: Array<{ value: ReportTab; label: string }> = [
  { value: 'OVERVIEW', label: 'Overview' },
  { value: 'INCOME', label: 'Income' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'CATEGORY', label: 'Category' },
];

const PERIOD_OPTIONS: Array<{ value: AnalysisPeriodMode; label: string }> = [
  { value: 'WEEK', label: 'Week' },
  { value: 'MONTH', label: 'Month' },
  { value: 'YEAR', label: 'Year' },
];

export function DetailedReportsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const securityHideBalances = useSessionStore((s) => s.preferences.security.hideBalances);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const hideBalances = hideSessionOverride ?? securityHideBalances;

  const [activeTab, setActiveTab] = useState<ReportTab>('OVERVIEW');
  const [periodMode, setPeriodMode] = useState<AnalysisPeriodMode>(
    route.params?.initialPeriodMode ?? 'MONTH'
  );
  const [referenceDate, setReferenceDate] = useState<LocalDate>(
    (route.params?.initialReferenceDate as LocalDate | undefined) ?? todayLocalDate()
  );

  const [snapshot, setSnapshot] = useState<AnalyticsPeriodSnapshot | null>(null);
  const [netWorth, setNetWorth] = useState<NetWorthBalanceSheetSnapshot | null>(null);
  const [budgets, setBudgets] = useState<BudgetUtilizationSummary[]>([]);
  const [insights, setInsights] = useState<DeterministicInsightCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [exportSheetVisible, setExportSheetVisible] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'info' | 'error';
    title: string;
    description: string;
  } | null>(null);

  const formatAmount = useCallback(
    (minor: MoneyMinorUnits, currencyCode?: string, showSign = false) =>
      MoneyFormatter.format(minor, {
        currencyCode: currencyCode ?? snapshot?.reportingCurrencyCode ?? regional.reportingCurrencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
        showSign,
        masked: hideBalances,
      }),
    [hideBalances, regional, snapshot?.reportingCurrencyCode]
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const container = getAppContainer();
      const [snap, nw, budgetList, subOverview] = await Promise.all([
        container.ledger.analyticsUseCase.getPeriodAnalytics({
          periodMode,
          referenceDate,
        }),
        container.ledger.getNetWorthUseCase.execute(),
        container.ledger.budgetUseCases.listUtilizationSummaries({ referenceDate }),
        container.ledger.subscriptionUseCases.listSubscriptionsOverview(),
      ]);

      const exceededBudgetNames = budgetList
        .filter((b) => b.tone === 'danger')
        .map((b) => b.budget.name);
      const warningBudgetNames = budgetList
        .filter((b) => b.tone === 'warning')
        .map((b) => b.budget.name);

      const generatedInsights = buildDeterministicInsights({
        snapshot: snap,
        hideBalances,
        formatAmount: (m) =>
          MoneyFormatter.format(m, {
            currencyCode: snap.reportingCurrencyCode,
            grouping: regional.numberGrouping,
            decimalSeparator: regional.decimalSeparator,
            symbolPlacement: regional.currencySymbolPlacement,
            masked: hideBalances,
          }),
        exceededBudgetNames,
        warningBudgetNames,
        activeSubscriptionCount: subOverview.summary.activeCount,
        monthlySubscriptionBurnMinor: subOverview.summary.totalMonthlyNormalizedMinor,
      });

      setSnapshot(snap);
      setNetWorth(nw.balanceSheet);
      setBudgets(budgetList);
      setInsights(generatedInsights);
    } finally {
      setLoading(false);
    }
  }, [hideBalances, periodMode, referenceDate, regional]);

  useEffect(() => {
    void loadReport();
  }, [loadReport, focusTick]);

  const handleExport = async (opts: {
    format: ReportExportFormat;
    allowUnmaskedWhenHidden: boolean;
  }) => {
    if (!snapshot) return;
    setExporting(true);
    setStatusMessage(null);
    try {
      const container = getAppContainer();
      const outputDirUri =
        container.infra.cacheDirectory || container.infra.documentDirectory || 'file:///tmp';
      if (container.infra.cacheDirectory && container.infra.documentDirectory) {
        await cleanupStaleExportFiles(
          container.infra.fs,
          container.infra.documentDirectory
        ).catch(() => undefined);
      }
      const result = await exportFinancialReport(
        {
          fs: container.infra.fs,
          outputDirUri,
        },
        {
          format: opts.format,
          snapshot,
          netWorth,
          budgets,
          insights,
          hideBalances,
          allowUnmaskedWhenHidden: opts.allowUnmaskedWhenHidden,
          exportedAtUtc: nowUtcIso(),
        }
      );
      setExportSheetVisible(false);
      setStatusMessage({
        kind: 'info',
        title: `${result.format} Report Exported`,
        description: result.masked
          ? `Saved masked report "${result.fileName}".`
          : `Saved report "${result.fileName}".`,
      });
    } catch (err) {
      setExportSheetVisible(false);
      setStatusMessage({
        kind: 'error',
        title: 'Export Failed',
        description: err instanceof Error ? err.message : 'Unable to generate report.',
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <View testID="detailed-reports-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Detailed Reports"
        subtitle={snapshot ? `${snapshot.window.label} • ${snapshot.reportingCurrencyCode}` : 'Reports & Export'}
        onBack={() => navigation.goBack()}
        rightSlot={
          <AppButton
            title="Export"
            size="md"
            variant="secondary"
            leftIcon="fileText"
            onPress={() => setExportSheetVisible(true)}
            testID="open-export-sheet-btn"
          />
        }
        includeTopSafeArea
      />

      <PageSurface>
        <FilterChipGroup options={TAB_OPTIONS} value={activeTab} onChange={setActiveTab} />

        <View style={styles.periodBar}>
          <FilterChipGroup options={PERIOD_OPTIONS} value={periodMode} onChange={setPeriodMode} />
          <View style={styles.stepBtns}>
            <IconButton
              icon="chevronLeft"
              accessibilityLabel="Previous Period"
              onPress={() =>
                setReferenceDate((d) =>
                  stepAnalysisReferenceDate(periodMode, d, -1, regional.firstDayOfMonth)
                )
              }
            />
            <Text style={[tokens.typography.labelMd, { color: tokens.colors.textPrimary }]}>
              {snapshot?.window.label ?? referenceDate}
            </Text>
            <IconButton
              icon="chevronRight"
              accessibilityLabel="Next Period"
              onPress={() =>
                setReferenceDate((d) =>
                  stepAnalysisReferenceDate(periodMode, d, 1, regional.firstDayOfMonth)
                )
              }
            />
          </View>
        </View>

        {statusMessage ? (
          <StateBanner
            kind={statusMessage.kind}
            title={statusMessage.title}
            description={statusMessage.description}
          />
        ) : null}

        {snapshot && !snapshot.consolidatedAvailable ? (
          <FxConversionBanner
            mode="UNAVAILABLE"
            title={`Consolidated totals paused (${snapshot.missingFxPairs.join(', ')})`}
            metaText="Missing historical FX rates are never approximated as 1:1. Native-currency subtotals remain available below."
            onPressManualRate={() => navigation.navigate('Settings')}
          />
        ) : null}

        {snapshot && (activeTab === 'OVERVIEW' || activeTab === 'INCOME' || activeTab === 'EXPENSE') ? (
          <View style={styles.kpiGrid}>
            {activeTab !== 'EXPENSE' ? (
              <MetricCard
                label="Income"
                value={
                  snapshot.totalIncomeMinor === null
                    ? 'Unavailable'
                    : formatAmount(snapshot.totalIncomeMinor, snapshot.reportingCurrencyCode)
                }
                tone="income"
              />
            ) : null}
            {activeTab !== 'INCOME' ? (
              <MetricCard
                label="Expense"
                value={
                  snapshot.totalExpenseMinor === null
                    ? 'Unavailable'
                    : formatAmount(snapshot.totalExpenseMinor, snapshot.reportingCurrencyCode)
                }
                tone="expense"
              />
            ) : null}
            {activeTab === 'OVERVIEW' ? (
              <MetricCard
                label="Net Savings"
                value={
                  snapshot.netSavingsMinor === null
                    ? 'Unavailable'
                    : formatAmount(snapshot.netSavingsMinor, snapshot.reportingCurrencyCode, true)
                }
                subtitle={snapshot.savingsRatePct !== null ? `${snapshot.savingsRatePct}% rate` : undefined}
              />
            ) : null}
          </View>
        ) : null}

        {snapshot && activeTab === 'OVERVIEW' && netWorth ? (
          <>
            <SectionHeader title="Financial Summary" subtitle="Current balance sheet snapshot" />
            <ListCard>
              <KeyValueRow
                label="Total Assets"
                value={
                  netWorth.consolidatedAssetsMinor === null
                    ? 'Unavailable (FX missing)'
                    : formatAmount(netWorth.consolidatedAssetsMinor, netWorth.reportingCurrencyCode)
                }
              />
              <KeyValueRow
                label="Total Liabilities"
                value={
                  netWorth.consolidatedLiabilitiesMinor === null
                    ? 'Unavailable (FX missing)'
                    : formatAmount(netWorth.consolidatedLiabilitiesMinor, netWorth.reportingCurrencyCode)
                }
              />
              <KeyValueRow
                label="Net Worth"
                value={
                  netWorth.consolidatedNetWorthMinor === null
                    ? 'Unavailable (FX missing)'
                    : formatAmount(netWorth.consolidatedNetWorthMinor, netWorth.reportingCurrencyCode, true)
                }
              />
              <AppButton
                title="Open Balance Sheet"
                variant="outline"
                size="md"
                onPress={() => navigation.navigate('NetWorth')}
              />
            </ListCard>
          </>
        ) : null}

        {snapshot && (activeTab === 'OVERVIEW' || activeTab === 'EXPENSE' || activeTab === 'INCOME') ? (
          <GroupedBarChartCard
            title="Cashflow Comparison"
            series={snapshot.series}
            formatAmount={(m) => formatAmount(m as MoneyMinorUnits, snapshot.reportingCurrencyCode, true)}
          />
        ) : null}

        {snapshot && (activeTab === 'CATEGORY' || activeTab === 'EXPENSE' || activeTab === 'OVERVIEW') ? (
          <DonutChartCard
            title="Spending by Category"
            slices={snapshot.expenseSlices}
            totalMinor={snapshot.totalExpenseMinor}
            formatAmount={(m) => formatAmount(m as MoneyMinorUnits, snapshot.reportingCurrencyCode)}
          />
        ) : null}

        {snapshot && activeTab === 'INCOME' ? (
          <DonutChartCard
            title="Income by Category"
            slices={snapshot.incomeSlices}
            totalMinor={snapshot.totalIncomeMinor}
            formatAmount={(m) => formatAmount(m as MoneyMinorUnits, snapshot.reportingCurrencyCode)}
          />
        ) : null}

        {budgets.length > 0 && activeTab === 'OVERVIEW' ? (
          <>
            <SectionHeader title="Budget Performance" />
            <ListCard>
              {budgets.map((b) => (
                <View key={b.budget.id} style={styles.budgetRow}>
                  <ProgressBar
                    label={`${b.budget.name} • ${b.utilizationPct ?? 0}%`}
                    progressPercent={b.utilizationPct ?? 0}
                    tone={
                      b.tone === 'danger'
                        ? 'danger'
                        : b.tone === 'warning'
                          ? 'warning'
                          : 'primary'
                    }
                  />
                </View>
              ))}
            </ListCard>
          </>
        ) : null}

        {insights.length > 0 && activeTab === 'OVERVIEW' ? (
          <>
            <SectionHeader title="Deterministic Insights" subtitle="100% offline analytics" />
            <DeterministicInsightsSection insights={insights} />
          </>
        ) : null}

        {loading && !snapshot ? (
          <StateBanner kind="info" title="Building Detailed Report..." />
        ) : null}
      </PageSurface>

      <ExportOptionsSheet
        visible={exportSheetVisible}
        hideBalances={hideBalances}
        exporting={exporting}
        onClose={() => setExportSheetVisible(false)}
        onConfirmExport={handleExport}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  periodBar: {
    gap: 8,
  },
  stepBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  budgetRow: {
    paddingVertical: 6,
  },
});
