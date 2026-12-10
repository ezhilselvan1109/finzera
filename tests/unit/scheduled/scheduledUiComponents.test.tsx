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

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();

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
    useId: () => ':finzera-sched-ui-test:',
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

import { AddEditScheduleScreen } from '@features/scheduled/screens/AddEditScheduleScreen';
import { ScheduledTransactionsScreen } from '@features/scheduled/screens/ScheduledTransactionsScreen';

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

const navStub = {
  navigate: mockNavigate,
  goBack: mockGoBack,
  addListener: () => jest.fn(),
} as any;

describe('TSK-0401-01 & TSK-0402-01 UI: ScheduledTransactionsScreen & AddEditScheduleScreen (SCR-024, SCR-025)', () => {
  it('renders ScheduledTransactionsScreen tabs and AddEditScheduleScreen form controls cleanly', () => {
    const listText = collectText(
      ScheduledTransactionsScreen({
        navigation: navStub,
        route: { key: 'sch', name: 'ScheduledTransactions', params: undefined } as any,
      })
    );
    expect(listText).toContain('Scheduled Transactions');
    expect(listText).toContain('Active');
    expect(listText).toContain('Paused');
    expect(listText).toContain('Completed');

    const formText = collectText(
      AddEditScheduleScreen({
        navigation: navStub,
        route: {
          key: 'sch_add',
          name: 'AddEditSchedule',
          params: { presetTitle: 'House Rent', presetTxType: 'EXPENSE' },
        } as any,
      })
    );
    expect(formText).toContain('New Schedule');
    expect(formText).toContain('Recurrence & Timing');
    expect(formText).toContain('Auto-Post (09:00)');
    expect(formText).toContain('Reminder Only');
  });
});
