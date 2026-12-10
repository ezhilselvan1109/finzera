import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { MainTabKey, RootStackParamList } from '@navigation/types';
import {
  BottomTabBar,
  ConfirmationModal,
  EmptyState,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
  SettingsRow,
  StatusPill,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import { HomeScreen } from '@features/home/screens/HomeScreen';
import { TransactionsListScreen } from '@features/transactions/screens/TransactionsListScreen';
import { CalendarScreen } from '@features/calendar/screens/CalendarScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'WorkspaceShell'>;

function PlaceholderTabView({
  title,
  subtitle,
  emptyTitle,
  emptyDescription,
}: {
  title: string;
  subtitle: string;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const { tokens } = useAppTheme();

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader title={title} subtitle={subtitle} showBrandMark includeTopSafeArea />
      <PageSurface>
        <EmptyState
          icon={
            title === 'Transactions'
              ? 'transactions'
              : title === 'Calendar'
                ? 'calendar'
                : title === 'Analysis'
                  ? 'chart'
                  : 'home'
          }
          title={emptyTitle}
          description={emptyDescription}
        />
      </PageSurface>
    </View>
  );
}

export function WorkspaceShellScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const initialTabParam = route?.params?.initialTab;
  const [activeTab, setActiveTab] = useState<MainTabKey>(initialTabParam ?? 'Home');
  const [isShellFocused, setIsShellFocused] = useState(() =>
    typeof navigation.isFocused === 'function' ? navigation.isFocused() : true
  );
  const isLocked = useSessionStore((s) => s.isLocked);
  const dbStatus = useSessionStore((s) => s.dbStatus);
  const onboardingCompleted = useSessionStore((s) => s.onboardingCompleted);
  const displayName = useSessionStore((s) => s.preferences.regional.displayName);
  const reportingCurrency = useSessionStore((s) => s.preferences.regional.reportingCurrencyCode);
  const isPinConfigured = useSessionStore((s) => s.isPinConfigured);
  const [pendingOverdueScheduleCount, setPendingOverdueScheduleCount] = useState<number | null>(
    null
  );
  const catchUpInFlightRef = useRef(false);

  const runScheduleCatchUp = useCallback(async (confirmLargeCatchUp = false) => {
    if (catchUpInFlightRef.current) return;
    try {
      catchUpInFlightRef.current = true;
      const report = await getAppContainer().ledger.processDueSchedulesUseCase.runCatchUp({
        confirmLargeCatchUp,
      });
      await getAppContainer().ledger.notificationUseCases.syncAllReminders();
      if (report.status === 'NEEDS_CONFIRMATION') {
        setPendingOverdueScheduleCount(report.pendingAutoPostCount);
      } else {
        setPendingOverdueScheduleCount(null);
      }
    } catch {
      // Safe fallback in unit tests before container initialization.
    } finally {
      catchUpInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (dbStatus !== 'READY' || !onboardingCompleted || isLocked) {
      return;
    }
    void runScheduleCatchUp(false);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void runScheduleCatchUp(false);
      }
    });
    return () => sub.remove();
  }, [dbStatus, isLocked, onboardingCompleted, runScheduleCatchUp]);

  useEffect(() => {
    if (initialTabParam) {
      setActiveTab(initialTabParam);
    }
  }, [initialTabParam]);

  useEffect(() => {
    const unsubFocus = navigation.addListener('focus', () => setIsShellFocused(true));
    const unsubBlur = navigation.addListener('blur', () => setIsShellFocused(false));
    return () => {
      unsubFocus();
      unsubBlur();
    };
  }, [navigation]);

  useEffect(() => {
    if (!isShellFocused || isLocked || activeTab === 'Home') {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setActiveTab('Home');
      return true;
    });
    return () => sub.remove();
  }, [isShellFocused, isLocked, activeTab]);

  const handleSelectTab = useCallback((nextTab: MainTabKey) => {
    setActiveTab(nextTab);
  }, []);

  const renderMoreHub = () => (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="More"
        subtitle={`${displayName} · Local Offline Vault (${reportingCurrency})`}
        includeTopSafeArea
      />
      <PageSurface>
        <ListCard>
          <View style={styles.profileRow}>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: tokens.colors.textPrimary,
                  fontSize: tokens.typography.headingMd.fontSize,
                  fontWeight: '700',
                }}
              >
                {displayName}
              </Text>
              <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.captionSm.fontSize }}>
                Local Profile · Offline-First SQLCipher
              </Text>
            </View>
            <StatusPill
              label={isPinConfigured ? 'PIN Protected' : 'Unlocked'}
              tone={isPinConfigured ? 'success' : 'info'}
              iconName="shield"
            />
          </View>
        </ListCard>

        <SectionHeader title="App Preferences & Security" />
        <SettingsRow
          icon="settings"
          title="Settings"
          subtitle="Theme, currency, date/time formats, regional defaults"
          testID="more-settings-row"
          onPress={() => navigation.navigate('Settings')}
        />
        <SettingsRow
          icon="shield"
          title="Security & Privacy"
          subtitle="App PIN, Biometrics, Hide Balances, FLAG_SECURE"
          testID="more-security-row"
          onPress={() => navigation.navigate('SecurityAndPrivacy')}
        />
        <SettingsRow
          icon="database"
          title="Vault Diagnostics"
          subtitle="SQLCipher status & schema version health"
          testID="more-diagnostics-row"
          onPress={() => navigation.navigate('RecoveryDiagnostics')}
        />

        <SectionHeader title="Financial & Planning Modules" subtitle="Categories, Accounts, Tags & Core Ledger active" />
        <SettingsRow
          icon="bank"
          title="Accounts & Cards"
          subtitle="Bank accounts, wallets & credit cards"
          testID="more-accounts-row"
          onPress={() => navigation.navigate('AccountsOverview')}
        />
        <SettingsRow
          icon="category"
          title="Categories"
          subtitle="Expense & income taxonomy (2 levels)"
          testID="more-categories-row"
          onPress={() => navigation.navigate('Categories')}
        />
        <SettingsRow
          icon="tag"
          title="Tags"
          subtitle="Custom multi-tags and merge manager"
          testID="more-tags-row"
          onPress={() => navigation.navigate('TagsManager')}
        />
        <SettingsRow
          icon="budget"
          title="Budgets"
          subtitle="Non-rollover spending limits & alerts"
          testID="more-budgets-row"
          onPress={() => navigation.navigate('Budgets')}
        />
        <SettingsRow
          icon="clock"
          title="Scheduled Transactions"
          subtitle="Recurring bills, income & auto-post"
          testID="more-scheduled-row"
          onPress={() => navigation.navigate('ScheduledTransactions')}
        />
        <SettingsRow
          icon="users"
          title="Debts & Contacts"
          subtitle="Lending, borrowing & repayment ledger"
          testID="more-debts-row"
          onPress={() => navigation.navigate('DebtsAndContacts')}
        />
        <SettingsRow icon="target" title="Savings Goals" badgeText="Phase 07" disabled />
        <SettingsRow
          icon="repeat"
          title="Subscriptions"
          subtitle="Recurring bills & monthly burn"
          testID="more-subscriptions-row"
          onPress={() => navigation.navigate('Subscriptions')}
        />
        <SettingsRow icon="fileText" title="Receipts & Documents" badgeText="Phase 07" disabled />
        <SettingsRow
          icon="bell"
          title="Notifications & Reminders"
          subtitle="Inbox alerts & local reminder timing"
          testID="more-notifications-row"
          onPress={() => navigation.navigate('Notifications')}
        />
        <SettingsRow icon="cloudUpload" title="Data Management & Backups" badgeText="Phase 08" disabled />
        <SettingsRow icon="helpCircle" title="Help & About" badgeText="Phase 08" disabled />
      </PageSurface>
    </View>
  );

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'Home':
        return <HomeScreen navigation={navigation} onSwitchTab={handleSelectTab} />;
      case 'Transactions':
        return <TransactionsListScreen navigation={navigation} />;
      case 'Calendar':
        return <CalendarScreen navigation={navigation} />;
      case 'Analysis':
        return (
          <PlaceholderTabView
            title="Analysis"
            subtitle="Spending & savings insights"
            emptyTitle="Analysis Shell Ready"
            emptyDescription="SVG charts, category breakdowns, and exports activate in PHASE-07."
          />
        );
      case 'More':
        return renderMoreHub();
    }
  };

  return (
    <View testID="workspace-shell" style={styles.flex}>
      <View style={styles.flex}>{renderActiveTab()}</View>
      <BottomTabBar
        testID="workspace-bottom-tab-bar"
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        includeBottomSafeArea
      />
      <ConfirmationModal
        visible={pendingOverdueScheduleCount !== null}
        tone="warning"
        title="Confirm Overdue Scheduled Catch-Up"
        description={`You have ${pendingOverdueScheduleCount ?? 0} overdue auto-post scheduled occurrences (more than 12). Post all overdue entries now?`}
        confirmLabel="Post All Overdue"
        onCancel={() => setPendingOverdueScheduleCount(null)}
        onConfirm={() => {
          void runScheduleCatchUp(true);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
