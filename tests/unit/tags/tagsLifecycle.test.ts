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
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('Tags CRUD, Multi-Tagging, Merge & Non-Destructive Delete (TC-TAG-001)', () => {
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

  it('creates, renames, merges, and deletes tags without deleting linked transactions (TC-TAG-001)', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: '',
      cacheDirectoryUri: '',
    });

    const trip = await container.ledger.tagUseCases.createTag({
      name: '#Trip2026',
      colorHex: '#6D28D9',
    });
    expect(trip.name).toBe('Trip2026');

    const work = await container.ledger.tagUseCases.createTag({
      name: 'WorkTravel',
      colorHex: '#2563EB',
    });

    await expect(
      container.ledger.tagUseCases.createTag({ name: 'trip2026', colorHex: '#6D28D9' })
    ).rejects.toThrow(/already exists/i);

    const acc = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash Wallet',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(200000),
      iconName: 'wallet',
      colorHex: '#047857',
    });
    const cat = await container.ledger.categoryUseCases.createCategory({
      name: 'Travel',
      txType: 'EXPENSE',
      parentId: null,
      iconName: 'globe',
      colorHex: '#0F766E',
    });

    const now = '2026-12-09T12:00:00.000Z';
    await conn.runAsync(
      `INSERT INTO transactions (id, tx_type, amount_minor, currency_code, account_id, category_id, tx_date, tx_time, created_at_utc, updated_at_utc)
       VALUES ('tx_tag_1', 'EXPENSE', 50000, 'INR', ?, ?, '2026-12-09', '12:00', ?, ?);`,
      [acc.id, cat.id, now, now]
    );

    await container.ledger.tagRepo.replaceTransactionTagsInConnection(conn, 'tx_tag_1', [
      trip.id,
      work.id,
    ]);

    const tagsBeforeMerge = await container.ledger.tagUseCases.listTags();
    expect(tagsBeforeMerge.every((t) => t.usageCount === 1)).toBe(true);

    // Merge work into trip -> transaction keeps 1 link to trip cleanly
    await container.ledger.tagUseCases.mergeTags(work.id, trip.id);
    const renamed = await container.ledger.tagUseCases.updateTag(trip.id, {
      name: 'GoaTrip',
      colorHex: '#6D28D9',
    });
    expect(renamed.name).toBe('GoaTrip');
    expect(renamed.usageCount).toBe(1);

    // Delete tag -> transaction_tags cleared, transaction preserved!
    await container.ledger.tagUseCases.deleteTag(trip.id);
    expect(await container.ledger.tagUseCases.listTags()).toHaveLength(0);

    const txRow = await conn.getFirstAsync<{ id: string }>(
      `SELECT id FROM transactions WHERE id = 'tx_tag_1';`
    );
    expect(txRow?.id).toBe('tx_tag_1');
  });
});
