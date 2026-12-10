import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { todayLocalDate } from '@core/domain/LocalDate';
import { useSessionStore } from '@core/session/SessionStore';
import { AccountCard } from '@features/accounts/components/AccountCard';
import {
  getDisplayTitleForTransaction,
  type UserEditableTxType,
} from '@features/transactions/domain/TransactionPolicy';
import type { MainTabKey, RootStackParamList } from '@navigation/types';
import {
  type AppIconName,
  AppIcon,
  ConfirmationModal,
  EmptyState,
  FloatingActionButton,
  GradientHeader,
  GradientSurface,
  IconButton,
  ListCard,
  MetricCard,
  SectionHeader,
  SegmentedControl,
  StateBanner,
  StatusPill,
  TransactionRow,
  UndoSnackbar,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  type HomeDashboardSnapshot,
  type HomePeriodOption,
} from '../use-cases/HomeDashboardUseCase';

interface HomeScreenProps {
  readonly navigation: NativeStackNavigationProp<RootStackParamList, 'WorkspaceShell'>;
  readonly onSwitchTab: (tab: MainTabKey) => void;
}

const PERIOD_OPTIONS: readonly { value: HomePeriodOption; label: string }[] = [
  { value: 'TODAY', label: 'Today' },
  { value: 'WEEK', label: 'Week' },
  { value: 'MONTH', label: 'Month' },
  { value: 'YEAR', label: 'Year' },
];

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export function HomeScreen({ navigation, onSwitchTab }: HomeScreenProps) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const setHideBalancesSessionOverride = useSessionStore(
    (s) => s.setHideBalancesSessionOverride
  );
  const pendingUndoDelete = useSessionStore((s) => s.pendingUndoDelete);
  const setPendingUndoDelete = useSessionStore((s) => s.setPendingUndoDelete);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [period, setPeriod] = useState<HomePeriodOption>(
    regional.defaultAnalysisPeriod === 'WEEK' || regional.defaultAnalysisPeriod === 'YEAR'
      ? regional.defaultAnalysisPeriod
      : 'MONTH'
  );
  const [snapshot, setSnapshot] = useState<HomeDashboardSnapshot | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [zeroAccountPromptOpen, setZeroAccountPromptOpen] = useState(false);
  const [bellNoticeVisible, setBellNoticeVisible] = useState(false);

  const loadSnapshot = useCallback(async () => {
    try {
      const next = await getAppContainer().ledger.homeUseCase.getSnapshot({
        period,
        reportingCurrencyCode: regional.reportingCurrencyCode,
        weekStartsOn: regional.weekStartsOn,
        firstDayOfMonth: regional.firstDayOfMonth,
      });
      setSnapshot(next);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setHasLoaded(true);
    }
  }, [
    period,
    regional.firstDayOfMonth,
    regional.reportingCurrencyCode,
    regional.weekStartsOn,
  ]);

  useEffect(() => {
    loadSnapshot().catch(() => undefined);
  }, [loadSnapshot, focusTick]);

  const fmtAmount = useCallback(
    (minor: number, currencyCode: string) =>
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
    ]
  );

  const dispatchQuickTransaction = (initialType: UserEditableTxType) => {
    if (!snapshot || snapshot.activeAccounts.length === 0) {
      setZeroAccountPromptOpen(true);
      return;
    }
    navigation.navigate('AddEditTransaction', { initialType });
  };

  const handleUndoDelete = async () => {
    if (!pendingUndoDelete) return;
    const txId = pendingUndoDelete.txId;
    setPendingUndoDelete(null);
    try {
      await getAppContainer().ledger.txUseCases.restoreSoftDeletedTransaction(txId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to restore transaction.');
    }
  };

  const primaryBalance = snapshot?.primaryBalanceBucket ?? {
    currencyCode: regional.reportingCurrencyCode,
    liquidAssetsMinor: 0,
    cardOutstandingMinor: 0,
    netBalanceMinor: 0,
  };
  const primaryCashflow = snapshot?.primaryCashflow ?? {
    currencyCode: regional.reportingCurrencyCode,
    incomeMinor: 0,
    expenseMinor: 0,
    netSavingsMinor: 0,
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title={`${getTimeGreeting()}, ${regional.displayName}`}
        subtitle={`${LocalDateFormatter.formatDate(todayLocalDate(), regional.dateFormat)} · ${regional.reportingCurrencyCode}`}
        showBrandMark
        includeTopSafeArea
        rightSlot={
          <IconButton
            testID="home-bell-button"
            icon="bell"
            badgeDot={(snapshot?.unreadNotificationsCount ?? 0) > 0}
            accessibilityLabel={`Notifications, ${snapshot?.unreadNotificationsCount ?? 0} unread`}
            onPress={() => setBellNoticeVisible((v) => !v)}
          />
        }
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { padding: tokens.spacing.md, paddingBottom: tokens.spacing.xxl + 56 },
        ]}
      >
        {bellNoticeVisible ? (
          <StateBanner
            kind="info"
            title={`Notifications (${snapshot?.unreadNotificationsCount ?? 0} unread)`}
            description="Full reminders & alert inbox arrives in PHASE-06."
            actionLabel="Dismiss"
            onAction={() => setBellNoticeVisible(false)}
          />
        ) : null}

        {errorMessage ? (
          <StateBanner
            kind="error"
            title="Dashboard read error"
            description={errorMessage}
            actionLabel="Retry"
            onAction={() => {
              loadSnapshot().catch(() => undefined);
            }}
          />
        ) : null}

        {/* Hero Net Cash/Card Balance Card (OD-012) */}
        <GradientSurface
          preset="header"
          style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}
        >
          <View style={styles.heroHeaderRow}>
            <View style={styles.heroTitleCol}>
              <Text
                style={{
                  color: tokens.colors.headerSubtext,
                  fontSize: tokens.typography.captionSm.fontSize,
                }}
              >
                Net Cash / Card Balance
              </Text>
              <StatusPill label={regional.reportingCurrencyCode} tone="info" />
            </View>
            <IconButton
              testID="home-eye-toggle"
              icon={isMasked ? 'eyeOff' : 'eye'}
              variant="tinted"
              accessibilityLabel={isMasked ? 'Show balances' : 'Hide balances'}
              onPress={() => setHideBalancesSessionOverride(!isMasked)}
            />
          </View>

          <Text
            testID="home-hero-net-balance"
            style={{
              color: tokens.colors.headerText,
              fontSize: tokens.typography.displayHero.fontSize,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {fmtAmount(primaryBalance.netBalanceMinor, primaryBalance.currencyCode)}
          </Text>

          <View style={styles.heroSubRow}>
            <View style={styles.heroSubCol}>
              <Text style={{ color: tokens.colors.headerSubtext, fontSize: 11 }}>
                LIQUID ASSETS
              </Text>
              <Text style={{ color: tokens.colors.headerText, fontWeight: '700' }}>
                {fmtAmount(primaryBalance.liquidAssetsMinor, primaryBalance.currencyCode)}
              </Text>
            </View>
            <View style={styles.heroSubCol}>
              <Text style={{ color: tokens.colors.headerSubtext, fontSize: 11 }}>
                CARD OUTSTANDING
              </Text>
              <Text style={{ color: tokens.colors.headerText, fontWeight: '700' }}>
                {fmtAmount(primaryBalance.cardOutstandingMinor, primaryBalance.currencyCode)}
              </Text>
            </View>
          </View>

          {snapshot?.balanceFxUnavailable ? (
            <View style={styles.fxBannerBox}>
              <Text style={{ color: tokens.colors.headerText, fontSize: 12, fontWeight: '600' }}>
                Foreign currency breakdown (FX conversion arrives in PHASE-04):
              </Text>
              {snapshot.balanceBuckets
                .filter((b) => b.currencyCode !== regional.reportingCurrencyCode)
                .map((b) => (
                  <Text key={b.currencyCode} style={{ color: tokens.colors.headerSubtext, fontSize: 12 }}>
                    {b.currencyCode}: Net {fmtAmount(b.netBalanceMinor, b.currencyCode)} (Liquid{' '}
                    {fmtAmount(b.liquidAssetsMinor, b.currencyCode)} · Card{' '}
                    {fmtAmount(b.cardOutstandingMinor, b.currencyCode)})
                  </Text>
                ))}
            </View>
          ) : null}
        </GradientSurface>

        {/* Period Selector & Cashflow KPI Triplet (FEAT-02-02) */}
        <SegmentedControl
          testID="home-period-selector"
          options={PERIOD_OPTIONS}
          value={period}
          onChange={setPeriod}
        />

        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <MetricCard
              testID="home-kpi-income"
              label="Income"
              value={fmtAmount(primaryCashflow.incomeMinor, primaryCashflow.currencyCode)}
              tone="income"
            />
          </View>
          <View style={styles.kpiCard}>
            <MetricCard
              testID="home-kpi-expense"
              label="Expense"
              value={fmtAmount(primaryCashflow.expenseMinor, primaryCashflow.currencyCode)}
              tone="expense"
            />
          </View>
          <View style={styles.kpiCard}>
            <MetricCard
              testID="home-kpi-savings"
              label="Net Savings"
              value={fmtAmount(primaryCashflow.netSavingsMinor, primaryCashflow.currencyCode)}
              tone="transfer"
            />
          </View>
        </View>

        {snapshot?.cashflowFxUnavailable ? (
          <StateBanner
            kind="warning"
            title="Foreign period cashflow separate"
            description={snapshot.cashflowByCurrency
              .filter((c) => c.currencyCode !== regional.reportingCurrencyCode)
              .map(
                (c) =>
                  `${c.currencyCode}: +${fmtAmount(c.incomeMinor, c.currencyCode)} / -${fmtAmount(c.expenseMinor, c.currencyCode)}`
              )
              .join(' · ')}
          />
        ) : null}

        {/* Quick Actions Strip (FEAT-02-03) */}
        <View style={styles.quickRow}>
          <Pressable
            testID="home-quick-expense"
            accessibilityRole="button"
            accessibilityLabel="Add Expense"
            onPress={() => dispatchQuickTransaction('EXPENSE')}
            style={[
              styles.quickTile,
              {
                borderRadius: tokens.radius.lg,
                borderColor: tokens.colors.border,
                backgroundColor: tokens.colors.expenseBg,
              },
            ]}
          >
            <AppIcon name="tag" size={18} color={tokens.colors.expense} />
            <Text style={{ color: tokens.colors.expense, fontWeight: '700', fontSize: 12 }}>
              Add Expense
            </Text>
          </Pressable>

          <Pressable
            testID="home-quick-income"
            accessibilityRole="button"
            accessibilityLabel="Add Income"
            onPress={() => dispatchQuickTransaction('INCOME')}
            style={[
              styles.quickTile,
              {
                borderRadius: tokens.radius.lg,
                borderColor: tokens.colors.border,
                backgroundColor: tokens.colors.incomeBg,
              },
            ]}
          >
            <AppIcon name="wallet" size={18} color={tokens.colors.income} />
            <Text style={{ color: tokens.colors.income, fontWeight: '700', fontSize: 12 }}>
              Add Income
            </Text>
          </Pressable>

          <Pressable
            testID="home-quick-transfer"
            accessibilityRole="button"
            accessibilityLabel="Transfer"
            onPress={() => dispatchQuickTransaction('TRANSFER')}
            style={[
              styles.quickTile,
              {
                borderRadius: tokens.radius.lg,
                borderColor: tokens.colors.border,
                backgroundColor: tokens.colors.transferBg,
              },
            ]}
          >
            <AppIcon name="transactions" size={18} color={tokens.colors.transfer} />
            <Text style={{ color: tokens.colors.transfer, fontWeight: '700', fontSize: 12 }}>
              Transfer
            </Text>
          </Pressable>
        </View>

        {/* Accounts & Cards Strip (FEAT-02-04) */}
        <SectionHeader
          title="Accounts & Cards"
          subtitle={`${snapshot?.activeAccounts.length ?? 0} active`}
          actionLabel="View All"
          onAction={() => navigation.navigate('AccountsOverview')}
        />
        {hasLoaded && (snapshot?.activeAccounts.length ?? 0) === 0 ? (
          <EmptyState
            icon="bank"
            title="Add your first account"
            description="Create a bank account, cash wallet, or credit card to track live balances."
            actionLabel="Add Account"
            onAction={() => navigation.navigate('AddEditAccount')}
          />
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.accountsStrip}
          >
            {(snapshot?.activeAccounts ?? []).map((acc) => (
              <View key={acc.id} style={styles.accountStripCard}>
                <AccountCard
                  testID={`home-account-card-${acc.id}`}
                  account={acc}
                  masked={isMasked}
                  onPress={() => navigation.navigate('AccountDetails', { accountId: acc.id })}
                />
              </View>
            ))}
          </ScrollView>
        )}

        {/* Budgets & Debts Compact Snapshots (FEAT-02-04) */}
        <View style={styles.snapshotRow}>
          <View style={styles.snapshotHalf}>
            <ListCard>
              <Text style={{ color: tokens.colors.textSecondary, fontWeight: '700', fontSize: 13 }}>
                Budgets
              </Text>
              <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 15, marginTop: 4 }}>
                {snapshot?.activeBudgetsCount
                  ? `${snapshot.activeBudgetsCount} Active`
                  : 'Phase 06'}
              </Text>
              <Text style={{ color: tokens.colors.textMuted, fontSize: 12, marginTop: 2 }}>
                Budget limits & alerts activate in PHASE-06
              </Text>
            </ListCard>
          </View>
          <View style={styles.snapshotHalf}>
            <ListCard>
              <Text style={{ color: tokens.colors.textSecondary, fontWeight: '700', fontSize: 13 }}>
                Debts Snapshot
              </Text>
              <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 15, marginTop: 4 }}>
                {snapshot?.activeDebtCount
                  ? `${snapshot.activeDebtCount} Open`
                  : fmtAmount(0, regional.reportingCurrencyCode)}
              </Text>
              <Text style={{ color: tokens.colors.textMuted, fontSize: 12, marginTop: 2 }}>
                Lending & borrowing arrive in PHASE-06
              </Text>
            </ListCard>
          </View>
        </View>

        {/* Recent 5 Transactions (FEAT-02-04) */}
        <SectionHeader
          title="Recent Transactions"
          actionLabel="View All"
          onAction={() => onSwitchTab('Transactions')}
        />
        {hasLoaded && (snapshot?.recentTransactions.length ?? 0) === 0 ? (
          <EmptyState
            icon="transactions"
            title="Log your first transaction"
            description="Your 5 latest Expense, Income, and Transfer records appear here."
            actionLabel="Add Expense"
            onAction={() => dispatchQuickTransaction('EXPENSE')}
          />
        ) : (snapshot?.recentTransactions.length ?? 0) > 0 ? (
          <ListCard padded={false}>
            {(snapshot?.recentTransactions ?? []).map((row, index, list) => {
              const title = getDisplayTitleForTransaction(row);
              const dateStr = LocalDateFormatter.formatDate(row.txDate, regional.dateFormat);
              const txKind: 'INCOME' | 'EXPENSE' | 'TRANSFER' =
                row.txType === 'INCOME' || row.txType === 'REFUND'
                  ? 'INCOME'
                  : row.txType === 'TRANSFER'
                    ? 'TRANSFER'
                    : 'EXPENSE';
              const formatted = isMasked
                ? '••••••'
                : `${txKind === 'INCOME' ? '+' : txKind === 'EXPENSE' ? '-' : ''}${fmtAmount(row.amountMinor, row.currencyCode)}`;

              return (
                <View
                  key={row.id}
                  style={[
                    styles.recentRowPad,
                    index < list.length - 1
                      ? { borderBottomWidth: 1, borderBottomColor: tokens.colors.border }
                      : null,
                  ]}
                >
                  <TransactionRow
                    testID={`home-recent-tx-${row.id}`}
                    title={title}
                    subtitle={`${row.accountName} · ${dateStr}`}
                    formattedAmount={formatted}
                    txKind={txKind}
                    icon={(row.categoryIconName as AppIconName | undefined) ?? undefined}
                    onPress={() =>
                      navigation.navigate('TransactionDetails', { transactionId: row.id })
                    }
                  />
                </View>
              );
            })}
          </ListCard>
        ) : null}
      </ScrollView>

      {pendingUndoDelete ? (
        <UndoSnackbar
          testID="home-undo-snackbar"
          visible
          message={pendingUndoDelete.message}
          onUndo={() => {
            handleUndoDelete().catch(() => undefined);
          }}
          onDismiss={() => setPendingUndoDelete(null)}
        />
      ) : null}

      <FloatingActionButton
        testID="home-add-fab"
        icon="plus"
        accessibilityLabel="Add Transaction"
        bottomOffsetDp={pendingUndoDelete ? 84 : 16}
        onPress={() => dispatchQuickTransaction('EXPENSE')}
      />

      <ConfirmationModal
        visible={zeroAccountPromptOpen}
        tone="info"
        title="Add an account first"
        description="You need at least one active bank account, cash wallet, or credit card before recording a transaction."
        confirmLabel="Add Account"
        cancelLabel="Cancel"
        onConfirm={() => {
          setZeroAccountPromptOpen(false);
          navigation.navigate('AddEditAccount');
        }}
        onCancel={() => setZeroAccountPromptOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bellWrap: { position: 'relative' },
  unreadDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  content: { gap: 14 },
  heroCard: { padding: 18, gap: 10 },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitleCol: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroSubRow: { flexDirection: 'row', gap: 14, marginTop: 2 },
  heroSubCol: { flex: 1, gap: 2 },
  fxBannerBox: { gap: 4, marginTop: 4, opacity: 0.95 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: { flex: 1 },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickTile: {
    flex: 1,
    minHeight: 54,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  accountsStrip: { gap: 12, paddingRight: 8 },
  accountStripCard: { width: 268 },
  snapshotRow: { flexDirection: 'row', gap: 10 },
  snapshotHalf: { flex: 1 },
  recentRowPad: { paddingHorizontal: 14, paddingVertical: 10 },
});
