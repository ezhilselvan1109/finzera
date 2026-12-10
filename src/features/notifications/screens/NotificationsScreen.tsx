import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { NotificationPermissionState } from '@infra/notifications/LocalNotificationScheduler';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  type AppIconName,
  AppSwitch,
  EmptyState,
  FilterChipGroup,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
  StatusPill,
  TimePickerField,
  UndoSnackbar,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationCategory,
  type NotificationPreferences,
  type NotificationRecord,
} from '../domain/NotificationPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'Notifications'>;
type MainTab = 'INBOX' | 'PREFERENCES';
type CategoryFilter = 'ALL' | NotificationCategory;

const MAIN_TABS: readonly { value: MainTab; label: string }[] = [
  { value: 'INBOX', label: 'Inbox' },
  { value: 'PREFERENCES', label: 'Preferences' },
];

const CATEGORY_CHIPS: readonly { value: CategoryFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'BUDGET', label: 'Budgets' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'CREDIT_CARD', label: 'Cards' },
  { value: 'DEBT', label: 'Debts' },
  { value: 'SUBSCRIPTION', label: 'Subscriptions' },
];

function iconForCategory(cat: NotificationCategory): AppIconName {
  switch (cat) {
    case 'BUDGET':
      return 'budget';
    case 'SCHEDULED':
      return 'clock';
    case 'CREDIT_CARD':
      return 'card';
    case 'DEBT':
      return 'users';
    case 'SUBSCRIPTION':
      return 'repeat';
    case 'DAILY_REMINDER':
    default:
      return 'bell';
  }
}

