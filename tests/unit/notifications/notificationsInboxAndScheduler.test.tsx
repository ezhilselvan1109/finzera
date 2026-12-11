jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(false),
  isEnrolledAsync: jest.fn().mockResolvedValue(false),
  authenticateAsync: jest.fn().mockResolvedValue({ success: false }),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';

jest.mock('react', () => {
  const actual = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => [
      typeof initial === 'function' ? (initial as () => T)() : initial,
      jest.fn(),
    ],
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useRef: <T,>(initial: T) => ({ current: initial }),
    useCallback: <T extends (...args: any[]) => unknown>(fn: T) => fn,
    useMemo: <T,>(factory: () => T) => factory(),
    useContext: <T,>(context: React.Context<T> & { _currentValue?: T }) =>
      context._currentValue as T,
    useSyncExternalStore: <T,>(_subscribe: () => () => void, getSnapshot: () => T) =>
      getSnapshot(),
    useDebugValue: () => undefined,
    useId: () => ':finzera-notif-test:',
  };
});

jest.mock('react-native', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    Platform: { OS: 'android' },
    StyleSheet: {
      create: <T extends Record<string, unknown>>(s: T) => s,
      flatten: (s: unknown) => s,
      absoluteFill: {},
      absoluteFillObject: {},
    },
    Appearance: {
      getColorScheme: () => 'light',
      addChangeListener: () => ({ remove: jest.fn() }),
    },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    Keyboard: {
      metrics: () => undefined,
      addListener: () => ({ remove: jest.fn() }),
      dismiss: jest.fn(),
    },
    BackHandler: {
      addEventListener: () => ({ remove: jest.fn() }),
      exitApp: jest.fn(),
    },
    AppState: {
      currentState: 'active',
      addEventListener: () => ({ remove: jest.fn() }),
    },
    NativeModules: {},
    ActivityIndicator: mk('ActivityIndicator'),
    Image: mk('Image'),
    KeyboardAvoidingView: mk('KeyboardAvoidingView'),
    Modal: mk('Modal'),
    Pressable: mk('Pressable'),
    ScrollView: mk('ScrollView'),
    Text: mk('Text'),
    TextInput: mk('TextInput'),
    View: mk('View'),
  };
});

