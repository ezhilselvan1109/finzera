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
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('TSK-0306-01: Expense Refunds, Split Refunds, Parent Lock & Immutable FX (TC-TRN-006, TC-FIN-006)', () => {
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
      openingMinor: toMoneyMinorUnits(1_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const hdfcCard = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Card',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(0),
      creditLimitMinor: toMoneyMinorUnits(10_000_000),
      statementDay: 15,
      dueDay: 5,
      iconName: 'card',
      colorHex: '#6D28D9',
    });
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Chase USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(50_000),
      iconName: 'bank',
      colorHex: '#059669',
    });

    const expenseTree = await container.ledger.categoryUseCases.listCategoryTree('EXPENSE');
    const food = expenseTree[0].category;
    const shopping = expenseTree[1].category;
    const transport = expenseTree[2].category;

    return { container, sbi, hdfcCard, usdBank, food, shopping, transport };
  }

  it('handles partial/full refunds, rejects over-refund & cross-currency destination, and reconciles Expense KPI & TypeTab (TC-FIN-006, OD-P5-03/04)', async () => {
    const { container, sbi, hdfcCard, usdBank, shopping, food } = await bootSeededApp();
    const { txUseCases, accountRepo, accountUseCases } = container.ledger;

    // 1. Shopping ₹5,000 (500,000) expense on HDFC Card
    const purchase = await txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(500_000),
      accountId: hdfcCard.id,
      categoryId: shopping.id,
      txDate: '2026-12-08' as LocalDate,
      txTime: '12:00',
      title: 'Electronics Store',
    });
    expect((await accountRepo.getById(hdfcCard.id))?.outstandingMinor).toBe(500_000);

    // Reject refund before parent date & cross-currency destination
    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: purchase.id,
        amountMinor: toMoneyMinorUnits(50_000),
        accountId: hdfcCard.id,
        txDate: '2026-12-07' as LocalDate,
        txTime: '12:00',
      })
    ).rejects.toThrow(ValidationError);

    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: purchase.id,
        amountMinor: toMoneyMinorUnits(50_000),
        accountId: usdBank.id,
        txDate: '2026-12-09' as LocalDate,
        txTime: '12:00',
      })
    ).rejects.toThrow(ValidationError);

    // 2. Partial refund #1: ₹1,500 (150,000) back to HDFC Card
    const refund1 = await txUseCases.createExpenseRefund({
      parentTransactionId: purchase.id,
      amountMinor: toMoneyMinorUnits(150_000),
      accountId: hdfcCard.id,
      txDate: '2026-12-09' as LocalDate,
      txTime: '15:00',
      notes: 'Returned mouse',
    });
    expect(refund1.txType).toBe('REFUND');
    expect(refund1.parentTransactionId).toBe(purchase.id);
    expect(refund1.categoryId).toBe(shopping.id);
    expect((await accountRepo.getById(hdfcCard.id))?.outstandingMinor).toBe(350_000);

    // Over-refund ₹4,000 (> ₹3,500 remaining) must be rejected
    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: purchase.id,
        amountMinor: toMoneyMinorUnits(400_000),
        accountId: hdfcCard.id,
        txDate: '2026-12-09' as LocalDate,
        txTime: '16:00',
      })
    ).rejects.toThrow(DomainRuleError);

    // 3. Partial refund #2: ₹2,000 (200,000) credited to another active same-currency account (SBI Bank)
    const refund2 = await txUseCases.createExpenseRefund({
      parentTransactionId: purchase.id,
      amountMinor: toMoneyMinorUnits(200_000),
      accountId: sbi.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '10:00',
      notes: 'UPI cashback refund',
    });
    expect(refund2.accountId).toBe(sbi.id);
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(1_200_000);
    expect((await accountRepo.getById(hdfcCard.id))?.outstandingMinor).toBe(350_000);

    // Reject archived destination account
    const spare = await accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Temp Wallet',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(0),
      iconName: 'wallet',
      colorHex: '#10B981',
    });
    await accountUseCases.archiveAccount(spare.id);
    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: purchase.id,
        amountMinor: toMoneyMinorUnits(10_000),
        accountId: spare.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '11:00',
      })
    ).rejects.toThrow(DomainRuleError);

    // Reject refund against non-expense (another REFUND or Food check)
    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: refund1.id,
        amountMinor: toMoneyMinorUnits(10_000),
        accountId: hdfcCard.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '11:30',
      })
    ).rejects.toThrow(DomainRuleError);

    // Verify OD-P5-04: Expense TypeTab returns EXPENSE + REFUND rows; Income excludes REFUND
    const expenseTab = await txUseCases.queryLedger({ typeTab: 'EXPENSE' });
    expect(expenseTab.items.map((r) => r.txType)).toEqual(['REFUND', 'REFUND', 'EXPENSE']);
    expect(expenseTab.cashflowByCurrency[0].incomeMinor).toBe(0);
    expect(expenseTab.cashflowByCurrency[0].expenseMinor).toBe(150_000); // 500,000 - 150,000 - 200,000

    const incomeTab = await txUseCases.queryLedger({ typeTab: 'INCOME' });
    expect(incomeTab.items).toHaveLength(0);

    // 4. Parent locked while child refunds exist (OD-P5-03)
    await expect(
      txUseCases.updateTransaction(purchase.id, {
        txType: 'EXPENSE',
        amountMinor: toMoneyMinorUnits(400_000),
        accountId: hdfcCard.id,
        categoryId: food.id,
        txDate: '2026-12-08' as LocalDate,
        txTime: '12:00',
      })
    ).rejects.toThrow(DomainRuleError);
    await expect(txUseCases.softDeleteTransaction(purchase.id)).rejects.toThrow(DomainRuleError);

    // Direct edit on REFUND blocked, while Soft-Delete + Undo on REFUND succeeds atomically
    await expect(
      txUseCases.updateTransaction(refund2.id, {
        txType: 'EXPENSE',
        amountMinor: toMoneyMinorUnits(200_000),
        accountId: sbi.id,
        categoryId: shopping.id,
        txDate: '2026-12-10' as LocalDate,
        txTime: '10:00',
      })
    ).rejects.toThrow(DomainRuleError);

    await txUseCases.softDeleteTransaction(refund2.id);
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(1_000_000);

    // Undo restores refund2
    const restoredRefund2 = await txUseCases.restoreSoftDeletedTransaction(refund2.id);
    expect(restoredRefund2.deletedAtUtc).toBeNull();
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(1_200_000);

    // Remove both child refunds -> parent unlocks and can be deleted cleanly
    await txUseCases.softDeleteTransaction(refund1.id);
    await txUseCases.softDeleteTransaction(refund2.id);
    expect((await accountRepo.getById(hdfcCard.id))?.outstandingMinor).toBe(500_000);

    await txUseCases.softDeleteTransaction(purchase.id);
    expect((await accountRepo.getById(hdfcCard.id))?.outstandingMinor).toBe(0);

    // Attempting to undo refund after parent was deleted is safely rejected
    await expect(txUseCases.restoreSoftDeletedTransaction(refund1.id)).rejects.toThrow(
      DomainRuleError
    );
  });

  it('enforces OD-P5-02 split-parent refund category selection and Full Receipt Refund rule', async () => {
    const { container, sbi, food, shopping, transport } = await bootSeededApp();
    const { txUseCases } = container.ledger;

    const splitExpense = await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(100_000), // ₹1,000
      accountId: sbi.id,
      isSplit: true,
      splits: [
        { categoryId: food.id, amountMinor: toMoneyMinorUnits(60_000) },
        { categoryId: shopping.id, amountMinor: toMoneyMinorUnits(40_000) },
      ],
      txDate: '2026-12-09' as LocalDate,
      txTime: '18:00',
      title: 'Superstore',
    });

    // Reject missing target category & category not in parent splits
    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: splitExpense.id,
        amountMinor: toMoneyMinorUnits(20_000),
        accountId: sbi.id,
        txDate: '2026-12-09' as LocalDate,
        txTime: '19:00',
      })
    ).rejects.toThrow(ValidationError);

    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: splitExpense.id,
        amountMinor: toMoneyMinorUnits(20_000),
        accountId: sbi.id,
        targetCategoryId: transport.id,
        txDate: '2026-12-09' as LocalDate,
        txTime: '19:00',
      })
    ).rejects.toThrow(ValidationError);

    // Reject Full Receipt Refund when < 100% remaining
    await expect(
      txUseCases.createExpenseRefund({
        parentTransactionId: splitExpense.id,
        amountMinor: toMoneyMinorUnits(50_000),
        accountId: sbi.id,
        isFullReceiptRefund: true,
        txDate: '2026-12-09' as LocalDate,
        txTime: '19:00',
      })
    ).rejects.toThrow(ValidationError);

    // Partial refund targeting valid split row (Shopping) succeeds
    const partialSplitRefund = await txUseCases.createExpenseRefund({
      parentTransactionId: splitExpense.id,
      amountMinor: toMoneyMinorUnits(30_000),
      accountId: sbi.id,
      targetCategoryId: shopping.id,
      txDate: '2026-12-09' as LocalDate,
      txTime: '19:05',
    });
    expect(partialSplitRefund.categoryId).toBe(shopping.id);

    // 100% remaining refund (70,000) can use Full Receipt Refund (categoryId = NULL)
    const remainingFullRefund = await txUseCases.createExpenseRefund({
      parentTransactionId: splitExpense.id,
      amountMinor: toMoneyMinorUnits(70_000),
      accountId: sbi.id,
      isFullReceiptRefund: true,
      txDate: '2026-12-10' as LocalDate,
      txTime: '09:00',
    });
    expect(remainingFullRefund.categoryId).toBeNull();
    expect(remainingFullRefund.subcategoryId).toBeNull();

    const details = await txUseCases.getTransactionDetails(splitExpense.id);
    expect(details.totalRefundedMinor).toBe(100_000);
    expect(details.refundableRemainingMinor).toBe(0);
    expect(details.refunds).toHaveLength(2);
  });

  it('inherits parent immutable FX snapshot on refunds without recalculating to newer spot rates (OD-016)', async () => {
    const { container, usdBank, food } = await bootSeededApp();
    const { txUseCases, fxUseCases, homeUseCase } = container.ledger;

    // Expense $100.00 (10,000 minor) with explicit rate 1 USD = 85.00 INR => ₹8,500.00 (850,000)
    const usdExpense = await txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(10_000),
      manualFxRateText: '85.00',
      accountId: usdBank.id,
      categoryId: food.id,
      txDate: '2026-12-08' as LocalDate,
      txTime: '10:00',
      title: 'USD Booking',
    });
    expect(usdExpense.fxSnapshot.convertedReportingMinor).toBe(850_000);

    // Rate moves to 1 USD = 92.00 INR
    await fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateText: '92.00',
      effectiveDate: '2026-12-10' as LocalDate,
    });

    // Refund $40.00 + $60.00 -> must inherit 85.00 snapshot (340,000 + 510,000 = 850,000)
    const refundPart1 = await txUseCases.createExpenseRefund({
      parentTransactionId: usdExpense.id,
      amountMinor: toMoneyMinorUnits(4_000),
      accountId: usdBank.id,
      txDate: '2026-12-09' as LocalDate,
      txTime: '11:00',
    });
    const refundPart2 = await txUseCases.createExpenseRefund({
      parentTransactionId: usdExpense.id,
      amountMinor: toMoneyMinorUnits(6_000),
      accountId: usdBank.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '11:00',
    });

    expect(refundPart1.fxSnapshot.convertedReportingMinor).toBe(340_000);
    expect(refundPart2.fxSnapshot.convertedReportingMinor).toBe(510_000);
    expect(refundPart1.fxSnapshot.appliedFxNumerator).toBe(
      usdExpense.fxSnapshot.appliedFxNumerator
    );

    const home = await homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-12-10' as LocalDate,
    });
    // Consolidated Expense nets cleanly to 0 despite 85 -> 92 FX drift
    expect(home.primaryCashflow.expenseMinor).toBe(0);
    expect(home.primaryCashflow.incomeMinor).toBe(0);
  });
});
