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
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  assertValidCategoryHierarchy,
  buildCategoryTree,
  categoryFormSchema,
  type CategoryRecord,
} from '@features/categories/domain/CategoryPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

function makeCat(overrides: Partial<CategoryRecord> & Pick<CategoryRecord, 'id' | 'name' | 'txType'>): CategoryRecord {
  return {
    parentId: null,
    iconName: 'category',
    colorHex: '#6D28D9',
    sortOrder: 10,
    isSystem: false,
    isArchived: false,
    archivedAtUtc: null,
    createdAtUtc: '2026-12-09T00:00:00.000Z',
    updatedAtUtc: '2026-12-09T00:00:00.000Z',
    ...overrides,
  };
}

describe('Categories Policy, Seeding & Safe Archiving (TC-CAT-001, TC-CAT-002, TC-FIN-010)', () => {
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

  it('enforces pure 2-level hierarchy, type parity, and Zod validation rules (TC-CAT-001)', () => {
    const expRoot = makeCat({ id: 'exp_1', name: 'Food', txType: 'EXPENSE' });
    const expChild = makeCat({ id: 'exp_2', parentId: 'exp_1', name: 'Coffee', txType: 'EXPENSE' });
    const incRoot = makeCat({ id: 'inc_1', name: 'Salary', txType: 'INCOME' });
    const archivedRoot = makeCat({ id: 'exp_arch', name: 'Old', txType: 'EXPENSE', isArchived: true });
    const list = [expRoot, expChild, incRoot, archivedRoot];

    expect(() =>
      assertValidCategoryHierarchy({
        parentId: 'exp_1',
        txType: 'EXPENSE',
        existingCategories: list,
      })
    ).not.toThrow();

    expect(() =>
      assertValidCategoryHierarchy({
        parentId: 'exp_2',
        txType: 'EXPENSE',
        existingCategories: list,
      })
    ).toThrow(/2 levels/i);

    expect(() =>
      assertValidCategoryHierarchy({
        parentId: 'inc_1',
        txType: 'EXPENSE',
        existingCategories: list,
      })
    ).toThrow(/match its parent type/i);

    expect(() =>
      assertValidCategoryHierarchy({
        categoryId: 'exp_1',
        parentId: 'exp_1',
        txType: 'EXPENSE',
        existingCategories: list,
      })
    ).toThrow(/circular/i);

    expect(() =>
      assertValidCategoryHierarchy({
        categoryId: 'exp_1',
        parentId: 'exp_other',
        txType: 'EXPENSE',
        existingCategories: [expRoot, expChild, makeCat({ id: 'exp_other', name: 'Travel', txType: 'EXPENSE' })],
      })
    ).toThrow(/existing subcategories/i);

    expect(() =>
      assertValidCategoryHierarchy({
        parentId: 'exp_arch',
        txType: 'EXPENSE',
        existingCategories: list,
      })
    ).toThrow(/archived parent/i);

    expect(
      categoryFormSchema.safeParse({
        name: '  ',
        txType: 'EXPENSE',
        parentId: null,
        iconName: 'coffee',
        colorHex: '#6D28D9',
      }).success
    ).toBe(false);

    const tree = buildCategoryTree(list, { txType: 'EXPENSE', includeArchived: false });
    expect(tree).toHaveLength(1);
    expect(tree[0].children.map((c) => c.id)).toEqual(['exp_2']);
  });

  it('seeds starter categories idempotently and supports Expense/Income CRUD + duplicate protection (TC-CAT-001)', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: '',
      cacheDirectoryUri: '',
    });

    const firstSeed = await container.ledger.categoryUseCases.seedDefaultCategories();
    expect(firstSeed.insertedCount).toBeGreaterThan(15);

    const secondSeed = await container.ledger.categoryUseCases.seedDefaultCategories();
    expect(secondSeed.insertedCount).toBe(0);

    const expenseTree = await container.ledger.categoryUseCases.listCategoryTree('EXPENSE');
    const incomeTree = await container.ledger.categoryUseCases.listCategoryTree('INCOME');
    expect(expenseTree.length).toBeGreaterThanOrEqual(8);
    expect(incomeTree.length).toBeGreaterThanOrEqual(4);

    const parent = await container.ledger.categoryUseCases.createCategory({
      name: 'Subscriptions',
      txType: 'EXPENSE',
      parentId: null,
      iconName: 'repeat',
      colorHex: '#6D28D9',
    });
    const child = await container.ledger.categoryUseCases.createCategory({
      name: 'Cloud Storage',
      txType: 'EXPENSE',
      parentId: parent.id,
      iconName: 'database',
      colorHex: '#6D28D9',
    });
    expect(child.parentId).toBe(parent.id);

    await expect(
      container.ledger.categoryUseCases.createCategory({
        name: '  subscriptions ',
        txType: 'EXPENSE',
        parentId: null,
        iconName: 'repeat',
        colorHex: '#6D28D9',
      })
    ).rejects.toThrow(/already exists/i);
  });

  it('archives referenced categories safely preserving historical SQL references and supports undo (TC-CAT-002, TC-FIN-010)', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: '',
      cacheDirectoryUri: '',
    });

    const acc = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Primary Checking',
      currencyCode: 'INR',
      openingMinor: 100000 as never,
      iconName: 'bank',
      colorHex: '#1D4ED8',
    });

    const cat = await container.ledger.categoryUseCases.createCategory({
      name: 'Legacy Utilities',
      txType: 'EXPENSE',
      parentId: null,
      iconName: 'zap',
      colorHex: '#D97706',
    });

    const now = '2026-12-09T10:00:00.000Z';
    await conn.runAsync(
      `INSERT INTO transactions (id, tx_type, amount_minor, currency_code, account_id, category_id, tx_date, tx_time, created_at_utc, updated_at_utc)
       VALUES ('tx_hist_1', 'EXPENSE', 25000, 'INR', ?, ?, '2026-12-01', '09:30', ?, ?);`,
      [acc.id, cat.id, now, now]
    );

    // Hard deletion must fail closed when historical references exist (BR-FIN-010).
    await expect(container.ledger.categoryUseCases.deleteUnusedCategory(cat.id)).rejects.toThrow(
      /historical financial records/i
    );

    const archiveRes = await container.ledger.categoryUseCases.archiveCategory(cat.id);
    expect(archiveRes.archivedIds).toEqual([cat.id]);

    // Excluded from active picker tree:
    const pickerTree = await container.ledger.categoryUseCases.listActivePickerTree('EXPENSE');
    expect(pickerTree.some((node) => node.category.id === cat.id)).toBe(false);

    // Historical JOIN query continues resolving archived category cleanly:
    const joined = await conn.getFirstAsync<{ tx_id: string; category_name: string; is_archived: number }>(
      `SELECT t.id AS tx_id, c.name AS category_name, c.is_archived AS is_archived
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.id = 'tx_hist_1';`
    );
    expect(joined).toEqual({
      tx_id: 'tx_hist_1',
      category_name: 'Legacy Utilities',
      is_archived: 1,
    });

    // Undo restores category back to active pickers:
    await container.ledger.categoryUseCases.unarchiveCategories(archiveRes.archivedIds);
    const restoredPicker = await container.ledger.categoryUseCases.listActivePickerTree('EXPENSE');
    expect(restoredPicker.some((node) => node.category.id === cat.id)).toBe(true);
  });
});
