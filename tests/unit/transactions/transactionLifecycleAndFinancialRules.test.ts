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
import {
  DomainRuleError,
  FxRateUnavailableError,
  ValidationError,
} from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  assertTransferEligibility,
  buildTransactionFormSchema,
  detectTransferConfirmations,
} from '@features/transactions/domain/TransactionPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('Transactions Lifecycle & Financial Business Rules (TC-TRN-001..003, 005, TC-FIN-001..003, 005, 010..012)', () => {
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

  async function bootSeededApp() {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(5_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cash = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash Wallet',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(1_000_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const hdfcCard = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Regalia',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(0),
      creditLimitMinor: toMoneyMinorUnits(10_000_000),
      statementDay: 15,
      dueDay: 5,
      iconName: 'card',
      colorHex: '#6D28D9',
    });
    const expenseTree = await container.ledger.categoryUseCases.listCategoryTree('EXPENSE');
    const incomeTree = await container.ledger.categoryUseCases.listCategoryTree('INCOME');
    const foodCat = expenseTree[0].category;
    const groceriesSub = expenseTree[0].children[0];
    const shoppingCat = expenseTree[1].category;
    const salaryCat = incomeTree[0].category;
    return {
      container,
      sbi,
      cash,
      hdfcCard,
      foodCat,
      groceriesSub,
      shoppingCat,
      salaryCat,
    };
  }

  it('validates transaction form Zod schema rules strictly (TC-FIN-001, TC-TRN-001)', () => {
    const schema = buildTransactionFormSchema('INR');
    expect(
      schema.safeParse({
        txType: 'EXPENSE',
        amountText: '0',
        accountId: 'a1',
        toAccountId: '',
        categoryId: 'c1',
        subcategoryId: '',
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:30',
        title: '',
        notes: '',
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        txType: 'TRANSFER',
        amountText: '500.00',
        accountId: 'a1',
        toAccountId: 'a1',
        categoryId: '',
        subcategoryId: '',
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:30',
        title: '',
        notes: '',
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        txType: 'EXPENSE',
        amountText: '2450.50',
        accountId: 'a1',
        toAccountId: '',
        categoryId: 'c1',
        subcategoryId: '',
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:30',
        title: 'Dinner',
        notes: '',
      }).success
    ).toBe(true);
  });

  it('records Bank/Wallet/Card Expenses, Income, and Credit Card Pay Now without double-counting (TC-TRN-001..003, TC-FIN-002, TC-FIN-003)', async () => {
    const { container, sbi, cash, hdfcCard, foodCat, groceriesSub, salaryCat } =
      await bootSeededApp();
    const { txUseCases, accountRepo, tagUseCases } = container.ledger;

    const tripTag = await tagUseCases.createTag({ name: 'Trip2026', colorHex: '#6D28D9' });

    // Credit Card Expense: 10,000.00 INR (1,000,000 minor) -> outstanding = 1,000,000; periodExpense = 1,000,000
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(1_000_000),
      accountId: hdfcCard.id,
      categoryId: foodCat.id,
      subcategoryId: groceriesSub.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '12:15',
      title: 'Supermarket Card',
      tagIds: [tripTag.id],
    });

    let reloadedCard = await accountRepo.getById(hdfcCard.id);
    expect(reloadedCard?.outstandingMinor).toBe(1_000_000);

    // Credit Card Bill Payment (Transfer SBI -> HDFC Regalia for 600,000 minor) -> BR-FIN-003
    await txUseCases.createTransfer({
      amountMinor: toPositiveMinorUnits(600_000),
      accountId: sbi.id,
      toAccountId: hdfcCard.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '14:00',
      title: 'Card Repayment',
    });

    const reloadedSbi = await accountRepo.getById(sbi.id);
    reloadedCard = await accountRepo.getById(hdfcCard.id);
    expect(reloadedSbi?.currentBalanceMinor).toBe(4_400_000);
    expect(reloadedCard?.outstandingMinor).toBe(400_000);

    // Bank -> Wallet Transfer (200,000 minor) -> BR-FIN-001
    await txUseCases.createTransfer({
      amountMinor: toPositiveMinorUnits(200_000),
      accountId: sbi.id,
      toAccountId: cash.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '15:00',
    });
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(4_200_000);
    expect((await accountRepo.getById(cash.id))?.currentBalanceMinor).toBe(1_200_000);

    // Bank Income (1,500,000 minor) -> TC-TRN-002
    await txUseCases.createIncome({
      amountMinor: toPositiveMinorUnits(1_500_000),
      accountId: sbi.id,
      categoryId: salaryCat.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '16:00',
      title: 'Freelance Payout',
    });
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(5_700_000);

    // Verify KPI totals exclude Transfers cleanly (BR-FIN-001 & BR-FIN-003)
    const ledger = await txUseCases.queryLedger();
    expect(ledger.items).toHaveLength(4);
    expect(ledger.cashflowByCurrency).toEqual([
      {
        currencyCode: 'INR',
        incomeMinor: 1_500_000,
        expenseMinor: 1_000_000,
        netSavingsMinor: 500_000,
      },
    ]);
  });

  it('enforces BR-FIN-016 card transfer confirmations, cross-currency guard, and step-2 rollback (TC-FIN-011, TC-FIN-012)', async () => {
    const { container, sbi, cash, hdfcCard } = await bootSeededApp();
    const { txUseCases, accountRepo, accountUseCases } = container.ledger;

    const usdBank = await accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Mercury USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(50_000),
      iconName: 'bank',
      colorHex: '#0F766E',
    });

    // Cross-currency transfer blocked until PHASE-04 FX engine (no silent 1:1)
    await expect(
      txUseCases.createTransfer({
        amountMinor: toPositiveMinorUnits(10_000),
        accountId: sbi.id,
        toAccountId: usdBank.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:00',
      })
    ).rejects.toThrow(FxRateUnavailableError);

    // Same-account transfer rejected
    await expect(
      txUseCases.createTransfer({
        amountMinor: toPositiveMinorUnits(10_000),
        accountId: sbi.id,
        toAccountId: sbi.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:00',
      })
    ).rejects.toThrow(ValidationError);

    // Card cash advance blocked without explicit confirmation (BR-FIN-016)
    expect(
      detectTransferConfirmations(hdfcCard, cash, toPositiveMinorUnits(5_000), (m, c) => `${c} ${m}`)
        .map((c) => c.kind)
    ).toEqual(['CASH_ADVANCE']);

    await expect(
      txUseCases.createTransfer({
        amountMinor: toPositiveMinorUnits(5_000),
        accountId: hdfcCard.id,
        toAccountId: cash.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:00',
      })
    ).rejects.toThrow(DomainRuleError);

    expect(() =>
      assertTransferEligibility({
        fromAccount: hdfcCard,
        toAccount: cash,
        amountMinor: toPositiveMinorUnits(5_000),
        confirmCashAdvance: true,
      })
    ).not.toThrow();

    // Card overpayment guard
    await expect(
      txUseCases.createTransfer({
        amountMinor: toPositiveMinorUnits(5_000),
        accountId: sbi.id,
        toAccountId: hdfcCard.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:00',
      })
    ).rejects.toThrow(DomainRuleError);

    // TC-FIN-011: Fail destination balance update inside TransactionManager -> full rollback
    const origApply = accountRepo.applyBalanceDeltasInConnection.bind(accountRepo);
    let calls = 0;
    jest
      .spyOn(accountRepo, 'applyBalanceDeltasInConnection')
      .mockImplementation(async (...args) => {
        calls += 1;
        if (calls === 2) {
          throw new Error('Injected SQLite step-2 failure');
        }
        return origApply(...args);
      });

    await expect(
      txUseCases.createTransfer({
        amountMinor: toPositiveMinorUnits(100_000),
        accountId: sbi.id,
        toAccountId: cash.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '11:00',
      })
    ).rejects.toThrow('Injected SQLite step-2 failure');

    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(5_000_000);
    expect((await accountRepo.getById(cash.id))?.currentBalanceMinor).toBe(1_000_000);
    expect((await txUseCases.queryLedger()).items).toHaveLength(0);
  });

  it('reverses exact balances across Edit, Soft-Delete, Undo, Archive retention, and blocks Debt-linked direct mutation (TC-TRN-005, TC-FIN-005, 010, 012)', async () => {
    const { container, sbi, cash, foodCat, shoppingCat } = await bootSeededApp();
    const { txUseCases, accountRepo, categoryUseCases } = container.ledger;

    // 1. Create Expense 245,000 on SBI Bank (5,000,000 -> 4,755,000)
    const exp = await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(245_000),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '09:30',
      title: 'Brunch',
    });
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(4_755_000);

    // 2. Edit amount (300,000), account (Cash Wallet), and category (Shopping) -> BR-FIN-009
    const edited = await txUseCases.updateTransaction(exp.id, {
      txType: 'EXPENSE',
      amountMinor: toPositiveMinorUnits(300_000),
      accountId: cash.id,
      categoryId: shoppingCat.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '09:45',
      title: 'Groceries & Gifts',
    });
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(5_000_000);
    expect((await accountRepo.getById(cash.id))?.currentBalanceMinor).toBe(700_000);

    // Archive Shopping after transaction -> historical lookup retains category name & isArchived flag (BR-FIN-010)
    await categoryUseCases.archiveCategory(shoppingCat.id);
    const archivedDetails = await txUseCases.getTransactionDetails(edited.id);
    expect(archivedDetails.transaction?.categoryName).toBe(shoppingCat.name);
    expect(archivedDetails.transaction?.categoryIsArchived).toBe(true);

    // 3. Soft-delete edited tx -> Cash Wallet restores cleanly to 1,000,000; Undo brings back 700,000
    await txUseCases.softDeleteTransaction(edited.id);
    expect((await accountRepo.getById(cash.id))?.currentBalanceMinor).toBe(1_000_000);
    expect((await txUseCases.queryLedger()).items).toHaveLength(0);

    await txUseCases.restoreSoftDeletedTransaction(edited.id);
    expect((await accountRepo.getById(cash.id))?.currentBalanceMinor).toBe(700_000);
    expect((await txUseCases.queryLedger()).items).toHaveLength(1);

    // Second restore fails closed so Undo never double-debits
    await expect(txUseCases.restoreSoftDeletedTransaction(edited.id)).rejects.toThrow(
      DomainRuleError
    );

    // 4. Debt-linked tx protection (BR-FIN-015 / TC-FIN-012)
    await conn.runAsync(
      `INSERT INTO transactions (
         id, tx_type, amount_minor, currency_code, account_id, tx_date, tx_time, created_at_utc, updated_at_utc
       ) VALUES ('tx_debt_guard_1', 'DEBT_REPAY_IN', 50000, 'INR', ?, '2026-12-10', '12:00', '2026-12-10T12:00:00.000Z', '2026-12-10T12:00:00.000Z');`,
      [sbi.id]
    );
    await expect(txUseCases.softDeleteTransaction('tx_debt_guard_1')).rejects.toThrow(
      'Debt-linked transactions cannot be edited or deleted directly.'
    );
  });
});
