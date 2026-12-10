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
    useId: () => ':finzera-sub-ui-test:',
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

import type { LocalDate, UtcIsoTimestamp } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { AddEditSubscriptionSheet } from '@features/subscriptions/components/AddEditSubscriptionSheet';
import { SubscriptionDetailSheet } from '@features/subscriptions/components/SubscriptionDetailSheet';
import { SubscriptionsScreen } from '@features/subscriptions/screens/SubscriptionsScreen';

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

describe('TSK-1901-01 UI: SubscriptionsScreen & Sheets (SCR-034)', () => {
  it('renders SubscriptionsScreen, AddEditSubscriptionSheet, and SubscriptionDetailSheet cleanly', () => {
    const screenText = collectText(
      SubscriptionsScreen({
        navigation: { navigate: jest.fn(), goBack: jest.fn() } as any,
        route: { key: 'sub', name: 'Subscriptions', params: undefined } as any,
      })
    );
    expect(screenText).toContain('Subscriptions');
    expect(screenText).toContain('Active');
    expect(screenText).toContain('Paused');
    expect(screenText).toContain('Cancelled');

    const formText = collectText(
      AddEditSubscriptionSheet({
        visible: true,
        accounts: [],
        expenseTree: [],
        allCategoriesMap: new Map(),
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(formText).toContain('Add Subscription');
    expect(formText).toContain('Service Name');

    const detailText = collectText(
      SubscriptionDetailSheet({
        visible: true,
        details: {
          subscription: {
            id: 'sub_1',
            serviceName: 'Spotify',
            amountMinor: toMoneyMinorUnits(11_900),
            currencyCode: 'INR',
            billingCycle: 'MONTHLY',
            accountId: 'acc_1',
            accountName: 'SBI',
            accountType: 'BANK',
            accountIsArchived: false,
            categoryId: 'cat_1',
            categoryName: 'Entertainment',
            categoryIsArchived: false,
            scheduledTransactionId: 'sch_1',
            nextBillingDate: '2026-04-20' as LocalDate,
            status: 'ACTIVE',
            reminderDaysBefore: 2,
            notes: null,
            createdAtUtc: '2026-04-01T00:00:00Z' as UtcIsoTimestamp,
            updatedAtUtc: '2026-04-01T00:00:00Z' as UtcIsoTimestamp,
          },
          linkedSchedule: null,
          paymentHistory: [],
        },
        formatAmount: (m, c) => `${c} ${(m / 100).toFixed(2)}`,
        onEdit: jest.fn(),
        onPauseOrResume: jest.fn().mockResolvedValue(undefined),
        onCancelSubscription: jest.fn().mockResolvedValue(undefined),
        onDelete: jest.fn().mockResolvedValue(undefined),
        onClose: jest.fn(),
      })
    );
    expect(detailText).toContain('Spotify');
    expect(detailText).toContain('Payment History');
  });
});