jest.mock('react-native-svg', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    __esModule: true,
    default: mk('Svg'),
    Svg: mk('Svg'),
    Circle: mk('Circle'),
    Line: mk('Line'),
    Path: mk('Path'),
    Rect: mk('Rect'),
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: (props: Record<string, unknown>) =>
    React.createElement('LinearGradient', props, props?.children as React.ReactNode),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: React.createContext({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

import { initializeAppContainer, resetAppContainerForTests } from '@app/container';
import type { LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import { sanitizeTargetRoute } from '@features/notifications/domain/NotificationPolicy';
import { NotificationsScreen } from '@features/notifications/screens/NotificationsScreen';
import type {
  LocalNotificationPort,
  NotificationPermissionState,
  ScheduleLocalDailyNotificationInput,
  ScheduleLocalDateNotificationInput,
} from '@infra/notifications/LocalNotificationScheduler';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

function collectText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<any>;
    if (typeof el.type === 'function') {
      try {
        return collectText((el.type as (props: any) => React.ReactNode)(el.props));
      } catch {
        return '';
      }
    }
    return collectText(el.props?.children);
  }
  return '';
}

class InMemoryNotificationPort implements LocalNotificationPort {
  permission: NotificationPermissionState = 'granted';
  scheduledDateCalls: ScheduleLocalDateNotificationInput[] = [];
  scheduledDailyCalls: ScheduleLocalDailyNotificationInput[] = [];
  cancelAllCount = 0;
  asyncYieldMs = 0;

  async ensureChannelAsync(): Promise<void> {}
  async getPermissionStatusAsync(): Promise<NotificationPermissionState> {
    return this.permission;
  }
  async requestPermissionAsync(): Promise<NotificationPermissionState> {
    return this.permission;
  }
  async cancelAllScheduledAsync(): Promise<void> {
    if (this.asyncYieldMs > 0) {
      await new Promise((r) => setTimeout(r, this.asyncYieldMs));
    }
    this.cancelAllCount += 1;
    this.scheduledDateCalls = [];
    this.scheduledDailyCalls = [];
  }
  async scheduleDateNotificationAsync(
    input: ScheduleLocalDateNotificationInput
  ): Promise<string | null> {
    if (this.asyncYieldMs > 0) {
      await new Promise((r) => setTimeout(r, this.asyncYieldMs));
    }
    this.scheduledDateCalls.push(input);
    return `date_${this.scheduledDateCalls.length}`;
  }
  async scheduleDailyNotificationAsync(
    input: ScheduleLocalDailyNotificationInput
  ): Promise<string | null> {
    this.scheduledDailyCalls.push(input);
    return `daily_${this.scheduledDailyCalls.length}`;
  }
}

describe('TSK-1301-01 & TSK-1302-01: Local Notification Inbox, Preferences, OS Sync, Privacy & UI (SCR-036)', () => {
  let conn: SQLiteConnection;

  beforeEach(async () => {
    resetAppContainerForTests();
    useSessionStore.getState().resetSessionState();
    conn = await createNodeSqliteConnection();
  });

  afterEach(async () => {
    await conn.closeAsync();
    resetAppContainerForTests();
  });

  it('syncs Inbox alerts & local OS triggers across cards, debts, subscriptions, daily reminder, privacy lockscreen masking, and permission denial', async () => {
    const mockPort = new InMemoryNotificationPort();
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      localNotificationPort: mockPort,
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();

    const cats = await container.ledger.categoryUseCases.listCategories();
    const expCat = cats.find((c) => c.txType === 'EXPENSE')!;
    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(500_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const { notificationUseCases } = container.ledger;

    // Enable daily reminder at 21:30 BEFORE creating future-2026-04 test reminders
    await notificationUseCases.savePreferences({
      dailyReminderEnabled: true,
      dailyReminderTimeHHmm: '21:30',
    });

    const hdfcCard = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Millennia',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(0),
      creditLimitMinor: toMoneyMinorUnits(1_000_000),
      statementDay: 1,
      dueDay: 12,
      iconName: 'creditCard',
      colorHex: '#7C3AED',
    });
    // Create charge on card so outstandingMinor = 45,000
    await container.ledger.txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(45_000),
      accountId: hdfcCard.id,
      categoryId: expCat.id,
      txDate: '2026-04-05' as LocalDate,
      txTime: '12:00',
      title: 'Card spend',
    });

    const contact = await container.ledger.contactUseCases.createContact({ name: 'Kiran' });
    await container.ledger.debtUseCases.createDebt({
      contactId: contact.id,
      direction: 'LENDING',
      principalMinor: toMoneyMinorUnits(25_000),
      accountId: sbi.id,
      debtDate: '2026-04-01' as LocalDate,
      dueDate: '2026-04-11' as LocalDate,
    });

    const netflix = await container.ledger.subscriptionUseCases.createSubscription({
      serviceName: 'Netflix',
      amountMinor: toMoneyMinorUnits(64_900),
      billingCycle: 'MONTHLY',
      accountId: sbi.id,
      categoryId: expCat.id,
      nextBillingDate: '2026-04-13' as LocalDate,
      reminderDaysBefore: 3,
    });

    // Reference date 2026-04-10, nowMs before 09:00 on 2026-04-10
    const nowMorning = new Date(2026, 3, 10, 7, 0, 0).getTime();
    const firstSync = await notificationUseCases.syncAllReminders({
      referenceDate: '2026-04-10' as LocalDate,
      nowMs: nowMorning,
    });
    expect(firstSync.inboxCreatedCount).toBe(3); // Card due + Debt due + Subscription due
    expect(firstSync.osScheduledCount).toBeGreaterThanOrEqual(4);
    expect(mockPort.scheduledDailyCalls).toHaveLength(1);
    expect(mockPort.scheduledDailyCalls[0]!.hour).toBe(21);
    expect(mockPort.scheduledDailyCalls[0]!.minute).toBe(30);

    // Deduplication check: repeated sync does not add duplicate Inbox entries
    const secondSync = await notificationUseCases.syncAllReminders({
      referenceDate: '2026-04-10' as LocalDate,
      nowMs: nowMorning,
    });
    expect(secondSync.inboxCreatedCount).toBe(0);

    // Safe deep-link allowlist validation
    expect(sanitizeTargetRoute('EvilRoute')).toBeNull();
    expect(sanitizeTargetRoute('DebtDetails')).toBe('DebtDetails');

    const inbox = await notificationUseCases.listNotifications();
    expect(inbox.length).toBeGreaterThanOrEqual(3);
    const firstItem = inbox[0]!;
    await notificationUseCases.markRead(firstItem.id);
    const cleared = await notificationUseCases.clearReadNotifications();
    expect(cleared).toHaveLength(1);
    await notificationUseCases.restoreNotifications(cleared);
    expect((await notificationUseCases.listNotifications()).length).toBe(inbox.length);

    // Lockscreen privacy masking: when hideBalances is true, OS alert payloads exclude amounts
    await container.platform.settingsRepo.saveSecurityPreferences({ hideBalances: true });
    await notificationUseCases.syncAllReminders({
      referenceDate: '2026-04-10' as LocalDate,
      nowMs: nowMorning,
    });
    for (const scheduled of mockPort.scheduledDateCalls) {
      expect(scheduled.body).not.toContain('450.00');
      expect(scheduled.body).not.toContain('649.00');
    }

    // Disabling subscription & cancelling clears scheduled OS alarms cleanly
    await container.ledger.subscriptionUseCases.cancelSubscription(netflix.id, 'DELETE_SCHEDULE');
    mockPort.permission = 'denied';
    const deniedSync = await notificationUseCases.syncAllReminders({
      referenceDate: '2026-04-10' as LocalDate,
      nowMs: nowMorning,
    });
    expect(deniedSync.permissionStatus).toBe('denied');
    expect(deniedSync.osScheduledCount).toBe(0); // Never schedules OS alarms when denied, no crash
  });

  it('Rule 15: immediately resynchronizes OS triggers on schedule/debt/subscription/card mutations without duplicating Inbox rows', async () => {
    const mockPort = new InMemoryNotificationPort();
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      localNotificationPort: mockPort,
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const expCat = (await container.ledger.categoryUseCases.listCategories()).find(
      (c) => c.txType === 'EXPENSE' && c.parentId === null
    )!;
    const bank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'ICICI',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(800_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });

    const initialInboxCount = (await container.ledger.notificationUseCases.listNotifications()).length;
    expect(initialInboxCount).toBe(0);

    // 1. Create a far-future schedule -> Rule 15 immediately schedules its OS alarm, zero Inbox rows
    const gymSub = await container.ledger.subscriptionUseCases.createSubscription({
      serviceName: 'Gym Membership',
      amountMinor: toMoneyMinorUnits(120_000),
      billingCycle: 'MONTHLY',
      accountId: bank.id,
      categoryId: expCat.id,
      nextBillingDate: '2099-05-15' as LocalDate,
      reminderDaysBefore: 2,
    });
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('Gym Membership'))).toBe(true);
    expect((await container.ledger.notificationUseCases.listNotifications()).length).toBe(0);

    // 2. Pause subscription -> Rule 15 cancels & removes its OS alarm immediately
    const cancelBefore = mockPort.cancelAllCount;
    await container.ledger.subscriptionUseCases.pauseSubscription(gymSub.id);
    expect(mockPort.cancelAllCount).toBeGreaterThan(cancelBefore);
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('Gym Membership'))).toBe(false);
    expect((await container.ledger.notificationUseCases.listNotifications()).length).toBe(0);

    // 3. Create & settle Debt -> OS trigger appears then clears automatically without Inbox duplication
    const friend = await container.ledger.contactUseCases.createContact({ name: 'Arjun' });
    const debt = await container.ledger.debtUseCases.createDebt({
      contactId: friend.id,
      direction: 'BORROWING',
      principalMinor: toMoneyMinorUnits(50_000),
      accountId: bank.id,
      debtDate: '2026-04-01' as LocalDate,
      dueDate: '2099-06-20' as LocalDate,
    });
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('Arjun'))).toBe(true);

    await container.ledger.debtUseCases.recordRepayment({
      debtId: debt.id,
      amountMinor: toMoneyMinorUnits(50_000),
      accountId: bank.id,
      repaymentDate: '2026-04-10' as LocalDate,
    });
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('Arjun'))).toBe(false);
    expect((await container.ledger.notificationUseCases.listNotifications()).length).toBe(0);

    // 4. Direct standalone schedule create + delete resyncs immediately
    const rentSch = await container.ledger.scheduledUseCases.createSchedule({
      txType: 'EXPENSE',
      title: 'Future Storage Rent',
      amountMinor: toMoneyMinorUnits(300_000),
      accountId: bank.id,
      categoryId: expCat.id,
      frequency: 'MONTHLY',
      startDate: '2099-07-01' as LocalDate,
      executionMode: 'REMINDER_ONLY',
      reminderDaysBefore: 1,
    });
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('Future Storage Rent'))).toBe(true);

    await container.ledger.scheduledUseCases.deleteSchedule(rentSch.id);
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('Future Storage Rent'))).toBe(false);
    expect((await container.ledger.notificationUseCases.listNotifications()).length).toBe(0);

    // 5. Archiving a bank account clears credit card / scheduled triggers cleanly
    const cc = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'Axis Ace',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(10_000),
      creditLimitMinor: toMoneyMinorUnits(500_000),
      statementDay: 5,
      dueDay: 25,
      iconName: 'card',
      colorHex: '#7C3AED',
    });
    const archiveCancelBefore = mockPort.cancelAllCount;
    await container.ledger.accountUseCases.archiveAccount(cc.id);
    expect(mockPort.cancelAllCount).toBeGreaterThan(archiveCancelBefore);
  });

  it('renders NotificationsScreen Inbox and Preferences cleanly', () => {
    const text = collectText(
      NotificationsScreen({
        navigation: { navigate: jest.fn(), goBack: jest.fn() } as any,
        route: { key: 'ntf', name: 'Notifications', params: undefined } as any,
      })
    );
    expect(text).toContain('Notifications & Reminders');
    expect(text).toContain('Inbox');
    expect(text).toContain('Preferences');
  });

  it('serializes concurrent OS trigger resyncs and immediately resyncs Credit Card expense & Pay Now bill transfers (DEF-009)', async () => {
    const mockPort = new InMemoryNotificationPort();
    mockPort.asyncYieldMs = 15;
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      localNotificationPort: mockPort,
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const expCat = (await container.ledger.categoryUseCases.listCategories()).find(
      (c) => c.txType === 'EXPENSE' && c.parentId === null
    )!;
    const bank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Checking',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(500_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cc = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Millennia',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(0),
      creditLimitMinor: toMoneyMinorUnits(500_000),
      statementDay: 5,
      dueDay: 25,
      iconName: 'card',
      colorHex: '#7C3AED',
    });

    // Zero card outstanding initially -> no card due OS alarm
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('HDFC Millennia'))).toBe(false);

    // Spend on Credit Card -> txUseCases post-mutation hook immediately resyncs OS triggers!
    await container.ledger.txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(12_500),
      accountId: cc.id,
      categoryId: expCat.id,
      txDate: '2026-04-05' as LocalDate,
      txTime: '12:00',
      title: 'Card groceries',
    });
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('HDFC Millennia'))).toBe(true);

    // Concurrent reschedule calls MUST serialize (no interleaved duplicates)
    await Promise.all([
      container.ledger.notificationUseCases.rescheduleOsTriggersOnly({
        referenceDate: '2026-04-10' as LocalDate,
        nowMs: new Date(2026, 3, 10, 7, 0, 0).getTime(),
      }),
      container.ledger.notificationUseCases.rescheduleOsTriggersOnly({
        referenceDate: '2026-04-10' as LocalDate,
        nowMs: new Date(2026, 3, 10, 7, 0, 0).getTime(),
      }),
    ]);
    const ccAlarms = mockPort.scheduledDateCalls.filter((c) =>
      c.title.includes('HDFC Millennia')
    );
    expect(ccAlarms).toHaveLength(1);

    // Pay Now transfer from Bank -> Credit Card clears card outstandingMinor -> immediately cancels card alarm
    await container.ledger.txUseCases.createTransfer({
      amountMinor: toMoneyMinorUnits(12_500),
      accountId: bank.id,
      toAccountId: cc.id,
      txDate: '2026-04-10' as LocalDate,
      txTime: '14:00',
      title: 'Pay Now CC Bill',
    });
    expect(mockPort.scheduledDateCalls.some((c) => c.title.includes('HDFC Millennia'))).toBe(false);
    expect((await container.ledger.notificationUseCases.listNotifications()).length).toBe(0);
  });
});
