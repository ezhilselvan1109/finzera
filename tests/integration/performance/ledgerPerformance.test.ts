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

describe('10,000-Row Core Ledger Performance Benchmark (TC-PERF-001)', () => {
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

  it('meets <=100ms ledger/search queries and <=150ms single write on 10,000 transactions (TC-PERF-001)', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    const { accountUseCases, categoryUseCases, txUseCases } = container.ledger;
    await categoryUseCases.seedDefaultCategories();

    const bank = await accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Perf Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(500_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const expCat = (await categoryUseCases.listCategoryTree('EXPENSE'))[0].category;

    // Seed 10,000 indexed transaction rows cleanly in 1 transaction setup
    await container.infra.txManager.runInTransaction(async (txConn) => {
      for (let i = 0; i < 10_000; i++) {
        const day = String((i % 28) + 1).padStart(2, '0');
        const month = String((i % 12) + 1).padStart(2, '0');
        const title = i === 9999 ? 'UniqueCoffeeNeedle' : `Expense Row ${i}`;
        await txConn.runAsync(
          `INSERT INTO transactions (
             id, tx_type, amount_minor, currency_code, account_id, category_id,
             tx_date, tx_time, title, created_at_utc, updated_at_utc
           ) VALUES (?, 'EXPENSE', ?, 'INR', ?, ?, ?, '12:00', ?, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');`,
          [
            `tx_perf_${i}`,
            1000 + (i % 500),
            bank.id,
            expCat.id,
            `2026-${month}-${day}`,
            title,
          ]
        );
      }
    });

    // 1. Ledger month query <= 100ms
    const t0 = performance.now();
    const ledgerRes = await txUseCases.queryLedger({
      startDate: '2026-12-01' as LocalDate,
      endDate: '2026-12-31' as LocalDate,
      limit: 100,
    });
    const ledgerMs = performance.now() - t0;
    expect(ledgerRes.items.length).toBeGreaterThan(0);
    expect(ledgerMs).toBeLessThanOrEqual(100);

    // 2. Keyword search <= 100ms
    const s0 = performance.now();
    const searchRes = await txUseCases.queryLedger({
      searchQuery: 'UniqueCoffeeNeedle',
    });
    const searchMs = performance.now() - s0;
    expect(searchRes.items).toHaveLength(1);
    expect(searchMs).toBeLessThanOrEqual(100);

    // 3. Single atomic Expense write <= 150ms
    const w0 = performance.now();
    await txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(5_000),
      accountId: bank.id,
      categoryId: expCat.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '14:30',
      title: 'Live benchmark write',
    });
    const writeMs = performance.now() - w0;
    expect(writeMs).toBeLessThanOrEqual(150);
  }, 30_000);
});
