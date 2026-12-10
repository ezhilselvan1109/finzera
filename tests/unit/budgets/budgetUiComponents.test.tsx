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
    useId: () => ':finzera-budget-ui-test:',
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

import type { LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { BudgetProgressCard } from '@features/budgets/components/BudgetProgressCard';
import type { BudgetUtilizationSummary } from '@features/budgets/domain/BudgetPolicy';
import { AddEditBudgetScreen } from '@features/budgets/screens/AddEditBudgetScreen';
import { BudgetDetailsScreen } from '@features/budgets/screens/BudgetDetailsScreen';
import { BudgetsOverviewScreen } from '@features/budgets/screens/BudgetsOverviewScreen';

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

describe('TSK-0601-02: BudgetProgressCard & Budget Screens (SCR-018, SCR-019, SCR-020)', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockGoBack.mockReset();
  });

  const baseSummary: BudgetUtilizationSummary = {
    budget: {
      id: 'bdg_1',
      name: 'Food & Dining',
      limitMinor: toMoneyMinorUnits(100_000),
      periodType: 'MONTHLY',
      startDate: '2026-04-01' as LocalDate,
      endDate: null,
      alert50: true,
      alert75: true,
      alert90: true,
      alert100: true,
      isActive: true,
      categoryIds: ['cat_food', 'cat_cafe'],
      createdAtUtc: '2026-04-01T00:00:00.000Z',
      updatedAtUtc: '2026-04-01T00:00:00.000Z',
    },
    scope: 'CATEGORY',
    categoryNames: ['Cafe', 'Food'],
    periodWindow: {
      periodKey: 'M:2026-04-01',
      startDate: '2026-04-01' as LocalDate,
      endDate: '2026-04-30' as LocalDate,
    },
    reportingCurrencyCode: 'INR',
    limitMinor: toMoneyMinorUnits(100_000),
    spentMinor: toMoneyMinorUnits(65_000),
    remainingMinor: toMoneyMinorUnits(35_000),
    overBudgetMinor: toMoneyMinorUnits(0),
    utilizationPct: 65,
    tone: 'safe',
    fxUnavailable: false,
    missingFxPairs: [],
    nativeSubtotals: [{ currencyCode: 'INR', spentMinor: toMoneyMinorUnits(65_000) }],
    matchingTransactionIds: ['tx_1'],
  };

  it('renders BudgetProgressCard across safe, over-budget, masked privacy, and FX-unavailable states', () => {
    const fmt = (minor: number, code: string) => `${code} ${(minor / 100).toFixed(2)}`;

    const safeText = collectText(
      BudgetProgressCard({ summary: baseSummary, formatAmount: fmt, onPress: jest.fn() })
    );
    expect(safeText).toContain('Food & Dining');
    expect(safeText).toContain('65% Used');
    expect(safeText).toContain('INR 650.00');
    expect(safeText).toContain('INR 350.00 left');

    const overSummary: BudgetUtilizationSummary = {
      ...baseSummary,
      spentMinor: toMoneyMinorUnits(115_000),
      remainingMinor: toMoneyMinorUnits(0),
      overBudgetMinor: toMoneyMinorUnits(15_000),
      utilizationPct: 115,
      tone: 'danger',
    };
    const overText = collectText(
      BudgetProgressCard({ summary: overSummary, formatAmount: fmt })
    );
    expect(overText).toContain('115% Over');
    expect(overText).toContain('Over by INR 150.00');

    const maskedText = collectText(
      BudgetProgressCard({ summary: baseSummary, formatAmount: fmt, isMasked: true })
    );
    expect(maskedText).toContain('••••••');
    expect(maskedText).not.toContain('650.00');

    const fxUnavailableText = collectText(
      BudgetProgressCard({
        summary: {
          ...baseSummary,
          spentMinor: null,
          remainingMinor: null,
          utilizationPct: null,
          fxUnavailable: true,
          missingFxPairs: ['USD/INR (2026-04-05)'],
          nativeSubtotals: [{ currencyCode: 'USD', spentMinor: toMoneyMinorUnits(5_000) }],
        },
        formatAmount: fmt,
      })
    );
    expect(fxUnavailableText).toContain('FX Pending');
    expect(fxUnavailableText).toContain('FX Unavailable');
    expect(fxUnavailableText).toContain('USD 50.00');
  });

  it('renders BudgetsOverviewScreen, BudgetDetailsScreen, and AddEditBudgetScreen cleanly', () => {
    const overviewText = collectText(
      BudgetsOverviewScreen({
        navigation: navStub,
        route: { key: 'budgets', name: 'Budgets', params: undefined } as any,
      })
    );
    expect(overviewText).toContain('Budgets');
    expect(overviewText).toContain('Non-rollover spending limits');

    const detailsText = collectText(
      BudgetDetailsScreen({
        navigation: navStub,
        route: {
          key: 'bdg_det',
          name: 'BudgetDetails',
          params: { budgetId: 'bdg_1', referenceDate: '2026-04-15' as LocalDate },
        } as any,
      })
    );
    expect(detailsText).toContain('Budget Details');

    const formText = collectText(
      AddEditBudgetScreen({
        navigation: navStub,
        route: { key: 'bdg_add', name: 'AddEditBudget', params: {} } as any,
      })
    );
    expect(formText).toContain('Create Budget');
    expect(formText).toContain('Budget Name');
    expect(formText).toContain('Threshold Alerts');
    expect(formText).toContain('Alert at 50% spent');
  });
});
