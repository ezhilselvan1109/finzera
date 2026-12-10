import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { CategoryRecord, CategoryTreeNode } from '@features/categories/domain/CategoryPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  EmptyState,
  FloatingActionButton,
  FxConversionBanner,
  GradientHeader,
  IconButton,
  ListCard,
  MetricCard,
  PageSurface,
  SegmentedControl,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AddEditSubscriptionSheet } from '../components/AddEditSubscriptionSheet';
import { SubscriptionDetailSheet } from '../components/SubscriptionDetailSheet';
import {
  normalizeSubscriptionMonthlyMinor,
  type SubscriptionRecord,
  type SubscriptionSpendSummary,
  type SubscriptionStatus,
} from '../domain/SubscriptionPolicy';
import type { SubscriptionDetailsSnapshot } from '../use-cases/SubscriptionUseCases';

type Props = NativeStackScreenProps<RootStackParamList, 'Subscriptions'>;

const STATUS_TABS: readonly { value: SubscriptionStatus; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function SubscriptionsScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [statusTab, setStatusTab] = useState<SubscriptionStatus>('ACTIVE');
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [summary, setSummary] = useState<SubscriptionSpendSummary | null>(null);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [expenseTree, setExpenseTree] = useState<CategoryTreeNode[]>([]);
  const [categoriesMap, setCategoriesMap] = useState<ReadonlyMap<string, CategoryRecord>>(
    () => new Map()
  );
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubscriptionRecord | null>(null);
  const [selectedDetails, setSelectedDetails] =
    useState<SubscriptionDetailsSnapshot | null>(null);

  const loadData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const ledger = getAppContainer().ledger;
      const [overview, accList, tree, allCats] = await Promise.all([
        ledger.subscriptionUseCases.listSubscriptionsOverview(),
        ledger.accountUseCases.listAccounts({ includeArchived: true }),
        ledger.categoryUseCases.listCategoryTree('EXPENSE', false),
        ledger.categoryUseCases.listCategories({ includeArchived: true }),
      ]);
      setSubscriptions([...overview.subscriptions]);
      setSummary(overview.summary);
      setAccounts(accList);
      setExpenseTree(tree);
      setCategoriesMap(new Map(allCats.map((c) => [c.id, c])));
      setHasLoaded(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load subscriptions.'
      );
      setHasLoaded(true);
    }
  }, []);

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

  const visibleSubs = useMemo(
    () => subscriptions.filter((s) => s.status === statusTab),
    [statusTab, subscriptions]
  );

  const openDetails = async (subId: string) => {
    try {
      const snap = await getAppContainer().ledger.subscriptionUseCases.getSubscriptionDetails(subId);
      setSelectedDetails(snap);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load subscription details.'
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="subscriptions-header"
        title="Subscriptions"
        subtitle="Recurring memberships & normalized cost"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
        rightSlot={
          <IconButton
            testID="subscriptions-add-header-btn"
            icon="plus"
            accessibilityLabel="Add subscription"
            onPress={() => {
              setEditingSub(null);
              setAddSheetOpen(true);
            }}
          />
        }
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        {summary && summary.activeCount > 0 ? (
          <View style={styles.kpiRow}>
            <View style={styles.kpiCol}>
              <MetricCard
                label="Monthly Burn"
                tone="expense"
                value={
                  isMasked
                    ? '••••••'
                    : summary.fxUnavailable || summary.totalMonthlyNormalizedMinor === null
                      ? 'FX Pending'
                      : formatAmount(
                          summary.totalMonthlyNormalizedMinor,
                          summary.reportingCurrencyCode
                        )
                }
                subtitle={`${summary.activeCount} active`}
              />
            </View>
            <View style={styles.kpiCol}>
              <MetricCard
                label="Yearly Projected"
                value={
                  isMasked
                    ? '••••••'
                    : summary.fxUnavailable || summary.totalYearlyProjectedMinor === null
                      ? 'FX Pending'
                      : formatAmount(
                          summary.totalYearlyProjectedMinor,
                          summary.reportingCurrencyCode
                        )
                }
                subtitle="12x normalized"
              />
            </View>
          </View>
        ) : null}

        {summary?.fxUnavailable ? (
          <FxConversionBanner
            mode="UNAVAILABLE"
            title={`Missing FX rate (${summary.missingFxPairs.join(', ')})`}
            metaText={summary.nativeMonthlyByCurrency
              .map((n) => `${n.currencyCode}: ${formatAmount(n.monthlyMinor, n.currencyCode)}/mo`)
              .join(' · ')}
          />
        ) : null}

        <SegmentedControl
          testID="subscriptions-status-tabs"
          options={STATUS_TABS}
          value={statusTab}
          onChange={setStatusTab}
        />

        {errorMessage ? (
          <StateBanner kind="error" title="Subscriptions error" description={errorMessage} />
        ) : null}

        {hasLoaded && visibleSubs.length === 0 ? (
          <EmptyState
            testID="subscriptions-empty-state"
            icon="repeat"
            title={`No ${statusTab.toLowerCase()} subscriptions`}
            description="Track streaming, cloud, or utility memberships with normalized monthly & yearly totals."
            actionLabel={statusTab === 'ACTIVE' ? 'Add Subscription' : undefined}
            onAction={
              statusTab === 'ACTIVE'
                ? () => {
                    setEditingSub(null);
                    setAddSheetOpen(true);
                  }
                : undefined
            }
          />
        ) : null}

        <View style={styles.listGap}>
          {visibleSubs.map((sub) => {
            const monthlyEq = normalizeSubscriptionMonthlyMinor(sub.amountMinor, sub.billingCycle);
            return (
              <Pressable
                key={sub.id}
                accessibilityRole="button"
                onPress={() => {
                  void openDetails(sub.id);
                }}
              >
                <ListCard testID={`subscription-card-${sub.id}`}>
                  <View style={styles.cardTop}>
                    <View style={styles.col}>
                      <Text style={{ color: tokens.colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
                        {sub.serviceName}
                      </Text>
                      <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                        {sub.categoryName} · {sub.accountName}
                      </Text>
                    </View>
                    <View style={styles.rightAmt}>
                      <Text
                        style={{
                          color: tokens.colors.textPrimary,
                          fontSize: 15,
                          fontWeight: '700',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {formatAmount(sub.amountMinor, sub.currencyCode)}
                      </Text>
                      <Text style={{ color: tokens.colors.textMuted, fontSize: 11 }}>
                        {sub.billingCycle !== 'MONTHLY'
                          ? `≈ ${formatAmount(monthlyEq, sub.currencyCode)}/mo`
                          : 'per month'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.pillsRow}>
                    <StatusPill label={sub.billingCycle} tone="info" />
                    <StatusPill
                      label={`Next: ${LocalDateFormatter.formatDate(sub.nextBillingDate, regional.dateFormat)}`}
                      tone={sub.status === 'ACTIVE' ? 'success' : 'neutral'}
                    />
                  </View>
                </ListCard>
              </Pressable>
            );
          })}
        </View>
      </PageSurface>

      <FloatingActionButton
        testID="subscriptions-fab-add"
        accessibilityLabel="Add subscription"
        onPress={() => {
          setEditingSub(null);
          setAddSheetOpen(true);
        }}
      />

      <AddEditSubscriptionSheet
        visible={addSheetOpen}
        existingSubscription={editingSub}
        accounts={accounts}
        expenseTree={expenseTree}
        allCategoriesMap={categoriesMap}
        onSaved={() => {
          void loadData();
        }}
        onClose={() => {
          setAddSheetOpen(false);
          setEditingSub(null);
        }}
      />

      <SubscriptionDetailSheet
        visible={selectedDetails !== null}
        details={selectedDetails}
        formatAmount={formatAmount}
        onEdit={() => {
          if (!selectedDetails) return;
          setEditingSub(selectedDetails.subscription);
          setSelectedDetails(null);
          setAddSheetOpen(true);
        }}
        onPauseOrResume={async () => {
          if (!selectedDetails) return;
          const { subscriptionUseCases } = getAppContainer().ledger;
          if (selectedDetails.subscription.status === 'ACTIVE') {
            await subscriptionUseCases.pauseSubscription(selectedDetails.subscription.id);
          } else {
            await subscriptionUseCases.resumeSubscription(selectedDetails.subscription.id);
          }
          setSelectedDetails(null);
          await loadData();
        }}
        onCancelSubscription={async () => {
          if (!selectedDetails) return;
          await getAppContainer().ledger.subscriptionUseCases.cancelSubscription(
            selectedDetails.subscription.id,
            'DELETE_SCHEDULE'
          );
          setSelectedDetails(null);
          await loadData();
        }}
        onDelete={async () => {
          if (!selectedDetails) return;
          await getAppContainer().ledger.subscriptionUseCases.deleteSubscription(
            selectedDetails.subscription.id,
            true
          );
          setSelectedDetails(null);
          await loadData();
        }}
        onClose={() => setSelectedDetails(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 96 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCol: { flex: 1 },
  listGap: { gap: 10 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  col: { flex: 1, gap: 2 },
  rightAmt: { alignItems: 'flex-end', gap: 2 },
  pillsRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
});
