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
import { ValidationError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  EMPTY_TRANSACTION_FILTER_SPEC,
  escapeSqlLikePattern,
  validateFilterSpec,
} from '@features/transactions/domain/TransactionFilterPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('Ledger Search & Multi-Criteria Filtering (TC-TRN-007, TC-SRC-001, TC-SRC-002)', () => {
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

  it('executes keyword search across title, notes, category, tag, account & amount with LIKE wildcard escaping (TC-SRC-001)', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    const { accountUseCases, categoryUseCases, tagUseCases, txUseCases } = container.ledger;
    await categoryUseCases.seedDefaultCategories();

    const sbi = await accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(5_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cash = await accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Travel Wallet',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(500_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });

    const expTree = await categoryUseCases.listCategoryTree('EXPENSE');
    const foodCat = expTree[0].category;
    const goaTag = await tagUseCases.createTag({ name: 'GoaTrip', colorHex: '#6D28D9' });

    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(245_050),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-12-08' as LocalDate,
      txTime: '19:00',
      title: '100% Organic Coffee',
      notes: 'airport_lounge snack',
      tagIds: [goaTag.id],
    });
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(12_000),
      accountId: cash.id,
      categoryId: foodCat.id,
      txDate: '2026-12-09' as LocalDate,
      txTime: '09:00',
      title: 'Metro Ticket',
      notes: 'commute pass',
    });

    expect(escapeSqlLikePattern('100%_off')).toBe('%100\\%\\_off%');

    // Title wildcard literal match (must match ONLY "100% Organic Coffee", NOT "Metro Ticket")
    const pctMatch = await txUseCases.queryLedger({ searchQuery: '100%' });
    expect(pctMatch.items).toHaveLength(1);
    expect(pctMatch.items[0].title).toBe('100% Organic Coffee');

    // Notes underscore literal match
    expect((await txUseCases.queryLedger({ searchQuery: 'airport_lounge' })).items).toHaveLength(1);

    // Tag match
    expect((await txUseCases.queryLedger({ searchQuery: 'GoaTrip' })).items).toHaveLength(1);

    // Account match
    expect((await txUseCases.queryLedger({ searchQuery: 'Travel Wallet' })).items).toHaveLength(1);

    // Major decimal amount match ("2450.50")
    const amtMatch = await txUseCases.queryLedger({ searchQuery: '2450.50' });
    expect(amtMatch.items).toHaveLength(1);
    expect(amtMatch.items[0].amountMinor).toBe(245_050);

    // Wildcard underscore does NOT falsely match unrelated titles
    expect((await txUseCases.queryLedger({ searchQuery: '_____%' })).items).toHaveLength(0);
  });

  it('combines multi-criteria filters, rejects invalid ranges, and preserves mixed-currency isolation (TC-SRC-002, TC-TRN-007)', async () => {
    expect(() =>
      validateFilterSpec({
        ...EMPTY_TRANSACTION_FILTER_SPEC,
        fromDate: '2026-12-10' as LocalDate,
        toDate: '2026-12-01' as LocalDate,
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateFilterSpec({
        ...EMPTY_TRANSACTION_FILTER_SPEC,
        minAmountMinor: toMoneyMinorUnits(500),
        maxAmountMinor: toMoneyMinorUnits(100),
      })
    ).toThrow(ValidationError);

    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    const { accountUseCases, categoryUseCases, tagUseCases, txUseCases } = container.ledger;
    await categoryUseCases.seedDefaultCategories();

    const sbi = await accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(2_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const usdWallet = await accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'USD Cash',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(50_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });

    const expTree = await categoryUseCases.listCategoryTree('EXPENSE');
    const incTree = await categoryUseCases.listCategoryTree('INCOME');
    const catFood = expTree[0].category;
    const catTransport = expTree[2].category;
    const catSalary = incTree[0].category;
    const workTag = await tagUseCases.createTag({ name: 'Work', colorHex: '#059669' });

    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(50_000),
      accountId: sbi.id,
      categoryId: catFood.id,
      txDate: '2026-12-05' as LocalDate,
      txTime: '13:00',
      title: 'Team Lunch',
      tagIds: [workTag.id],
    });
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(15_000),
      accountId: usdWallet.id,
      categoryId: catTransport.id,
      txDate: '2026-12-06' as LocalDate,
      txTime: '14:00',
      title: 'NYC Cab',
    });
    await txUseCases.createIncome({
      amountMinor: toPositiveMinorUnits(500_000),
      accountId: sbi.id,
      categoryId: catSalary.id,
      txDate: '2026-12-07' as LocalDate,
      txTime: '10:00',
      title: 'December Salary',
    });

    // Archive catFood and ensure archived category filtering still finds Team Lunch
    await categoryUseCases.archiveCategory(catFood.id);

    const compound = await txUseCases.queryLedger({
      filterSpec: {
        txTypes: ['EXPENSE'],
        fromDate: '2026-12-01' as LocalDate,
        toDate: '2026-12-10' as LocalDate,
        accountIds: [sbi.id],
        categoryIds: [catFood.id],
        tagIds: [workTag.id],
        minAmountMinor: toMoneyMinorUnits(40_000),
        maxAmountMinor: toMoneyMinorUnits(60_000),
        includeScheduledOnly: false,
      },
    });
    expect(compound.items).toHaveLength(1);
    expect(compound.items[0].title).toBe('Team Lunch');

    // Mixed currencies yield strictly separated KPI subtotals
    const allLedger = await txUseCases.queryLedger();
    expect(allLedger.cashflowByCurrency).toEqual([
      {
        currencyCode: 'INR',
        incomeMinor: 500_000,
        expenseMinor: 50_000,
        netSavingsMinor: 450_000,
      },
      {
        currencyCode: 'USD',
        incomeMinor: 0,
        expenseMinor: 15_000,
        netSavingsMinor: -15_000,
      },
    ]);
  });
});
