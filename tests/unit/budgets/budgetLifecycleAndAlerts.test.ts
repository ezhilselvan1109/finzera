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
  resolveBudgetPeriodWindow,
  stepBudgetReferenceDate,
} from '@features/budgets/domain/BudgetPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('TSK-0601-01 & TSK-0602-01: Budgets Lifecycle, Multi-Category/Split/FX Evaluation & Threshold Alerts', () => {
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

    const categories = await container.ledger.categoryUseCases.listCategories();
    const foodCat = categories.find((c) => c.txType === 'EXPENSE' && /food/i.test(c.name))!;
    const transportCat = categories.find(
      (c) => c.txType === 'EXPENSE' && /transport|travel/i.test(c.name)
    )!;
    const shoppingCat = categories.find(
      (c) => c.txType === 'EXPENSE' && /shopping/i.test(c.name)
    )!;
    const incomeCat = categories.find((c) => c.txType === 'INCOME')!;

    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(2_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cashWallet = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(500_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'US Checking',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(100_000),
      iconName: 'bank',
      colorHex: '#7C3AED',
    });

    return {
      container,
      foodCat,
      transportCat,
      shoppingCat,
      incomeCat,
      sbi,
      cashWallet,
      usdBank,
    };
  }

  it('tracks multi-category & overall budgets with split expenses, refunds, non-expense exclusion, and non-rollover resets', async () => {
    const { container, foodCat, transportCat, shoppingCat, incomeCat, sbi, cashWallet } =
      await bootSeededApp();
    const { budgetUseCases, txUseCases } = container.ledger;

    const foodTransportBudget = await budgetUseCases.createBudget({
      name: 'Food & Transit',
      limitMinor: toMoneyMinorUnits(10_000),
      periodType: 'MONTHLY',
      startDate: '2026-04-01' as LocalDate,
      categoryIds: [foodCat.id, transportCat.id],
      alert50: true,
      alert75: true,
      alert90: true,
      alert100: true,
    });
    const overallBudget = await budgetUseCases.createBudget({
      name: 'Monthly Overall',
      limitMinor: toMoneyMinorUnits(15_000),
      periodType: 'MONTHLY',
      startDate: '2026-04-01' as LocalDate,
      categoryIds: [],
    });

    // Normal expense in Food (3,000)
    await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(3_000),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-04-05' as LocalDate,
      txTime: '12:00',
      title: 'Lunch',
    });

    // Split expense: 4,000 Food + 2,000 Shopping (total 6,000)
    const splitExpense = await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(6_000),
      accountId: sbi.id,
      categoryId: null,
      isSplit: true,
      txDate: '2026-04-08' as LocalDate,
      txTime: '18:00',
      title: 'Supermarket',
      splits: [
        { categoryId: foodCat.id, amountMinor: toMoneyMinorUnits(4_000) },
        { categoryId: shoppingCat.id, amountMinor: toMoneyMinorUnits(2_000) },
      ],
    });

    // Partial category-specific refund of 1,000 against Food on the 6,000 split
    await txUseCases.createExpenseRefund({
      parentTransactionId: splitExpense.id,
      amountMinor: toMoneyMinorUnits(1_000),
      accountId: sbi.id,
      targetCategoryId: foodCat.id,
      txDate: '2026-04-09' as LocalDate,
      txTime: '10:00',
      notes: 'Returned food item',
    });

    // Separate split expense 100% refunded with Full Receipt Refund (net 0 impact)
    const fullRefundSplit = await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(1_500),
      accountId: sbi.id,
      categoryId: null,
      isSplit: true,
      txDate: '2026-04-09' as LocalDate,
      txTime: '12:00',
      title: 'Full return basket',
      splits: [
        { categoryId: foodCat.id, amountMinor: toMoneyMinorUnits(1_000) },
        { categoryId: shoppingCat.id, amountMinor: toMoneyMinorUnits(500) },
      ],
    });
    await txUseCases.createExpenseRefund({
      parentTransactionId: fullRefundSplit.id,
      amountMinor: toMoneyMinorUnits(1_500),
      accountId: sbi.id,
      isFullReceiptRefund: true,
      txDate: '2026-04-10' as LocalDate,
      txTime: '09:00',
      notes: 'Full return',
    });

    // Excluded items: Income, Transfer, Adjustment, and prior-month expense (non-rollover)
    await txUseCases.createTransaction({
      txType: 'INCOME',
      amountMinor: toMoneyMinorUnits(50_000),
      accountId: sbi.id,
      categoryId: incomeCat.id,
      txDate: '2026-04-02' as LocalDate,
      txTime: '09:00',
      title: 'Salary',
    });
    await txUseCases.createTransfer({
      amountMinor: toMoneyMinorUnits(2_500),
      accountId: sbi.id,
      toAccountId: cashWallet.id,
      txDate: '2026-04-03' as LocalDate,
      txTime: '11:00',
      title: 'ATM',
    });
    await txUseCases.recordAccountBalanceAdjustment({
      accountId: cashWallet.id,
      targetBalanceMinor: toMoneyMinorUnits(495_000),
      txDate: '2026-04-04' as LocalDate,
      txTime: '15:00',
      notes: 'Cash count',
    });
    await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(4_000),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-03-25' as LocalDate,
      txTime: '14:00',
      title: 'Last month dinner',
    });

    const aprilSummaries = await budgetUseCases.listUtilizationSummaries({
      referenceDate: '2026-04-15' as LocalDate,
    });
    const ftSummary = aprilSummaries.find((s) => s.budget.id === foodTransportBudget.id)!;
    const allSummary = aprilSummaries.find((s) => s.budget.id === overallBudget.id)!;

    // Food+Transit: 3,000 + 4,000 - 1,000 = 6,000 -> 60% of 10,000
    expect(ftSummary.spentMinor).toBe(toMoneyMinorUnits(6_000));
    expect(ftSummary.remainingMinor).toBe(toMoneyMinorUnits(4_000));
    expect(ftSummary.overBudgetMinor).toBe(toMoneyMinorUnits(0));
    expect(ftSummary.utilizationPct).toBe(60);
    expect(ftSummary.tone).toBe('safe');

    // Overall: 3,000 + 6,000 - 1,000 + 1,500 - 1,500 = 8,000 -> 53% of 15,000 (roundHalfUp 53.33%)
    expect(allSummary.spentMinor).toBe(toMoneyMinorUnits(8_000));
    expect(allSummary.utilizationPct).toBe(53);

    // Next month resets completely (OD-013 non-rollover)
    const maySummaries = await budgetUseCases.listUtilizationSummaries({
      referenceDate: '2026-05-05' as LocalDate,
    });
    expect(maySummaries.find((s) => s.budget.id === foodTransportBudget.id)!.spentMinor).toBe(0);
    expect(maySummaries.find((s) => s.budget.id === overallBudget.id)!.spentMinor).toBe(0);

    // Budget details resolves matching transactions & triggered thresholds
    const details = await budgetUseCases.getBudgetDetails(
      foodTransportBudget.id,
      '2026-04-15' as LocalDate
    );
    expect(details.matchingTransactions).toHaveLength(5); // 3 expenses + 2 refunds
    expect(details.triggeredThresholds).toEqual([50]);
  });

  it('handles WEEKLY, CUSTOM, and shifted MONTHLY periods accurately including period stepping', async () => {
    const { container, foodCat } = await bootSeededApp();
    const { budgetUseCases } = container.ledger;

    // Set month start to 15th and week start to MON
    await container.platform.settingsRepo.setSettingJson('regional_preferences_v1', {
      reportingCurrencyCode: 'INR',
      firstDayOfMonth: 15,
      weekStartsOn: 'MON',
    });

    const monthly = await budgetUseCases.createBudget({
      name: 'Shifted Month',
      limitMinor: toMoneyMinorUnits(5_000),
      periodType: 'MONTHLY',
      startDate: '2026-04-01' as LocalDate,
      categoryIds: [foodCat.id],
    });
    const custom = await budgetUseCases.createBudget({
      name: 'Trip',
      limitMinor: toMoneyMinorUnits(12_000),
      periodType: 'CUSTOM',
      startDate: '2026-04-10' as LocalDate,
      endDate: '2026-04-20' as LocalDate,
      categoryIds: [],
    });

    const monthlyWinBefore = resolveBudgetPeriodWindow(monthly, '2026-04-10' as LocalDate, 'MON', 15);
    expect(monthlyWinBefore.startDate).toBe('2026-03-15');
    expect(monthlyWinBefore.endDate).toBe('2026-04-14');

    const monthlyWinAfter = resolveBudgetPeriodWindow(monthly, '2026-04-15' as LocalDate, 'MON', 15);
    expect(monthlyWinAfter.startDate).toBe('2026-04-15');
    expect(monthlyWinAfter.endDate).toBe('2026-05-14');

    const customWin = resolveBudgetPeriodWindow(custom, '2026-04-15' as LocalDate, 'MON', 15);
    expect(customWin.startDate).toBe('2026-04-10');
    expect(customWin.endDate).toBe('2026-04-20');

    expect(stepBudgetReferenceDate('WEEKLY', '2026-04-15' as LocalDate, 1)).toBe('2026-04-22');
    expect(stepBudgetReferenceDate('YEARLY', '2026-04-15' as LocalDate, -1)).toBe('2025-04-15');

    // Invalid custom range rejected
    await expect(
      budgetUseCases.createBudget({
        name: 'Bad Custom',
        limitMinor: toMoneyMinorUnits(1_000),
        periodType: 'CUSTOM',
        startDate: '2026-04-20' as LocalDate,
        endDate: '2026-04-10' as LocalDate,
        categoryIds: [],
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('converts foreign-currency expenses using persisted FX snapshot and flags unavailable FX cleanly', async () => {
    const { container, foodCat, usdBank, sbi } = await bootSeededApp();
    const { budgetUseCases, txUseCases } = container.ledger;

    await container.ledger.fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateText: '85',
      effectiveDate: '2026-04-05' as LocalDate,
    });

    const budget = await budgetUseCases.createBudget({
      name: 'Global Food',
      limitMinor: toMoneyMinorUnits(1_000_000), // ₹10,000.00
      periodType: 'MONTHLY',
      startDate: '2026-04-01' as LocalDate,
      categoryIds: [foodCat.id],
    });

    // $100.00 USD (10,000 cents) * 85 = 850,000 INR paise (₹8,500.00)
    await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(10_000), // $100.00
      accountId: usdBank.id,
      categoryId: foodCat.id,
      txDate: '2026-04-05' as LocalDate,
      txTime: '09:00',
      title: 'US Groceries',
    });
    // 5,000 INR paise (₹50.00) -> total 855,000 INR paise (85.5% -> half-up 86%)
    await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(5_000),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-04-06' as LocalDate,
      txTime: '12:00',
      title: 'Local Lunch',
    });

    const details = await budgetUseCases.getBudgetDetails(budget.id, '2026-04-10' as LocalDate);
    expect(details.summary.fxUnavailable).toBe(false);
    expect(details.summary.spentMinor).toBe(toMoneyMinorUnits(855_000));
    expect(details.summary.utilizationPct).toBe(86);
    expect(details.summary.nativeSubtotals).toEqual([
      { currencyCode: 'INR', spentMinor: toMoneyMinorUnits(5_000) },
      { currencyCode: 'USD', spentMinor: toMoneyMinorUnits(10_000) },
    ]);

    // Now switch reporting currency to EUR (no EUR rates cached) -> FX unavailable, never 1:1
    await container.platform.settingsRepo.setSettingJson('regional_preferences_v1', {
      reportingCurrencyCode: 'EUR',
      firstDayOfMonth: 1,
      weekStartsOn: 'MON',
    });
    const unavailable = await budgetUseCases.getBudgetDetails(budget.id, '2026-04-10' as LocalDate);
    expect(unavailable.summary.fxUnavailable).toBe(true);
    expect(unavailable.summary.spentMinor).toBeNull();
    expect(unavailable.summary.missingFxPairs).toContain('INR/EUR (2026-04-06)');
    expect(unavailable.summary.nativeSubtotals).toHaveLength(2);
  });

  it('emits deduplicated threshold alerts (50/75/90/100%), handles refund re-cross, and computes over-budget accurately', async () => {
    const { container, foodCat, sbi } = await bootSeededApp();
    const { budgetUseCases, txUseCases, notificationRepo } = container.ledger;

    const budget = await budgetUseCases.createBudget({
      name: 'Dining Cap',
      limitMinor: toMoneyMinorUnits(10_000),
      periodType: 'MONTHLY',
      startDate: '2026-04-01' as LocalDate,
      categoryIds: [foodCat.id],
      alert50: true,
      alert75: true,
      alert90: true,
      alert100: true,
    });

    // Expense 1: 5,200 (52%) -> triggers 50%
    await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(5_200),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-04-02' as LocalDate,
      txTime: '13:00',
      title: 'Brunch',
    });

    // Expense 2: 2,600 -> total 7,800 (78%) -> triggers 75%
    const secondExp = await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(2_600),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-04-03' as LocalDate,
      txTime: '19:00',
      title: 'Dinner',
    });

    // Refund 1,000 -> total 6,800 (68%, drops below 75%)
    await txUseCases.createExpenseRefund({
      parentTransactionId: secondExp.id,
      amountMinor: toMoneyMinorUnits(1_000),
      accountId: sbi.id,
      targetCategoryId: foodCat.id,
      txDate: '2026-04-04' as LocalDate,
      txTime: '11:00',
      notes: 'Overcharge refund',
    });

    // Re-cross 75%: Expense 3 = 1,100 -> total 7,900 (79%) -> 75% MUST NOT duplicate
    await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(1_100),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-04-05' as LocalDate,
      txTime: '14:00',
      title: 'Snacks',
    });

    // Cross 90% and 100%+ -> Expense 4 = 3,600 -> total 11,500 (115% over budget by 1,500)
    await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(3_600),
      accountId: sbi.id,
      categoryId: foodCat.id,
      txDate: '2026-04-06' as LocalDate,
      txTime: '20:00',
      title: 'Party',
    });

    // Explicit redundant evaluation must still produce zero duplicates
    await budgetUseCases.evaluateThresholds({ referenceDate: '2026-04-06' as LocalDate });

    const notifications = await notificationRepo.listAll();
    const dedupKeys = notifications.map((n) => n.dedupKey);
    expect(dedupKeys).toContain(`BUDGET:${budget.id}:M:2026-04-01:50`);
    expect(dedupKeys).toContain(`BUDGET:${budget.id}:M:2026-04-01:75`);
    expect(dedupKeys).toContain(`BUDGET:${budget.id}:M:2026-04-01:100`);
    expect(
      notifications.filter((n) => n.dedupKey === `BUDGET:${budget.id}:M:2026-04-01:75`)
    ).toHaveLength(1);

    const finalDetails = await budgetUseCases.getBudgetDetails(budget.id, '2026-04-06' as LocalDate);
    expect(finalDetails.summary.spentMinor).toBe(toMoneyMinorUnits(11_500));
    expect(finalDetails.summary.remainingMinor).toBe(0);
    expect(finalDetails.summary.overBudgetMinor).toBe(toMoneyMinorUnits(1_500));
    expect(finalDetails.summary.utilizationPct).toBe(115);
    expect(finalDetails.summary.tone).toBe('danger');

    // Archive and delete lifecycle
    await budgetUseCases.setBudgetArchived(budget.id, true);
    expect(await budgetUseCases.listBudgets({ includeArchived: false })).toHaveLength(0);
    expect(await budgetUseCases.listBudgets({ includeArchived: true })).toHaveLength(1);
    await budgetUseCases.deleteBudget(budget.id);
    await expect(
      budgetUseCases.getBudgetDetails(budget.id, '2026-04-06' as LocalDate)
    ).rejects.toBeInstanceOf(DomainRuleError);
  });
});
