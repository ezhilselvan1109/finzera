// Uses Node 22 built-in `node:sqlite` (`DatabaseSync`) for real SQLite engine integration tests.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
import crypto from 'node:crypto';
import type {
  SecureKeyStorePort,
  SQLiteConnection,
  SQLiteRunResult,
  SqlBindValue,
} from '@database/types';
import type { NativeCryptoProvider } from '@infra/crypto/CryptoService';

export class NodeSQLiteConnection implements SQLiteConnection {
  private readonly db: InstanceType<typeof DatabaseSync>;

  constructor(filename = ':memory:') {
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  async execAsync(source: string): Promise<void> {
    this.db.exec(source);
  }

  async runAsync(source: string, params: readonly SqlBindValue[] = []): Promise<SQLiteRunResult> {
    const stmt = this.db.prepare(source);
    const info = stmt.run(...params);
    return {
      changes: Number(info.changes),
      lastInsertRowId: Number(info.lastInsertRowid),
    };
  }

  async getFirstAsync<T>(source: string, params: readonly SqlBindValue[] = []): Promise<T | null> {
    const stmt = this.db.prepare(source);
    const row = stmt.get(...params);
    return (row as T | undefined) ?? null;
  }

  async getAllAsync<T>(source: string, params: readonly SqlBindValue[] = []): Promise<T[]> {
    const stmt = this.db.prepare(source);
    return stmt.all(...params) as T[];
  }

  async closeAsync(): Promise<void> {
    this.db.close();
  }

  async exportConsistentSnapshotAsync(targetFilePath: string): Promise<void> {
    const escaped = targetFilePath.replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${escaped}';`);
  }
}

export class InMemorySecureStore implements SecureKeyStorePort {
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

export async function createNodeSqliteConnection(
  filename = ':memory:'
): Promise<NodeSQLiteConnection> {
  return new NodeSQLiteConnection(filename);
}

export function createNodeTestCryptoProvider(): NativeCryptoProvider {
  return {
    providerName: 'node-test-crypto',
    async randomBytes(len: number): Promise<Uint8Array> {
      return new Uint8Array(crypto.randomBytes(len));
    },
    async pbkdf2HmacSha256(password, salt, iterations, keyLen): Promise<Uint8Array> {
      return new Promise((resolve, reject) => {
        crypto.pbkdf2(password, salt, iterations, keyLen, 'sha256', (err, derived) => {
          if (err) reject(err);
          else resolve(new Uint8Array(derived));
        });
      });
    },
    async sha256(data): Promise<Uint8Array> {
      return new Uint8Array(crypto.createHash('sha256').update(data).digest());
    },
    createSha256Hasher() {
      const h = crypto.createHash('sha256');
      return {
        update(chunk: Uint8Array) {
          h.update(chunk);
        },
        digest(): Uint8Array {
          return new Uint8Array(h.digest());
        },
      };
    },
    async aes256GcmEncrypt(): Promise<never> {
      throw new Error('AES-GCM unused in PHASE-02 unit suite');
    },
    async aes256GcmDecrypt(): Promise<never> {
      throw new Error('AES-GCM unused in PHASE-02 unit suite');
    },
  };
}
