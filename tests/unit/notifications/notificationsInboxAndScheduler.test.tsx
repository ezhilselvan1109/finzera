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

  async ensureChannelAsync(): Promise<void> {}
  async getPermissionStatusAsync(): Promise<NotificationPermissionState> {
    return this.permission;
  }
  async requestPermissionAsync(): Promise<NotificationPermissionState> {
    return this.permission;
  }
  async cancelAllScheduledAsync(): Promise<void> {
    this.cancelAllCount += 1;
    this.scheduledDateCalls = [];
    this.scheduledDailyCalls = [];
  }
  async scheduleDateNotificationAsync(
    input: ScheduleLocalDateNotificationInput
  ): Promise<string | null> {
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
});
