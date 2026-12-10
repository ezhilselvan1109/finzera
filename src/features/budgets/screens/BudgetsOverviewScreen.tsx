import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  EmptyState,
  FilterChipGroup,
  FloatingActionButton,
  FxConversionBanner,
  GradientHeader,
  IconButton,
  ListCard,
  MetricCard,
  PageSurface,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { BudgetProgressCard } from '../components/BudgetProgressCard';
import {
  stepBudgetReferenceDate,
  type BudgetPeriodType,
  type BudgetUtilizationSummary,
} from '../domain/BudgetPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'Budgets'>;
type ArchiveFilter = 'ACTIVE' | 'ARCHIVED';
type PeriodFilter = 'ALL' | BudgetPeriodType;

const ARCHIVE_TABS: readonly { value: ArchiveFilter; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ARCHIVED', label: 'Archived' },
];

const PERIOD_CHIPS: readonly { value: PeriodFilter; label: string }[] = [
  { value: 'ALL', label: 'All Periods' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'YEARLY', label: 'Yearly' },
  { value: 'CUSTOM', label: 'Custom' },
];

export function BudgetsOverviewScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [referenceDate, setReferenceDate] = useState<LocalDate>(() => todayLocalDate());
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>('ACTIVE');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('ALL');
  const [summaries, setSummaries] = useState<BudgetUtilizationSummary[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const all = await getAppContainer().ledger.budgetUseCases.listUtilizationSummaries({
        referenceDate,
        includeArchived: true,
      });
      setSummaries(all);
      setHasLoaded(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load budgets.'
      );
      setHasLoaded(true);
    }
  }, [referenceDate]);

  useEffect(() => {
    void loadData();
  }, [loadData, focusTick]);

  const formatAmount = useCallback(
    (minor: number, currencyCode: string) =>
      MoneyFormatter.format(toMoneyMinorUnits(minor), {
        currencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
        masked: isMasked,
      }),
    [isMasked, regional]
  );

  const visibleSummaries = useMemo(() => {
    return summaries.filter((item) => {
      if (archiveFilter === 'ACTIVE' && !item.budget.isActive) return false;
      if (archiveFilter === 'ARCHIVED' && item.budget.isActive) return false;
      if (periodFilter !== 'ALL' && item.budget.periodType !== periodFilter) return false;
      return true;
    });
  }, [archiveFilter, periodFilter, summaries]);

  const totals = useMemo(() => {
    let limitSum = 0;
    let spentSum = 0;
    let fxUnavailable = false;
    let overCount = 0;

    for (const s of visibleSummaries) {
      if (!s.budget.isActive) continue;
      limitSum += s.limitMinor;
      if (s.fxUnavailable || s.spentMinor === null) {
        fxUnavailable = true;
      } else {
        spentSum += s.spentMinor;
        if (s.overBudgetMinor > 0) {
          overCount += 1;
        }
      }
    }
    return { limitSum, spentSum, fxUnavailable, overCount };
  }, [visibleSummaries]);

  const stepPeriodType: BudgetPeriodType =
    periodFilter === 'WEEKLY' || periodFilter === 'YEARLY' ? periodFilter : 'MONTHLY';

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="budgets-overview-header"
        title="Budgets"
        subtitle="Non-rollover spending limits"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
        rightSlot={
          <IconButton
            testID="budgets-add-header-btn"
            icon="plus"
            accessibilityLabel="Add budget"
            onPress={() => navigation.navigate('AddEditBudget', {})}
          />
        }
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        <ListCard>
          <View style={styles.periodStepperRow}>
            <IconButton
              testID="budgets-period-prev"
              icon="chevronLeft"
              accessibilityLabel="Previous budget period"
              onPress={() =>
                setReferenceDate((prev) =>
                  stepBudgetReferenceDate(stepPeriodType, prev, -1, regional.firstDayOfMonth)
                )
              }
            />
            <View style={styles.periodCenter}>
              <Text style={{ color: tokens.colors.textMuted, fontSize: 11, fontWeight: '600' }}>
                EVALUATION DATE
              </Text>
              <Text
                testID="budgets-reference-date-label"
                style={{ color: tokens.colors.textPrimary, fontSize: 15, fontWeight: '700' }}
              >
                {LocalDateFormatter.formatDate(referenceDate, regional.dateFormat)}
              </Text>
            </View>
            <IconButton
              testID="budgets-period-next"
              icon="chevronRight"
              accessibilityLabel="Next budget period"
              onPress={() =>
                setReferenceDate((prev) =>
                  stepBudgetReferenceDate(stepPeriodType, prev, 1, regional.firstDayOfMonth)
                )
              }
            />
          </View>
        </ListCard>

        <SegmentedControl
          testID="budgets-archive-tabs"
          options={ARCHIVE_TABS}
          value={archiveFilter}
          onChange={setArchiveFilter}
        />

        <FilterChipGroup
          testID="budgets-period-chips"
          options={PERIOD_CHIPS}
          value={periodFilter}
          onChange={setPeriodFilter}
        />

        {archiveFilter === 'ACTIVE' && visibleSummaries.length > 0 ? (
          <View style={styles.metricsRow}>
            <View style={styles.metricCol}>
              <MetricCard
                label="Allocated Limit"
                value={
                  isMasked
                    ? '••••••'
                    : formatAmount(totals.limitSum, regional.reportingCurrencyCode)
                }
                subtitle={`${visibleSummaries.length} active`}
                icon="budget"
              />
            </View>
            <View style={styles.metricCol}>
              <MetricCard
                label="Tracked Spend"
                tone={totals.overCount > 0 ? 'expense' : 'neutral'}
                value={
                  totals.fxUnavailable
                    ? 'FX Pending'
                    : isMasked
                      ? '••••••'
                      : formatAmount(totals.spentSum, regional.reportingCurrencyCode)
                }
                subtitle={
                  totals.overCount > 0
                    ? `${totals.overCount} over budget`
                    : 'Current period'
                }
                icon="warning"
              />
            </View>
          </View>
        ) : null}

        {totals.fxUnavailable ? (
          <FxConversionBanner
            testID="budgets-fx-unavailable-banner"
            mode="UNAVAILABLE"
            title={`Missing FX rate for ${regional.reportingCurrencyCode}`}
            metaText="Affected budgets show per-currency subtotals below until an exact-date rate is recorded in FX Settings."
          />
        ) : null}

        {errorMessage ? (
          <StateBanner kind="error" title="Could not load budgets" description={errorMessage} />
        ) : null}

        {hasLoaded && visibleSummaries.length === 0 ? (
          <EmptyState
            testID="budgets-empty-state"
            icon="budget"
            title={
              archiveFilter === 'ARCHIVED'
                ? 'No archived budgets'
                : 'No active budgets yet'
            }
            description={
              archiveFilter === 'ARCHIVED'
                ? 'Archived budgets appear here cleanly for historical reference.'
                : 'Create an overall or multi-category budget to monitor expenses and get 50/75/90/100% alerts.'
            }
            actionLabel={archiveFilter === 'ACTIVE' ? 'Create Budget' : undefined}
            onAction={
              archiveFilter === 'ACTIVE'
                ? () => navigation.navigate('AddEditBudget', {})
                : undefined
            }
          />
        ) : null}

        <View style={styles.listGap}>
          {visibleSummaries.map((summary) => (
            <BudgetProgressCard
              key={summary.budget.id}
              testID={`budget-card-${summary.budget.id}`}
              summary={summary}
              formatAmount={formatAmount}
              isMasked={isMasked}
              onPress={() =>
                navigation.navigate('BudgetDetails', {
                  budgetId: summary.budget.id,
                  referenceDate,
                })
              }
            />
          ))}
        </View>
      </PageSurface>

      <FloatingActionButton
        testID="budgets-fab-add"
        accessibilityLabel="Create budget"
        onPress={() => navigation.navigate('AddEditBudget', {})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 96,
  },
  periodStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  periodCenter: {
    alignItems: 'center',
    gap: 2,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricCol: {
    flex: 1,
  },
  listGap: {
    gap: 12,
  },
});
