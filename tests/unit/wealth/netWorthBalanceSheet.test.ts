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
    useId: () => ':finzera-nw-test:',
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
import { type LocalDate, type UtcIsoTimestamp } from '@core/domain/LocalDate';
import {
  convertMinorUnitsByRate,
  getCurrencyMinorUnitsDecimals,
  toMoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { FxRateEntry } from '@features/fx/domain/FxConversionPolicy';
import { computeNetWorthBalanceSheet } from '@features/wealth/domain/NetWorthPolicy';
import { NetWorthScreen } from '@features/wealth/screens/NetWorthScreen';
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

describe('TSK-1701-01 / FEAT-17-01: Net Worth Balance Sheet (TC-NW-001, TC-FIN-009, TC-CUR-001..003)', () => {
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

  it('matches TC-NW-001 exact equation, excludes savings goal double-counting, converts multi-currency via OD-016 current rates, and surfaces missing FX without 1:1', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-doc',
      cacheDirectoryUri: 'file:///finzera-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const expCat = (await container.ledger.categoryUseCases.listCategories()).find(
      (c) => c.txType === 'EXPENSE'
    )!;

    // TC-NW-001 Setup:
    // Bank = ₹1,00,000 -> after lending ₹10,000 + borrowing ₹20,000 cash changes, calibrate opening so final Bank balance is ₹1,00,000!
    const sbiBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(9_000_000), // 90,000; +20,000 borrow -10,000 lend => 1,00,000
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cashWallet = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash Wallet',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(500_000), // ₹5,000
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const card = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'ICICI Card',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(0),
      creditLimitMinor: toMoneyMinorUnits(10_000_000),
      statementDay: 5,
      dueDay: 20,
      iconName: 'card',
      colorHex: '#DC2626',
    });
    await container.ledger.txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(1_500_000), // ₹15,000 Credit Card Due
      accountId: card.id,
      categoryId: expCat.id,
      txDate: '2026-04-02' as LocalDate,
      txTime: '11:00',
      title: 'Electronics purchase',
    });

    const contact = await container.ledger.contactUseCases.createContact({ name: 'Arjun' });
    await container.ledger.debtUseCases.createDebt({
      contactId: contact.id,
      direction: 'LENDING',
      principalMinor: toMoneyMinorUnits(1_000_000), // ₹10,000 Lending Receivable (SBI becomes ₹80k)
      accountId: sbiBank.id,
      debtDate: '2026-04-03' as LocalDate,
    });
    await container.ledger.debtUseCases.createDebt({
      contactId: contact.id,
      direction: 'BORROWING',
      principalMinor: toMoneyMinorUnits(2_000_000), // ₹20,000 Borrowing Liability (SBI becomes ₹1,00,000)
      accountId: sbiBank.id,
      debtDate: '2026-04-04' as LocalDate,
    });

    // Add a Savings Goal ₹50,000 linked to SBI Bank -> must NOT add +₹50k double count (BR-FIN-017 / OD-P7-03)
    const goal = await container.ledger.goalUseCases.createGoal({
      name: 'Reserve Fund',
      targetMinor: toMoneyMinorUnits(5_000_000),
      linkedAccountId: sbiBank.id,
    });
    await container.ledger.goalUseCases.recordContribution({
      goalId: goal.id,
      direction: 'CONTRIBUTION',
      amountMinor: toMoneyMinorUnits(2_500_000),
      contributionDate: '2026-04-05' as LocalDate,
    });

    const baselineRes = await container.ledger.getNetWorthUseCase.execute();
    expect(baselineRes.activeGoalsCount).toBe(1);
    expect(baselineRes.balanceSheet.consolidatedAvailable).toBe(true);
    expect(baselineRes.balanceSheet.consolidatedAssetsMinor).toBe(11_500_000); // ₹1,15,000
    expect(baselineRes.balanceSheet.consolidatedLiabilitiesMinor).toBe(3_500_000); // ₹35,000
    expect(baselineRes.balanceSheet.consolidatedNetWorthMinor).toBe(8_000_000); // ₹80,000 (no +₹25k goal bloat)
    expect(cashWallet.id).toBeTruthy();

    // Multi-currency USD account without FX -> consolidatedAvailable MUST be false & never 1:1
    await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Chase USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(10_000), // $100
      iconName: 'bank',
      colorHex: '#2563EB',
    });

    const missingFxRes = await container.ledger.getNetWorthUseCase.execute();
    expect(missingFxRes.balanceSheet.consolidatedAvailable).toBe(false);
    expect(missingFxRes.balanceSheet.consolidatedNetWorthMinor).toBeNull();
    expect(missingFxRes.balanceSheet.missingFxPairs[0]).toMatchObject({ from: 'USD', to: 'INR' });
    expect(missingFxRes.balanceSheet.nativeByCurrency.map((b) => b.currencyCode)).toEqual([
      'INR',
      'USD',
    ]);

    // Add manual USD -> INR = 85.00 => +₹8,500 (850,000 minor) => Net Worth becomes ₹88,500 (8,850,000 minor)
    await container.ledger.fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      effectiveDate: '2026-04-10' as LocalDate,
      rateText: '85',
    });
    const convertedRes = await container.ledger.getNetWorthUseCase.execute();
    expect(convertedRes.balanceSheet.consolidatedAvailable).toBe(true);
    expect(convertedRes.balanceSheet.consolidatedNetWorthMinor).toBe(8_850_000);
  });

  it('renders NetWorthScreen cleanly', () => {
    const text = collectText(
      NetWorthScreen({
        navigation: { navigate: jest.fn(), goBack: jest.fn() } as any,
        route: { key: 'nw', name: 'NetWorth', params: undefined } as any,
      })
    );
    expect(text).toContain('Net Worth Balance Sheet');
    expect(text).toContain('Current Net Worth');
  });

  it('scales cross-decimal FX accurately via BigInt across JPY/INR/BHD, negatives, large values, and missing rates (DEF-001)', () => {
    const nowUtc = '2026-04-10T10:00:00.000Z' as UtcIsoTimestamp;
    const makeAccount = (
      id: string,
      currencyCode: string,
      balanceMinor: number,
      accountType: AccountRecord['accountType'] = 'BANK'
    ): AccountRecord => ({
      id,
      name: id,
      accountType,
      currencyCode,
      currencyMinorUnits: getCurrencyMinorUnitsDecimals(currencyCode),
      openingBalanceMinor: toMoneyMinorUnits(balanceMinor),
      currentBalanceMinor: toMoneyMinorUnits(balanceMinor),
      outstandingMinor: accountType === 'CREDIT_CARD' ? toMoneyMinorUnits(balanceMinor) : toMoneyMinorUnits(0),
      creditLimitMinor: null,
      statementDay: null,
      dueDay: null,
      institutionName: null,
      last4Digits: null,
      iconName: 'bank',
      colorHex: '#2563EB',
      isArchived: false,
      archivedAtUtc: null,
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
      makeRate('JPY', 'INR', '55', '100'), // 1 JPY = 0.55 INR
      makeRate('INR', 'JPY', '18182', '10000'), // 1 INR = 1.8182 JPY
      makeRate('BHD', 'INR', '2215', '10'), // 1 BHD = 221.5 INR
      makeRate('INR', 'BHD', '4515', '1000000'), // 1 INR = 0.004515 BHD
    ];

    // JPY (0 dec) -> INR (2 dec): ¥1,000 * 0.55 = ₹550.00 (55,000 paise, NOT 550 paise!)
    const jpyToInr = computeNetWorthBalanceSheet({
      accounts: [makeAccount('jpy-acc', 'JPY', 1000)],
      debts: [],
      reportingCurrencyCode: 'INR',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(jpyToInr.consolidatedNetWorthMinor).toBe(55_000);

    // INR (2 dec) -> JPY (0 dec): ₹100.00 (10,000 paise) * 1.8182 = ¥182 (exact 181.82 -> 182 half-up)
    const inrToJpy = computeNetWorthBalanceSheet({
      accounts: [makeAccount('inr-acc', 'INR', 10_000)],
      debts: [],
      reportingCurrencyCode: 'JPY',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(inrToJpy.consolidatedNetWorthMinor).toBe(182);

    // BHD (3 dec) -> INR (2 dec): 10.500 BHD (10,500 fils) * 221.5 = ₹2,325.75 (232,575 paise)
    const bhdToInr = computeNetWorthBalanceSheet({
      accounts: [makeAccount('bhd-acc', 'BHD', 10_500)],
      debts: [],
      reportingCurrencyCode: 'INR',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(bhdToInr.consolidatedNetWorthMinor).toBe(232_575);

    // INR (2 dec) -> BHD (3 dec): ₹1,000.00 (100,000 paise) * 0.004515 = 4.515 BHD (4,515 fils)
    const inrToBhd = computeNetWorthBalanceSheet({
      accounts: [makeAccount('inr-bhd', 'INR', 100_000)],
      debts: [],
      reportingCurrencyCode: 'BHD',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(inrToBhd.consolidatedNetWorthMinor).toBe(4_515);

    // Same-currency, negative bank balance (-¥1,000 JPY -> -₹550.00 = -55,000 paise), and large values
    const negativeAndLarge = computeNetWorthBalanceSheet({
      accounts: [
        makeAccount('inr-same', 'INR', 123_456),
        makeAccount('jpy-neg', 'JPY', -1000),
        makeAccount('bhd-large', 'BHD', 10_000_000), // 10,000.000 BHD * 221.5 = ₹2,215,000.00
      ],
      debts: [],
      reportingCurrencyCode: 'INR',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    const expectedLargeBhd = convertMinorUnitsByRate(
      toMoneyMinorUnits(10_000_000),
      3,
      2,
      { numerator: 2215n, denominator: 10n }
    );
    expect(expectedLargeBhd).toBe(221_500_000);
    expect(negativeAndLarge.consolidatedNetWorthMinor).toBe(123_456 - 55_000 + expectedLargeBhd);

    // Missing FX rate returns unavailable
    const missingRate = computeNetWorthBalanceSheet({
      accounts: [makeAccount('chf-acc', 'CHF', 10_000)],
      debts: [],
      reportingCurrencyCode: 'INR',
      fxRates: rates,
      referenceNowUtc: nowUtc,
    });
    expect(missingRate.consolidatedAvailable).toBe(false);
    expect(missingRate.consolidatedNetWorthMinor).toBeNull();
    expect(missingRate.missingFxPairs).toEqual([{ from: 'CHF', to: 'INR', reason: 'MISSING' }]);
  });
});
