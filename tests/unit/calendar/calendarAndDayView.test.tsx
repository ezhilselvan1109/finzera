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
    useId: () => ':finzera-cal-test:',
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
import { CalendarMonthGrid } from '@features/calendar/components/CalendarMonthGrid';
import {
  buildCalendarMonthGrid,
  stepCalendarMonth,
} from '@features/calendar/domain/CalendarPolicy';
import { CalendarScreen } from '@features/calendar/screens/CalendarScreen';
import { DayViewScreen } from '@features/calendar/screens/DayViewScreen';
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

describe('TSK-1001-01 & TSK-1002-01: Financial Calendar Month Grid, Indicators, 10k Query Budget & Day View', () => {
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

  it('builds leap-year and week-start dynamic 6x7 grids and steps months across year boundaries', () => {
    const leapFebMon = buildCalendarMonthGrid(2024, 2, 'MON');
    expect(leapFebMon.cells).toHaveLength(42);
    expect(leapFebMon.cells.filter((c) => c.inCurrentMonth)).toHaveLength(29);
    expect(leapFebMon.cells.some((c) => c.date === '2024-02-29' && c.inCurrentMonth)).toBe(true);

    const nonLeapFebSun = buildCalendarMonthGrid(2026, 2, 'SUN');
    expect(nonLeapFebSun.cells).toHaveLength(42);
    expect(nonLeapFebSun.cells.filter((c) => c.inCurrentMonth)).toHaveLength(28);
    // 2026-02-01 is Sunday, so on SUN start it sits at index 0
    expect(nonLeapFebSun.cells[0]!.date).toBe('2026-02-01');

    expect(stepCalendarMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(stepCalendarMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
  });

  it('computes month presence indicators, sorts Day View entries, excludes transfers from Day KPIs, and scans 10,000 rows in <= 100ms', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();

    const cats = await container.ledger.categoryUseCases.listCategories();
    const expCat = cats.find((c) => c.txType === 'EXPENSE')!;
    const incCat = cats.find((c) => c.txType === 'INCOME')!;

    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(5_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cash = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(200_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });

    await container.ledger.txUseCases.createTransaction({
      txType: 'INCOME',
      amountMinor: toMoneyMinorUnits(100_000),
      accountId: sbi.id,
      categoryId: incCat.id,
      txDate: '2026-04-12' as LocalDate,
      txTime: '09:30',
      title: 'Bonus',
    });
    await container.ledger.txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(20_000),
      accountId: cash.id,
      categoryId: expCat.id,
      txDate: '2026-04-12' as LocalDate,
      txTime: '14:15',
      title: 'Grocery',
    });
    await container.ledger.txUseCases.createTransfer({
      amountMinor: toMoneyMinorUnits(30_000),
      accountId: sbi.id,
      toAccountId: cash.id,
      txDate: '2026-04-12' as LocalDate,
      txTime: '11:00',
      title: 'Topup',
    });

    const billSchedule = await container.ledger.scheduledUseCases.createSchedule({
      title: 'Internet Bill',
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(12_000),
      accountId: sbi.id,
      categoryId: expCat.id,
      frequency: 'MONTHLY',
      startDate: '2026-04-20' as LocalDate,
      executionMode: 'REMINDER_ONLY',
    });

    const friend = await container.ledger.contactUseCases.createContact({ name: 'Ravi' });
    await container.ledger.debtUseCases.createDebt({
      contactId: friend.id,
      direction: 'LENDING',
      principalMinor: toMoneyMinorUnits(15_000),
      accountId: cash.id,
      debtDate: '2026-04-01' as LocalDate,
      dueDate: '2026-04-25' as LocalDate,
    });

    const overview = await container.ledger.calendarUseCase.getMonthOverview({
      year: 2026,
      month: 4,
    });
    const april12 = overview.presenceByDate.get('2026-04-12' as LocalDate);
    expect(april12).toEqual({
      hasIncome: true,
      hasExpense: true,
      hasTransfer: true,
      hasScheduledOrDebt: false,
    });
    expect(overview.presenceByDate.get('2026-04-20' as LocalDate)?.hasScheduledOrDebt).toBe(true);
    expect(overview.scheduledByDate.get('2026-04-20' as LocalDate)?.[0]!.id).toBe(billSchedule.id);
    expect(overview.presenceByDate.get('2026-04-25' as LocalDate)?.hasScheduledOrDebt).toBe(true);

    // Day view KPI excludes 30,000 transfer while listing all 3 items cleanly
    const dayAmountAsc = await container.ledger.calendarUseCase.getDayDetails({
      date: '2026-04-12' as LocalDate,
      sortOrder: 'AMOUNT_ASC',
    });
    expect(dayAmountAsc.cashflow.consolidatedIncomeMinor).toBe(toMoneyMinorUnits(100_000));
    expect(dayAmountAsc.cashflow.consolidatedExpenseMinor).toBe(toMoneyMinorUnits(20_000));
    expect(dayAmountAsc.transactions.map((t) => t.amountMinor)).toEqual([20_000, 30_000, 100_000]);

    const dayTimeAsc = await container.ledger.calendarUseCase.getDayDetails({
      date: '2026-04-12' as LocalDate,
      sortOrder: 'TIME_ASC',
    });
    expect(dayTimeAsc.transactions.map((t) => t.txTime)).toEqual(['09:30', '11:00', '14:15']);

    // Performance budget: insert 10,000 rows in SQLite and verify getMonthOverview <= 100ms
    await conn.execAsync('BEGIN TRANSACTION;');
    for (let i = 0; i < 10_000; i += 1) {
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = i % 2 === 0 ? '2026-04' : '2026-03';
      await conn.runAsync(
        `INSERT INTO transactions (
           id, tx_type, amount_minor, currency_code, account_id, category_id,
           is_split, tx_date, tx_time, title, deleted_at_utc, created_at_utc, updated_at_utc
         ) VALUES (?, 'EXPENSE', 1000, 'INR', ?, ?, 0, ?, '12:00', 'Perf', NULL, '2026-04-01T00:00:00Z', '2026-04-01T00:00:00Z');`,
        [`tx_perf_${i}`, sbi.id, expCat.id, `${month}-${day}`]
      );
    }
    await conn.execAsync('COMMIT;');

    const startMs = Date.now();
    await container.ledger.calendarUseCase.getMonthOverview({ year: 2026, month: 4 });
    const elapsedMs = Date.now() - startMs;
    expect(elapsedMs).toBeLessThanOrEqual(100);
  });

  it('renders CalendarMonthGrid, CalendarScreen, and DayViewScreen cleanly', () => {
    const navStub = {
      navigate: jest.fn(),
      goBack: jest.fn(),
      addListener: () => jest.fn(),
    } as any;

    const grid = buildCalendarMonthGrid(2026, 4, 'MON');
    const gridText = collectText(
      CalendarMonthGrid({
        grid,
        weekStartsOn: 'MON',
        selectedDate: '2026-04-15' as LocalDate,
        todayDate: '2026-04-15' as LocalDate,
        presenceByDate: new Map(),
        onSelectDate: jest.fn(),
      })
    );
    expect(gridText).toContain('Mon');
    expect(gridText).toContain('15');

    const calScreenText = collectText(CalendarScreen({ navigation: navStub }));
    expect(calScreenText).toContain('Financial Calendar');
    expect(calScreenText).toContain('Today');
    expect(calScreenText).toContain('See All');

    const dayScreenText = collectText(
      DayViewScreen({
        navigation: navStub,
        route: { key: 'dv', name: 'DayView', params: { date: '2026-04-15' as LocalDate } } as any,
      })
    );
    expect(dayScreenText).toContain('Day Timeline');
  });
});
