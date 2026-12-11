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
    useId: () => ':finzera-goals-test:',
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
import type { LocalDate, UtcIsoTimestamp } from '@core/domain/LocalDate';
import { convertMinorUnitsByRate, toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import type { FxRateEntry } from '@features/fx/domain/FxConversionPolicy';
import { CreateGoalSheet } from '@features/goals/components/CreateGoalSheet';
import { GoalDetailsSheet } from '@features/goals/components/GoalDetailsSheet';
import { summarizeGoalsOverview, type SavingsGoalRecord } from '@features/goals/domain/GoalPolicy';
import { SavingsGoalsScreen } from '@features/goals/screens/SavingsGoalsScreen';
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

describe('TSK-1601-01 / FEAT-16-01: Savings Goals & Contributions (TC-SAV-001, BR-FIN-017, OD-P7-01)', () => {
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

  it('derives goal currency per OD-P7-01, enforces withdrawal <= savedMinor, auto-completes at target, and never inflates Expenses/Income or account balance', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-doc',
      cacheDirectoryUri: 'file:///finzera-cache',
    });

    const bankInr = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Savings',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(5_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Chase USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(100_000),
      iconName: 'bank',
      colorHex: '#059669',
    });

    const { goalUseCases, homeUseCase, txQueryRepo } = container.ledger;

    // 1. Linked goal inherits INR; unlinked goal uses reportingCurrencyCode (INR)
    const bikeGoal = await goalUseCases.createGoal({
      name: 'Royal Bike Fund',
      targetMinor: toMoneyMinorUnits(1_000_000), // ₹10,000
      linkedAccountId: bankInr.id,
      targetDate: '2026-12-31' as LocalDate,
    });
    expect(bikeGoal.currencyCode).toBe('INR');
    expect(bikeGoal.status).toBe('ACTIVE');

    const usdGoal = await goalUseCases.createGoal({
      name: 'USD Trip Fund',
      targetMinor: toMoneyMinorUnits(50_000), // $500
      linkedAccountId: usdBank.id,
    });
    expect(usdGoal.currencyCode).toBe('USD');

    // 2. Contribution increases savedMinor without creating Expense tx or mutating account balance
    const afterFirst = await goalUseCases.recordContribution({
      goalId: bikeGoal.id,
      direction: 'CONTRIBUTION',
      amountMinor: toMoneyMinorUnits(600_000),
      contributionDate: '2026-04-05' as LocalDate,
      note: 'April bonus',
    });
    expect(afterFirst.goal.savedMinor).toBe(600_000);
    expect(afterFirst.goal.progressPct).toBe(60);
    expect(afterFirst.goal.status).toBe('ACTIVE');

    // 3. Over-withdrawal strictly blocked
    await expect(
      goalUseCases.recordContribution({
        goalId: bikeGoal.id,
        direction: 'WITHDRAWAL',
        amountMinor: toMoneyMinorUnits(700_000),
        contributionDate: '2026-04-06' as LocalDate,
      })
    ).rejects.toThrow(/exceed currently saved/i);

    // 4. Completing target marks COMPLETED automatically
    const completed = await goalUseCases.recordContribution({
      goalId: bikeGoal.id,
      direction: 'CONTRIBUTION',
      amountMinor: toMoneyMinorUnits(400_000),
      contributionDate: '2026-04-10' as LocalDate,
    });
    expect(completed.goal.savedMinor).toBe(1_000_000);
    expect(completed.goal.progressPct).toBe(100);
    expect(completed.goal.status).toBe('COMPLETED');

    // 5. Partial withdrawal reopens COMPLETED -> ACTIVE cleanly and keeps ledger clean
    const reopened = await goalUseCases.recordContribution({
      goalId: bikeGoal.id,
      direction: 'WITHDRAWAL',
      amountMinor: toMoneyMinorUnits(250_000),
      contributionDate: '2026-04-12' as LocalDate,
    });
    expect(reopened.goal.savedMinor).toBe(750_000);
    expect(reopened.goal.progressPct).toBe(75);
    expect(reopened.goal.status).toBe('ACTIVE');
    expect(reopened.contributions).toHaveLength(3);

    // Ledger & Bank balances must NOT be distorted by goal contributions/withdrawals (BR-FIN-017)
    const txLedger = await txQueryRepo.queryLedger({ limit: 50 });
    expect(txLedger.items).toHaveLength(0);
    const homeSnap = await homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-04-12' as LocalDate,
    });
    expect(homeSnap.cashflowValuation.consolidatedExpenseMinor).toBe(0);
    expect(homeSnap.cashflowValuation.consolidatedIncomeMinor).toBe(0);
    const updatedSbi = await container.ledger.accountRepo.getById(bankInr.id);
    expect(updatedSbi!.currentBalanceMinor).toBe(5_000_000);

    // Missing FX rate for USD/INR surfaces explicit fxUnavailable = true (OD-016 / OD-P7-03)
    const overviewMissingFx = await goalUseCases.listGoalsOverview();
    expect(overviewMissingFx.summary.fxUnavailable).toBe(true);
    expect(overviewMissingFx.summary.totalSavedMinor).toBeNull();
    expect(overviewMissingFx.summary.nativeByCurrency).toHaveLength(2);
  });

  it('renders SavingsGoalsScreen, CreateGoalSheet, and GoalDetailsSheet cleanly', () => {
    const screenText = collectText(
      SavingsGoalsScreen({
        navigation: { navigate: jest.fn(), goBack: jest.fn() } as any,
        route: { key: 'sg', name: 'SavingsGoals', params: undefined } as any,
      })
    );
    expect(screenText).toContain('Savings Goals');
    expect(screenText).toContain('New Savings Goal');

    const createText = collectText(
      CreateGoalSheet({
        visible: true,
        accounts: [],
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(createText).toContain('Create Savings Goal');
    expect(createText).toContain('BR-FIN-017');

    // DEF-010: Color swatches wrap in >= 48x48dp accessible touch targets
    const collectPressables = (n: React.ReactNode): React.ReactElement<any>[] => {
      if (!n || typeof n !== 'object') return [];
      if (Array.isArray(n)) return n.flatMap(collectPressables);
      if (React.isValidElement(n)) {
        const el = n as React.ReactElement<any>;
        if (typeof el.type === 'function') {
          if ((el.type as any).displayName === 'Pressable') return [el];
          try {
            return collectPressables((el.type as any)(el.props));
          } catch {
            return [];
          }
        }
        return collectPressables(el.props?.children);
      }
      return [];
    };
    const swatchButtons = collectPressables(
      CreateGoalSheet({
        visible: true,
        accounts: [],
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    ).filter((el) => String(el.props?.testID ?? '').includes('-swatch-'));
    expect(swatchButtons.length).toBeGreaterThanOrEqual(5);
    for (const btn of swatchButtons) {
      expect(Number(btn.props.style?.width)).toBeGreaterThanOrEqual(48);
      expect(Number(btn.props.style?.height)).toBeGreaterThanOrEqual(48);
    }

    const detailsText = collectText(
      GoalDetailsSheet({
        visible: true,
        goal: {
          id: 'gol-1',
          name: 'Emergency Fund',
          targetMinor: toMoneyMinorUnits(500_000),
          savedMinor: toMoneyMinorUnits(250_000),
          remainingMinor: toMoneyMinorUnits(250_000),
          progressPct: 50,
          currencyCode: 'INR',
          targetDate: null,
          linkedAccountId: null,
          linkedAccountName: null,
          linkedAccountIsArchived: false,
          iconName: 'target',
          colorHex: '#7C3AED',
          status: 'ACTIVE',
          createdAtUtc: '2026-04-01T00:00:00.000Z' as any,
          updatedAtUtc: '2026-04-01T00:00:00.000Z' as any,
        },
        contributions: [],
        accounts: [],
        onUpdated: jest.fn(),
        onEditGoal: jest.fn(),
        onDeleted: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(detailsText).toContain('Emergency Fund');
    expect(detailsText).toContain('Contribute');
    expect(detailsText).toContain('Withdraw');
  });

  it('scales cross-decimal goal summaries accurately via BigInt across JPY/INR/BHD, same-currency, large values, and missing rates (DEF-001)', () => {
    const nowUtc = '2026-04-10T10:00:00.000Z' as UtcIsoTimestamp;
    const makeGoal = (
      id: string,
      currencyCode: string,
      targetMinor: number,
      savedMinor: number
    ): SavingsGoalRecord => ({
      id,
      name: id,
      targetMinor: toMoneyMinorUnits(targetMinor),
      savedMinor: toMoneyMinorUnits(savedMinor),
      remainingMinor: toMoneyMinorUnits(Math.max(0, targetMinor - savedMinor)),
      progressPct: 50,
      currencyCode,
      targetDate: null,
      linkedAccountId: null,
      linkedAccountName: null,
      linkedAccountIsArchived: false,
      iconName: 'target',
      colorHex: '#7C3AED',
      status: 'ACTIVE',
      createdAtUtc: nowUtc,
      updatedAtUtc: nowUtc,
    });
    const makeRate = (base: string, quote: string, num: string, den: string): FxRateEntry => ({
      id: `${base}-${quote}`,
      baseCurrencyCode: base,
      quoteCurrencyCode: quote,
      effectiveDate: '2026-04-10' as LocalDate,
      rateNumerator: num,
      rateDenominator: den,
      rateScale: 4,
      rateType: 'MANUAL',
      source: 'MANUAL',
      providerName: null,
      retrievedAtUtc: nowUtc,
      updatedAtUtc: nowUtc,
    });
    const rates: FxRateEntry[] = [
      makeRate('JPY', 'INR', '55', '100'),
      makeRate('INR', 'JPY', '18182', '10000'),
      makeRate('BHD', 'INR', '2215', '10'),
      makeRate('INR', 'BHD', '4515', '1000000'),
    ];

    // JPY (0 dec) + same-currency INR (2 dec) + large BHD (3 dec) -> INR
    const jpyAndBhdToInr = summarizeGoalsOverview({
      goals: [
        makeGoal('g-jpy', 'JPY', 1000, 400),
        makeGoal('g-inr', 'INR', 10_000, 5_000),
        makeGoal('g-bhd-large', 'BHD', 10_000_000, 5_000_000),
      ],
      reportingCurrencyCode: 'INR',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    const largeBhdTarget = convertMinorUnitsByRate(
      toMoneyMinorUnits(10_000_000),
      3,
      2,
      { numerator: 2215n, denominator: 10n }
    );
    const largeBhdSaved = convertMinorUnitsByRate(
      toMoneyMinorUnits(5_000_000),
      3,
      2,
      { numerator: 2215n, denominator: 10n }
    );
    expect(jpyAndBhdToInr.fxUnavailable).toBe(false);
    expect(jpyAndBhdToInr.totalTargetMinor).toBe(55_000 + 10_000 + largeBhdTarget);
    expect(jpyAndBhdToInr.totalSavedMinor).toBe(22_000 + 5_000 + largeBhdSaved);

    // INR (2 dec) -> JPY (0 dec)
    const inrToJpy = summarizeGoalsOverview({
      goals: [makeGoal('g-inr-jpy', 'INR', 10_000, 5_000)],
      reportingCurrencyCode: 'JPY',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(inrToJpy.totalTargetMinor).toBe(182);
    expect(inrToJpy.totalSavedMinor).toBe(91);

    // INR (2 dec) -> BHD (3 dec)
    const inrToBhd = summarizeGoalsOverview({
      goals: [makeGoal('g-inr-bhd', 'INR', 100_000, 50_000)],
      reportingCurrencyCode: 'BHD',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(inrToBhd.totalTargetMinor).toBe(4_515);
    expect(inrToBhd.totalSavedMinor).toBe(2_258); // 2257.5 half-up -> 2258

    // Missing FX rate surfaces explicit fxUnavailable = true
    const missing = summarizeGoalsOverview({
      goals: [makeGoal('g-chf', 'CHF', 10_000, 2_000)],
      reportingCurrencyCode: 'INR',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(missing.fxUnavailable).toBe(true);
    expect(missing.totalTargetMinor).toBeNull();
    expect(missing.totalSavedMinor).toBeNull();
    expect(missing.missingFxPairs).toEqual(['CHF/INR']);
  });
});
