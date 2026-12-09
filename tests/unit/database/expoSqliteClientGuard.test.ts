import { EncryptionKeyError, StorageError } from '@core/errors/AppError';
import {
  DATABASE_KEY_STORAGE_ALIAS,
  getOrCreateDatabaseKeyHex,
  validateSqlCipherHexKey,
} from '@database/KeyManager';
import type { SecureKeyStorePort } from '@database/types';

const mockOpenDatabaseAsync = jest.fn();

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: (...args: unknown[]) => mockOpenDatabaseAsync(...args),
}));

import {
  DEFAULT_DATABASE_NAME,
  openEncryptedExpoSQLiteConnection,
} from '@database/ExpoSQLiteClient';

const VALID_HEX_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

class MemoryKeyStore implements SecureKeyStorePort {
  private readonly store = new Map<string, string>();
  async getItemAsync(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }
  async setItemAsync(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
  async deleteItemAsync(key: string): Promise<void> {
    this.store.delete(key);
  }
}

describe('KeyManager & ExpoSQLiteClient Fail-Closed Guard (TC-FND-001, TC-FND-002)', () => {
  beforeEach(() => {
    mockOpenDatabaseAsync.mockReset();
  });

  it('provisions and reuses 256-bit key under finzera_sqlite_master_key_v1 without overwriting malformed keys', async () => {
    expect(DATABASE_KEY_STORAGE_ALIAS).toBe('finzera_sqlite_master_key_v1');
    const store = new MemoryKeyStore();
    const first = await getOrCreateDatabaseKeyHex(store);
    expect(first.newlyProvisioned).toBe(true);
    expect(first.keyHex).toMatch(/^[0-9a-f]{64}$/);

    const second = await getOrCreateDatabaseKeyHex(store);
    expect(second.newlyProvisioned).toBe(false);
    expect(second.keyHex).toBe(first.keyHex);

    await store.setItemAsync(DATABASE_KEY_STORAGE_ALIAS, 'bad-corrupted-key');
    await expect(getOrCreateDatabaseKeyHex(store)).rejects.toThrow(EncryptionKeyError);
  });

  it('rejects malformed keys before touching expo-sqlite', async () => {
    expect(() => validateSqlCipherHexKey('short')).toThrow(EncryptionKeyError);
    expect(() => validateSqlCipherHexKey('g'.repeat(64))).toThrow(EncryptionKeyError);
    await expect(
      openEncryptedExpoSQLiteConnection(DEFAULT_DATABASE_NAME, 'not-a-valid-hex-key')
    ).rejects.toThrow(EncryptionKeyError);
    expect(mockOpenDatabaseAsync).not.toHaveBeenCalled();
  });

  it('applies PRAGMA key first and verifies cipher_version, sqlite_master, foreign_keys, and WAL', async () => {
    const execCalls: string[] = [];
    const closeAsync = jest.fn().mockResolvedValue(undefined);
    mockOpenDatabaseAsync.mockResolvedValue({
      execAsync: jest.fn(async (sql: string) => {
        execCalls.push(sql);
      }),
      getFirstAsync: jest.fn(async (sql: string) => {
        if (sql === 'PRAGMA cipher_version;') return { cipher_version: '4.6.1 community' };
        if (sql.includes('sqlite_master')) return { cnt: 0 };
        if (sql === 'PRAGMA foreign_keys;') return { foreign_keys: 1 };
        if (sql === 'PRAGMA journal_mode = WAL;') return { journal_mode: 'wal' };
        return null;
      }),
      closeAsync,
    });

    const opened = await openEncryptedExpoSQLiteConnection(DEFAULT_DATABASE_NAME, VALID_HEX_KEY);
    expect(opened.sqlCipherVersion).toBe('4.6.1 community');
    expect(execCalls[0]).toBe(`PRAGMA key = "x'${VALID_HEX_KEY}'";`);
    expect(execCalls[1]).toBe('PRAGMA foreign_keys = ON;');
    expect(closeAsync).not.toHaveBeenCalled();
  });

  it('fails closed and closes handle when SQLCipher is inactive, HMAC check fails, or WAL fails', async () => {
    const closeNoCipher = jest.fn().mockResolvedValue(undefined);
    mockOpenDatabaseAsync.mockResolvedValueOnce({
      execAsync: jest.fn().mockResolvedValue(undefined),
      getFirstAsync: jest.fn(async (sql: string) =>
        sql === 'PRAGMA cipher_version;' ? { cipher_version: '' } : null
      ),
      closeAsync: closeNoCipher,
    });

    await expect(
      openEncryptedExpoSQLiteConnection(DEFAULT_DATABASE_NAME, VALID_HEX_KEY)
    ).rejects.toThrow(EncryptionKeyError);
    expect(closeNoCipher).toHaveBeenCalledTimes(1);

    const closeBadKey = jest.fn().mockResolvedValue(undefined);
    mockOpenDatabaseAsync.mockResolvedValueOnce({
      execAsync: jest.fn().mockResolvedValue(undefined),
      getFirstAsync: jest.fn(async (sql: string) => {
        if (sql === 'PRAGMA cipher_version;') return { cipher_version: '4.6.1' };
        if (sql.includes('sqlite_master')) throw new Error('file is not a database');
        return null;
      }),
      closeAsync: closeBadKey,
    });

    await expect(
      openEncryptedExpoSQLiteConnection(DEFAULT_DATABASE_NAME, VALID_HEX_KEY)
    ).rejects.toThrow(EncryptionKeyError);
    expect(closeBadKey).toHaveBeenCalledTimes(1);

    const closeNoWal = jest.fn().mockResolvedValue(undefined);
    mockOpenDatabaseAsync.mockResolvedValueOnce({
      execAsync: jest.fn().mockResolvedValue(undefined),
      getFirstAsync: jest.fn(async (sql: string) => {
        if (sql === 'PRAGMA cipher_version;') return { cipher_version: '4.6.1' };
        if (sql.includes('sqlite_master')) return { cnt: 1 };
        if (sql === 'PRAGMA foreign_keys;') return { foreign_keys: 1 };
        if (sql === 'PRAGMA journal_mode = WAL;') return { journal_mode: 'delete' };
        return null;
      }),
      closeAsync: closeNoWal,
    });

    await expect(
      openEncryptedExpoSQLiteConnection(DEFAULT_DATABASE_NAME, VALID_HEX_KEY)
    ).rejects.toThrow(StorageError);
    expect(closeNoWal).toHaveBeenCalledTimes(1);
  });
});
