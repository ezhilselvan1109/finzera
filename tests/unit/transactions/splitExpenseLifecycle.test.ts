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
  EMPTY_TRANSACTION_FILTER_SPEC,
} from '@features/transactions/domain/TransactionFilterPolicy';
import {
  evaluateSplitDraftRows,
  type SplitDraftRow,
  validateSplitExpenseItems,
} from '@features/transactions/domain/TransactionPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('TSK-0304-01: Split Expense Lifecycle & Invariants (TC-TRN-004, TC-FIN-004)', () => {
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
      openingMinor: toMoneyMinorUnits(500_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const usdCard = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'USD Card',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(0),
      creditLimitMinor: toMoneyMinorUnits(100_000),
      statementDay: 10,
      dueDay: 25,
      iconName: 'card',
      colorHex: '#7C3AED',
    });
    const [expenseTree, incomeTree, categories] = await Promise.all([
      container.ledger.categoryUseCases.listCategoryTree('EXPENSE'),
      container.ledger.categoryUseCases.listCategoryTree('INCOME'),
      container.ledger.categoryUseCases.listCategories({ includeArchived: true }),
    ]);
    const food = expenseTree[0].category;
    const shopping = expenseTree[1].category;
    const transport = expenseTree[2].category;
    const entertainment = expenseTree[3].category;
    const salary = incomeTree[0].category;
    const groceriesSub =
      expenseTree[0].children[0] ??
      (await container.ledger.categoryUseCases.createCategory({
        name: 'Organic Groceries',
        txType: 'EXPENSE',
        parentId: food.id,
        iconName: 'shopping',
        colorHex: '#10B981',
      }));
    return {
      container,
      sbi,
      usdCard,
      categories,
      food,
      shopping,
      transport,
      entertainment,
      salary,
      groceriesSub,
    };
  }

  it('validates UI split drafts and domain split invariants strictly', async () => {
    const { categories, food, shopping, salary, groceriesSub } = await bootSeededApp();
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const draftRows: SplitDraftRow[] = [
      { key: '1', categoryId: food.id, subcategoryId: '', amountText: '1400.00', note: 'Groceries' },
      { key: '2', categoryId: shopping.id, subcategoryId: '', amountText: '500.00', note: '' },
    ];
    const mismatch = evaluateSplitDraftRows({
      rows: draftRows,
      parentAmountMinor: toMoneyMinorUnits(200_000),
      currencyCode: 'INR',
      formatAmount: (m) => `₹${(m / 100).toFixed(2)}`,
    });
    expect(mismatch.remainingBig).toBe(10_000n);
    expect(mismatch.summaryError).toContain('Remaining unallocated');

    // Sum mismatch blocked in domain
    expect(() =>
      validateSplitExpenseItems({
        txType: 'EXPENSE',
        parentAmountMinor: toMoneyMinorUnits(200_000),
        items: [
          { categoryId: food.id, amountMinor: toMoneyMinorUnits(140_000) },
          { categoryId: shopping.id, amountMinor: toMoneyMinorUnits(50_000) },
        ],
        categoriesById: catMap,
      })
    ).toThrow(ValidationError);

    // Zero split amount rejected
    expect(() =>
      validateSplitExpenseItems({
        txType: 'EXPENSE',
        parentAmountMinor: toMoneyMinorUnits(100_000),
        items: [
          { categoryId: food.id, amountMinor: toMoneyMinorUnits(100_000) },
          { categoryId: shopping.id, amountMinor: toMoneyMinorUnits(0) },
        ],
        categoriesById: catMap,
      })
    ).toThrow(ValidationError);

    // Duplicate (categoryId, subcategoryId) rejected, while distinct subcategory under same parent allowed
    expect(() =>
      validateSplitExpenseItems({
        txType: 'EXPENSE',
        parentAmountMinor: toMoneyMinorUnits(100_000),
        items: [
          { categoryId: food.id, amountMinor: toMoneyMinorUnits(60_000) },
          { categoryId: food.id, amountMinor: toMoneyMinorUnits(40_000) },
        ],
        categoriesById: catMap,
      })
    ).toThrow(ValidationError);

    const distinctSub = validateSplitExpenseItems({
      txType: 'EXPENSE',
      parentAmountMinor: toMoneyMinorUnits(100_000),
      items: [
        { categoryId: food.id, subcategoryId: null, amountMinor: toMoneyMinorUnits(60_000) },
        { categoryId: food.id, subcategoryId: groceriesSub.id, amountMinor: toMoneyMinorUnits(40_000) },
      ],
      categoriesById: catMap,
    });
    expect(distinctSub).toHaveLength(2);

    // Income category cannot be used in expense split
    expect(() =>
      validateSplitExpenseItems({
        txType: 'EXPENSE',
        parentAmountMinor: toMoneyMinorUnits(100_000),
        items: [
          { categoryId: food.id, amountMinor: toMoneyMinorUnits(60_000) },
          { categoryId: salary.id, amountMinor: toMoneyMinorUnits(40_000) },
        ],
        categoriesById: catMap,
      })
    ).toThrow(ValidationError);
  });

  it('persists split rows atomically with OD-P5-01 NULL parent category, supports filter/search, edit/toggle-off, delete & undo', async () => {
    const { container, sbi, food, shopping, transport, entertainment } = await bootSeededApp();
    const { txUseCases, accountRepo, homeUseCase, categoryUseCases } = container.ledger;

    // 1. Create ₹1,000 split across 4 categories (Food 400, Transport 300, Shopping 200, Entertainment 100)
    const created = await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(100_000),
      accountId: sbi.id,
      isSplit: true,
      splits: [
        { categoryId: food.id, amountMinor: toMoneyMinorUnits(40_000), note: 'Lunch' },
        { categoryId: transport.id, amountMinor: toMoneyMinorUnits(30_000), note: 'Cab ride' },
        { categoryId: shopping.id, amountMinor: toMoneyMinorUnits(20_000) },
        { categoryId: entertainment.id, amountMinor: toMoneyMinorUnits(10_000), note: 'Cinema' },
      ],
      txDate: '2026-12-09' as LocalDate,
      txTime: '14:15',
      title: 'Mall Day',
    });

    expect(created.isSplit).toBe(true);
    expect(created.categoryId).toBeNull();
    expect(created.subcategoryId).toBeNull();
    expect(created.splits).toHaveLength(4);
    expect(created.splits.map((s) => s.amountMinor)).toEqual([40_000, 30_000, 20_000, 10_000]);

    // Account balance decremented once (500,000 - 100,000 = 400,000)
    const sbiAfterCreate = await accountRepo.getById(sbi.id);
    expect(sbiAfterCreate?.currentBalanceMinor).toBe(400_000);

    // Home dashboard totals match exact 100,000 expense without double-counting splits
    const home = await homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-12-09' as LocalDate,
    });
    expect(home.primaryBalanceBucket.netBalanceMinor).toBe(400_000);
    expect(home.primaryCashflow.expenseMinor).toBe(100_000);

    // Filter by Shopping & keyword search by split category/note finds split parent
    const byCat = await txUseCases.queryLedger({
      filterSpec: { ...EMPTY_TRANSACTION_FILTER_SPEC, categoryIds: [shopping.id] },
    });
    expect(byCat.items.map((i) => i.id)).toEqual([created.id]);

    const bySearch = await txUseCases.queryLedger({ searchQuery: 'Cinema' });
    expect(bySearch.items.map((i) => i.id)).toEqual([created.id]);

    // Archive Entertainment after creation -> blocked in new split, preserved on edit (BR-FIN-010)
    await categoryUseCases.archiveCategory(entertainment.id);
    await expect(
      txUseCases.createTransaction({
        txType: 'EXPENSE',
        amountMinor: toMoneyMinorUnits(50_000),
        accountId: sbi.id,
        isSplit: true,
        splits: [
          { categoryId: food.id, amountMinor: toMoneyMinorUnits(30_000) },
          { categoryId: entertainment.id, amountMinor: toMoneyMinorUnits(20_000) },
        ],
        txDate: '2026-12-09' as LocalDate,
        txTime: '15:00',
      })
    ).rejects.toThrow(DomainRuleError);

    // Edit split (retaining archived entertainment while adjusting amounts to total 120,000)
    const editedSplit = await txUseCases.updateTransaction(created.id, {
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(120_000),
      accountId: sbi.id,
      isSplit: true,
      splits: [
        { categoryId: food.id, amountMinor: toMoneyMinorUnits(100_000), note: 'Dinner' },
        { categoryId: entertainment.id, amountMinor: toMoneyMinorUnits(20_000), note: 'IMAX' },
      ],
      txDate: '2026-12-09' as LocalDate,
      txTime: '14:15',
      title: 'Mall Day Edited',
    });
    expect(editedSplit.splits).toHaveLength(2);
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(380_000);

    // Soft-delete + Undo restores exact splits & balance
    await txUseCases.softDeleteTransaction(created.id);
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(500_000);

    const undone = await txUseCases.restoreSoftDeletedTransaction(created.id);
    expect(undone.isSplit).toBe(true);
    expect(undone.splits).toHaveLength(2);
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(380_000);

    // Edit toggling Split OFF removes child transaction_splits rows cleanly
    const unSplit = await txUseCases.updateTransaction(created.id, {
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(90_000),
      accountId: sbi.id,
      categoryId: food.id,
      isSplit: false,
      txDate: '2026-12-09' as LocalDate,
      txTime: '14:15',
      title: 'Single Food Expense',
    });
    expect(unSplit.isSplit).toBe(false);
    expect(unSplit.categoryId).toBe(food.id);
    expect(unSplit.splits).toHaveLength(0);
    expect((await accountRepo.getById(sbi.id))?.currentBalanceMinor).toBe(410_000);

    const orphanCountRow = await conn.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM transaction_splits WHERE transaction_id = ?;`,
      [created.id]
    );
    expect(orphanCountRow?.cnt).toBe(0);
  });

  it('preserves immutable FX snapshot across split creation and non-monetary split edits (OD-016)', async () => {
    const { container, usdCard, food, shopping } = await bootSeededApp();
    const { txUseCases, accountRepo } = container.ledger;

    const fxSplit = await txUseCases.createTransaction({
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(2_000), // $20.00
      manualFxRateText: '85.00',
      accountId: usdCard.id,
      isSplit: true,
      splits: [
        { categoryId: food.id, amountMinor: toMoneyMinorUnits(1_200) },
        { categoryId: shopping.id, amountMinor: toMoneyMinorUnits(800) },
      ],
      txDate: '2026-12-09' as LocalDate,
      txTime: '11:00',
      title: 'NYC Split',
    });

    expect(fxSplit.currencyCode).toBe('USD');
    expect(fxSplit.fxSnapshot.convertedReportingMinor).toBe(170_000); // ₹1,700.00
    expect((await accountRepo.getById(usdCard.id))?.outstandingMinor).toBe(2_000);

    // Edit only split division (1500 + 500) -> snapshot remains locked at 85.00
    const editedSameTotal = await txUseCases.updateTransaction(fxSplit.id, {
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(2_000),
      accountId: usdCard.id,
      isSplit: true,
      splits: [
        { categoryId: food.id, amountMinor: toMoneyMinorUnits(1_500) },
        { categoryId: shopping.id, amountMinor: toMoneyMinorUnits(500) },
      ],
      txDate: '2026-12-09' as LocalDate,
      txTime: '11:00',
      title: 'NYC Split Rebalanced',
    });
    expect(editedSameTotal.fxSnapshot.convertedReportingMinor).toBe(170_000);
    expect(editedSameTotal.fxSnapshot.appliedFxNumerator).toBe(
      fxSplit.fxSnapshot.appliedFxNumerator
    );
  });
});