export function NotificationsScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [tab, setTab] = useState<MainTab>('INBOX');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [prefs, setPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [permissionState, setPermissionState] =
    useState<NotificationPermissionState>('undetermined');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [clearedBackup, setClearedBackup] = useState<NotificationRecord[] | null>(null);

  const loadData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const { notificationUseCases } = getAppContainer().ledger;
      const [list, loadedPrefs, perm] = await Promise.all([
        notificationUseCases.listNotifications(categoryFilter),
        notificationUseCases.loadPreferences(),
        notificationUseCases.getPermissionStatus(),
      ]);
      setItems(list);
      setPrefs(loadedPrefs);
      setPermissionState(perm);
      setHasLoaded(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load notifications.'
      );
      setHasLoaded(true);
    }
  }, [categoryFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData, focusTick]);

  const handleOpenItem = async (item: NotificationRecord) => {
    const { notificationUseCases } = getAppContainer().ledger;
    if (!item.isRead) {
      await notificationUseCases.markRead(item.id);
    }
    const target = notificationUseCases.parseSafeTarget(item);
    if (!target.route) {
      await loadData();
      return;
    }

    if (target.route === 'BudgetDetails' && typeof target.params.budgetId === 'string') {
      navigation.navigate('BudgetDetails', { budgetId: target.params.budgetId });
    } else if (target.route === 'ScheduledTransactions') {
      navigation.navigate('ScheduledTransactions', {
        scheduleId:
          typeof target.params.scheduleId === 'string'
            ? target.params.scheduleId
            : undefined,
      });
    } else if (target.route === 'AccountDetails' && typeof target.params.accountId === 'string') {
      navigation.navigate('AccountDetails', { accountId: target.params.accountId });
    } else if (target.route === 'DebtDetails' && typeof target.params.debtId === 'string') {
      navigation.navigate('DebtDetails', { debtId: target.params.debtId });
    } else if (target.route === 'Subscriptions') {
      navigation.navigate('Subscriptions');
    } else if (target.route === 'AddEditTransaction') {
      navigation.navigate('AddEditTransaction', {});
    } else {
      await loadData();
    }
  };

  const handleClearRead = async () => {
    const removed = await getAppContainer().ledger.notificationUseCases.clearReadNotifications();
    if (removed.length > 0) {
      setClearedBackup(removed);
      await loadData();
    }
  };

  const handleUndoClear = async () => {
    if (!clearedBackup) return;
    const toRestore = clearedBackup;
    setClearedBackup(null);
    await getAppContainer().ledger.notificationUseCases.restoreNotifications(toRestore);
    await loadData();
  };

  const updatePref = async (patch: Partial<NotificationPreferences>) => {
    try {
      setErrorMessage(null);
      const updated = await getAppContainer().ledger.notificationUseCases.savePreferences(patch);
      setPrefs(updated);
      setStatusMessage('Preferences updated and local reminders resynchronized.');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to save preferences.'
      );
    }
  };

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="notifications-header"
        title="Notifications & Reminders"
        subtitle={`${unreadCount} unread · Local-only alerts`}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        <SegmentedControl
          testID="notifications-tabs"
          options={MAIN_TABS}
          value={tab}
          onChange={setTab}
        />

        {permissionState !== 'granted' ? (
          <StateBanner
            kind="warning"
            title="OS notifications are disabled"
            description="Your local in-app Inbox remains 100% active. Enable Android notifications to receive local reminders when the app is closed."
            actionLabel="Enable Alerts"
            onAction={() => {
              void getAppContainer()
                .ledger.notificationUseCases.requestPermissionAndSync()
                .then((res) => {
                  setPermissionState(res.permissionStatus);
                  setStatusMessage(
                    res.permissionStatus === 'granted'
                      ? `OS alerts enabled (${res.osScheduledCount} scheduled).`
                      : 'Permission declined; alerts remain available inside the Inbox.'
                  );
                });
            }}
          />
        ) : null}

        {statusMessage ? <StateBanner kind="success" title={statusMessage} /> : null}
        {errorMessage ? (
          <StateBanner kind="error" title="Notification error" description={errorMessage} />
        ) : null}

        {tab === 'INBOX' ? (
          <>
            <FilterChipGroup
              testID="notifications-category-chips"
              options={CATEGORY_CHIPS}
              value={categoryFilter}
              onChange={setCategoryFilter}
            />

            {items.length > 0 ? (
              <View style={styles.inboxBar}>
                <View style={styles.barCol}>
                  <AppButton
                    testID="notifications-mark-all-read"
                    title="Mark All Read"
                    variant="outline"
                    onPress={() => {
                      void getAppContainer()
                        .ledger.notificationUseCases.markAllRead()
                        .then(() => loadData());
                    }}
                  />
                </View>
                <View style={styles.barCol}>
                  <AppButton
                    testID="notifications-clear-read"
                    title="Clear Read"
                    variant="secondary"
                    onPress={() => {
                      void handleClearRead();
                    }}
                  />
                </View>
              </View>
            ) : null}

            {hasLoaded && items.length === 0 ? (
              <EmptyState
                testID="notifications-empty-state"
                icon="bell"
                title="All caught up"
                description="Budget alerts, scheduled bills, credit card due dates, and debt reminders appear here locally."
              />
            ) : null}

            <View style={styles.listGap}>
              {items.map((item) => (
                <Pressable
                  key={item.id}
                  testID={`notif-item-${item.id}`}
                  accessibilityRole="button"
                  onPress={() => {
                    void handleOpenItem(item);
                  }}
                >
                  <ListCard
                    style={
                      !item.isRead
                        ? { borderColor: tokens.colors.primary, backgroundColor: tokens.colors.surfaceAlt }
                        : undefined
                    }
                  >
                    <View style={styles.itemRow}>
                      <View
                        style={[
                          styles.iconBox,
                          {
                            backgroundColor: tokens.colors.primarySoft,
                            borderRadius: tokens.radius.md,
                          },
                        ]}
                      >
                        <AppIcon
                          name={iconForCategory(item.category)}
                          size={18}
                          color={tokens.colors.primary}
                        />
                      </View>
                      <View style={styles.itemContent}>
                        <View style={styles.titleRow}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: tokens.colors.textPrimary,
                              fontSize: 15,
                              fontWeight: item.isRead ? '600' : '700',
                              flex: 1,
                            }}
                          >
                            {item.title}
                          </Text>
                          {!item.isRead ? <StatusPill label="Unread" tone="info" /> : null}
                        </View>
                        <Text style={{ color: tokens.colors.textSecondary, fontSize: 13 }}>
                          {isMasked
                            ? 'Details hidden while Hide Balances is active.'
                            : item.body}
                        </Text>
                        <Text style={{ color: tokens.colors.textMuted, fontSize: 11, marginTop: 4 }}>
                          {item.triggeredAtUtc.slice(0, 10)} · {item.category}
                        </Text>
                      </View>
                    </View>
                  </ListCard>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <>
            <ListCard>
              <SectionHeader
                title="Reminder Categories"
                subtitle="Local device notifications (zero push tokens or remote servers)"
              />
              <AppSwitch
                label="Budget Threshold Alerts (50/75/90/100%)"
                value={prefs.budgetAlertsEnabled}
                onValueChange={(v) => {
                  void updatePref({ budgetAlertsEnabled: v });
                }}
              />
              <AppSwitch
                label="Scheduled Transactions & Bills"
                value={prefs.scheduledRemindersEnabled}
                onValueChange={(v) => {
                  void updatePref({ scheduledRemindersEnabled: v });
                }}
              />
              <AppSwitch
                label="Credit Card Due Date Alerts"
                value={prefs.creditCardRemindersEnabled}
                onValueChange={(v) => {
                  void updatePref({ creditCardRemindersEnabled: v });
                }}
              />
              <AppSwitch
                label="Debt Due Reminders"
                value={prefs.debtRemindersEnabled}
                onValueChange={(v) => {
                  void updatePref({ debtRemindersEnabled: v });
                }}
              />
              <AppSwitch
                label="Subscription Renewal Alerts"
                value={prefs.subscriptionRemindersEnabled}
                onValueChange={(v) => {
                  void updatePref({ subscriptionRemindersEnabled: v });
                }}
              />
            </ListCard>

            <ListCard>
              <SectionHeader
                title="Daily Expense Log Reminder"
                subtitle="Preferred Window (Best-Effort) under Android battery scheduling"
              />
              <AppSwitch
                testID="notif-daily-reminder-switch"
                label="Daily Expense Reminder"
                value={prefs.dailyReminderEnabled}
                onValueChange={(v) => {
                  void updatePref({ dailyReminderEnabled: v });
                }}
              />
              {prefs.dailyReminderEnabled ? (
                <TimePickerField
                  label="Preferred Reminder Time"
                  value={prefs.dailyReminderTimeHHmm}
                  timeFormat={regional.timeFormat}
                  onChange={(nextHHmm) => {
                    void updatePref({ dailyReminderTimeHHmm: nextHHmm });
                  }}
                />
              ) : null}
            </ListCard>

            <AppButton
              testID="notifications-sync-now-btn"
              title="Resync All Reminders Now"
              variant="secondary"
              onPress={() => {
                void getAppContainer()
                  .ledger.notificationUseCases.syncAllReminders()
                  .then((res) =>
                    setStatusMessage(
                      `Synced: ${res.inboxCreatedCount} new inbox alerts, ${res.osScheduledCount} local OS alarms.`
                    )
                  );
              }}
              fullWidth
            />
          </>
        )}
      </PageSurface>

      <UndoSnackbar
        visible={clearedBackup !== null}
        message={`Cleared ${clearedBackup?.length ?? 0} read notification(s)`}
        onUndo={() => {
          void handleUndoClear();
        }}
        onDismiss={() => setClearedBackup(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 80 },
  inboxBar: { flexDirection: 'row', gap: 10 },
  barCol: { flex: 1 },
  listGap: { gap: 10 },
  itemRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  iconBox: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  itemContent: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
