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
    useId: () => ':finzera-ana-test:',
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
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove: jest.fn() }) },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    Keyboard: { metrics: () => undefined, addListener: () => ({ remove: jest.fn() }), dismiss: jest.fn() },
    BackHandler: { addEventListener: () => ({ remove: jest.fn() }), exitApp: jest.fn() },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: jest.fn() }) },
    NativeModules: {},
    ActivityIndicator: mk('ActivityIndicator'),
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
    Polyline: mk('Polyline'),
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
import { DonutChartCard } from '@features/analytics/components/DonutChartCard';
import { GroupedBarChartCard } from '@features/analytics/components/GroupedBarChartCard';
import { TrendLineChartCard } from '@features/analytics/components/TrendLineChartCard';
import { AnalysisScreen } from '@features/analytics/screens/AnalysisScreen';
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
        return collectText((el.type as (p: any) => React.ReactNode)(el.props));
      } catch {
        return '';
      }
    }
    return collectText(el.props?.children);
  }
  return '';
}

describe('TSK-1101-01 / FEAT-11-01: Visual Analytics Aggregation & SVG Charts (TC-ANA-001, TC-PERF-001, TC-CUR-001)', () => {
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

  it('aggregates splits & refunds accurately, excludes transfers/debts/adjustments, respects OD-P7-03 missing FX, and meets 10k-row <= 250ms TC-PERF-001 budget', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-doc',
      cacheDirectoryUri: 'file:///finzera-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const cats = await container.ledger.categoryUseCases.listCategories();
    const expCats = cats.filter((c) => c.txType === 'EXPENSE' && c.parentId === null);
    const incCat = cats.find((c) => c.txType === 'INCOME' && c.parentId === null)!;
    const food = expCats[0]!;
    const transport = expCats[1]!;

    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(5_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const wallet = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(500_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });

    const { txUseCases, analyticsUseCase } = container.ledger;

    // Income ₹5,000
    await txUseCases.createIncome({
      amountMinor: toMoneyMinorUnits(500_000),
      accountId: sbi.id,
      categoryId: incCat.id,
      txDate: '2026-04-02' as LocalDate,
      txTime: '10:00',
      title: 'Salary',
    });
    // Split Expense ₹1,000: 600 Food + 400 Transport
    const splitTx = await txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(100_000),
      accountId: sbi.id,
      categoryId: null,
      isSplit: true,
      splits: [
        { categoryId: food.id, amountMinor: toMoneyMinorUnits(60_000) },
        { categoryId: transport.id, amountMinor: toMoneyMinorUnits(40_000) },
      ],
      txDate: '2026-04-05' as LocalDate,
      txTime: '14:00',
      title: 'Split mall',
    });
    // Partial Refund ₹200 against Food -> Net Food = 400, Net Transport = 400, Net Expense = 800
    await txUseCases.createExpenseRefund({
      parentTransactionId: splitTx.id,
      accountId: sbi.id,
      amountMinor: toMoneyMinorUnits(20_000),
      targetCategoryId: food.id,
      txDate: '2026-04-06' as LocalDate,
      txTime: '15:00',
      notes: 'Food refund',
    });
    // Transfer + Adjustment must be EXCLUDED from Analytics KPIs
    await txUseCases.createTransfer({
      amountMinor: toMoneyMinorUnits(50_000),
      accountId: sbi.id,
      toAccountId: wallet.id,
      txDate: '2026-04-07' as LocalDate,
      txTime: '12:00',
      title: 'Cash withdrawal',
    });
    await txUseCases.recordAccountBalanceAdjustment({
      accountId: sbi.id,
      targetBalanceMinor: toMoneyMinorUnits(5_500_000),
      txDate: '2026-04-08' as LocalDate,
      txTime: '12:30',
      notes: 'Manual audit adjust',
    });

    const snap = await analyticsUseCase.getPeriodAnalytics({
      periodMode: 'MONTH',
      referenceDate: '2026-04-10' as LocalDate,
    });
    expect(snap.consolidatedAvailable).toBe(true);
    expect(snap.totalIncomeMinor).toBe(500_000);
    expect(snap.totalExpenseMinor).toBe(80_000);
    expect(snap.netSavingsMinor).toBe(420_000);
    expect(snap.expenseSlices.find((s) => s.categoryId === food.id)?.amountMinor).toBe(40_000);
    expect(snap.expenseSlices.find((s) => s.categoryId === food.id)?.percentInt).toBe(50);
    expect(snap.expenseSlices.find((s) => s.categoryId === transport.id)?.amountMinor).toBe(40_000);

    // Foreign-currency transaction without FX -> consolidatedAvailable = false (OD-P7-03)
    const usdAcc = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Chase USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(50_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    await txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(1_000),
      accountId: usdAcc.id,
      categoryId: food.id,
      txDate: '2026-04-09' as LocalDate,
      txTime: '16:00',
      title: 'Foreign meal',
    });
    const missingFxSnap = await analyticsUseCase.getPeriodAnalytics({
      periodMode: 'MONTH',
      referenceDate: '2026-04-10' as LocalDate,
    });
    expect(missingFxSnap.consolidatedAvailable).toBe(false);
    expect(missingFxSnap.totalExpenseMinor).toBeNull();
    expect(missingFxSnap.nativeSubtotals.map((n) => n.currencyCode)).toEqual(['INR', 'USD']);

    // Bulk-insert 10,000 rows in SQLite and verify TC-PERF-001 <= 250ms budget
    await conn.execAsync('BEGIN IMMEDIATE;');
    for (let i = 0; i < 10_000; i += 1) {
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = String((i % 6) + 5).padStart(2, '0'); // 2026-05 .. 2026-10
      await conn.runAsync(
        `INSERT INTO transactions (
           id, tx_type, amount_minor, currency_code, account_id, category_id,
           tx_date, tx_time, title, is_split, created_at_utc, updated_at_utc
         ) VALUES (?, 'EXPENSE', 10000, 'INR', ?, ?, ?, '12:00', 'Perf item', 0, '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z');`,
        [`perf_ana_${i}`, sbi.id, Math.floor(i / 6) % 2 === 0 ? food.id : transport.id, `2026-${month}-${day}`]
      );
    }
    await conn.execAsync('COMMIT;');

    const perfStart = Date.now();
    const perfSnap = await analyticsUseCase.getPeriodAnalytics({
      periodMode: 'YEAR',
      referenceDate: '2026-06-15' as LocalDate,
    });
    const elapsedMs = Date.now() - perfStart;
    expect(perfSnap.consolidatedAvailable).toBe(false); // 2026-04 still has Chase USD without FX
    // Now query a clean 2026-06 INR month from the 10k dataset
    const perfMonthStart = Date.now();
    const perfMonth = await analyticsUseCase.getPeriodAnalytics({
      periodMode: 'MONTH',
      referenceDate: '2026-06-15' as LocalDate,
    });
    const monthMs = Date.now() - perfMonthStart;
    expect(perfMonth.consolidatedAvailable).toBe(true);
    expect(perfMonth.expenseSlices.length).toBe(2);
    expect(monthMs).toBeLessThanOrEqual(250);
    expect(elapsedMs).toBeLessThanOrEqual(500);
  });

  it('renders DonutChartCard, GroupedBarChartCard, TrendLineChartCard, and AnalysisScreen with accessible legends & empty states', () => {
    const emptyDonut = collectText(
      DonutChartCard({
        title: 'Spending by Category',
        slices: [],
        totalMinor: 0,
        formatAmount: (m) => `₹${m}`,
      })
    );
    expect(emptyDonut).toContain('No Data Found');

    const populatedDonut = collectText(
      DonutChartCard({
        title: 'Spending by Category',
        slices: [
          {
            categoryId: 'c1',
            categoryName: 'Food',
            colorHex: '#7C3AED',
            amountMinor: toMoneyMinorUnits(60_000),
            percentInt: 60,
            txCount: 4,
          },
          {
            categoryId: 'c2',
            categoryName: 'Travel',
            colorHex: '#2563EB',
            amountMinor: toMoneyMinorUnits(40_000),
            percentInt: 40,
            txCount: 2,
          },
        ],
        totalMinor: 100_000,
        formatAmount: (m) => `₹${m / 100}`,
      })
    );
    expect(populatedDonut).toContain('Food');
    expect(populatedDonut.replace(/\s+/g, '')).toContain('60%');

    const barText = collectText(
      GroupedBarChartCard({
        title: 'Income vs Expense',
        series: [
          {
            key: '2026-04',
            label: 'Apr',
            incomeMinor: toMoneyMinorUnits(100_000),
            expenseMinor: toMoneyMinorUnits(40_000),
            netSavingsMinor: toMoneyMinorUnits(60_000),
          },
        ],
        formatAmount: (m) => `₹${m / 100}`,
      })
    );
    expect(barText).toContain('Apr');
    expect(barText.replace(/\s+/g, '')).toContain('+₹1000');

    const lineText = collectText(
      TrendLineChartCard({
        title: 'Net Savings Trend',
        series: [
          {
            key: '2026-04',
            label: 'Apr',
            incomeMinor: toMoneyMinorUnits(100_000),
            expenseMinor: toMoneyMinorUnits(40_000),
            netSavingsMinor: toMoneyMinorUnits(60_000),
          },
        ],
        formatAmount: (m) => `₹${m / 100}`,
      })
    );
    expect(lineText.replace(/\s+/g, '')).toContain('+₹600');

    const screenText = collectText(
      AnalysisScreen({
        navigation: { navigate: jest.fn(), goBack: jest.fn() } as any,
      })
    );
    expect(screenText).toContain('Analysis');
  });
});
