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
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));

import { initializeAppContainer, resetAppContainerForTests } from '@app/container';
import type { LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits, toPositiveMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('Home Dashboard Snapshot, OD-012 Balance & Multi-Currency Isolation (TC-HOM-001, 002, 004, TC-FIN-014)', () => {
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

  it('computes exact OD-012 Net Cash/Card Balance, Today/Week/Month/Year cashflow & recent 5, keeping foreign currencies isolated', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    const { accountUseCases, categoryUseCases, txUseCases, homeUseCase } = container.ledger;
    await categoryUseCases.seedDefaultCategories();

    const bank = await accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(1_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const wallet = await accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(200_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const card = await accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'Axis Card',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(50_000),
      creditLimitMinor: toMoneyMinorUnits(500_000),
      iconName: 'card',
      colorHex: '#6D28D9',
    });

    const expCat = (await categoryUseCases.listCategoryTree('EXPENSE'))[0].category;
    const incCat = (await categoryUseCases.listCategoryTree('INCOME'))[0].category;

    // Post 6 INR tx across Today/Week/Month/Year + 1 Transfer (excluded from cashflow!)
    await txUseCases.createIncome({
      amountMinor: toPositiveMinorUnits(300_000),
      accountId: bank.id,
      categoryId: incCat.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '09:00',
      title: 'Today Income',
    });
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(25_000),
      accountId: wallet.id,
      categoryId: expCat.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '10:00',
      title: 'Today Expense',
    });
    await txUseCases.createTransfer({
      amountMinor: toPositiveMinorUnits(10_000),
      accountId: bank.id,
      toAccountId: card.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '11:00',
      title: 'Card Pay',
    });
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(40_000),
      accountId: bank.id,
      categoryId: expCat.id,
      txDate: '2026-12-08' as LocalDate,
      txTime: '12:00',
      title: 'Week Expense',
    });
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(60_000),
      accountId: bank.id,
      categoryId: expCat.id,
      txDate: '2026-12-01' as LocalDate,
      txTime: '12:00',
      title: 'Month Expense',
    });
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(80_000),
      accountId: bank.id,
      categoryId: expCat.id,
      txDate: '2026-06-15' as LocalDate,
      txTime: '12:00',
      title: 'Year Expense',
    });

    // Today snapshot
    const todaySnap = await homeUseCase.getSnapshot({
      period: 'TODAY',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-12-10' as LocalDate,
    });
    // Bank = 1,000,000 + 300,000 - 10,000 - 40,000 - 60,000 - 80,000 = 1,110,000
    // Wallet = 200,000 - 25,000 = 175,000 => Liquid = 1,285,000
    // Card outstanding = 50,000 - 10,000 = 40,000
    // Net Balance (OD-012) = 1,285,000 - 40,000 = 1,245,000
    expect(todaySnap.balanceFxUnavailable).toBe(false);
    expect(todaySnap.primaryBalanceBucket.liquidAssetsMinor).toBe(1_285_000);
    expect(todaySnap.primaryBalanceBucket.cardOutstandingMinor).toBe(40_000);
    expect(todaySnap.primaryBalanceBucket.netBalanceMinor).toBe(1_245_000);
    expect(todaySnap.primaryCashflow).toEqual({
      currencyCode: 'INR',
      incomeMinor: 300_000,
      expenseMinor: 25_000,
      netSavingsMinor: 275_000,
    });
    // Recent 5 cap
    expect(todaySnap.recentTransactions).toHaveLength(5);

    // Month vs Year period bounds
    const monthSnap = await homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-12-10' as LocalDate,
    });
    expect(monthSnap.primaryCashflow.expenseMinor).toBe(125_000);

    const yearSnap = await homeUseCase.getSnapshot({
      period: 'YEAR',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-12-10' as LocalDate,
    });
    expect(yearSnap.primaryCashflow.expenseMinor).toBe(205_000);

    // Add USD wallet -> triggers separate multi-currency breakdown without fabricating FX (TC-FIN-014)
    await accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'USD Pouch',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(20_000),
      iconName: 'wallet',
      colorHex: '#0F766E',
    });

    const multiSnap = await homeUseCase.getSnapshot({
      period: 'TODAY',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-12-10' as LocalDate,
    });
    expect(multiSnap.balanceFxUnavailable).toBe(true);
    expect(multiSnap.balanceBuckets).toHaveLength(2);
    expect(multiSnap.primaryBalanceBucket.netBalanceMinor).toBe(1_245_000);
    expect(multiSnap.balanceBuckets.find((b) => b.currencyCode === 'USD')?.netBalanceMinor).toBe(
      20_000
    );
  });
});
