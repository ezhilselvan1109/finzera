import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseError, MigrationError } from '@core/errors/AppError';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { migration0001InitialV1Schema } from '@database/migrations';
import type { DatabaseMigration } from '@database/migrations/types';
import { NodeSQLiteConnection } from '../../helpers/nodeSqliteConnection';

const EXPECTED_21_TABLES = [
  'schema_migrations',
  'app_settings',
  'accounts',
  'categories',
  'tags',
  'contacts',
  'scheduled_transactions',
  'transactions',
  'transaction_splits',
  'transaction_tags',
  'budgets',
  'budget_categories',
  'debts',
  'debt_repayments',
  'attachments',
  'savings_goals',
  'goal_contributions',
  'subscriptions',
  'notifications',
  'backup_history',
  'security_events',
] as const;

describe('MIG-001 Schema, MigrationRunner & TransactionManager (TC-FND-003, TC-FIN-011)', () => {
  it('migrates cleanly from v0 to v1 creating all 21 tables, constraints, and settings seed cleanly and idempotently', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      const runner = new MigrationRunner(db, txManager, [migration0001InitialV1Schema]);

      const v1 = await runner.runPendingMigrations();
      expect(v1).toBe(1);
      expect(await runner.getCurrentVersion()).toBe(1);

      const tableRows = await db.getAllAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;`
      );
      const tableNames = new Set(tableRows.map((r) => r.name));
      expect(tableNames.size).toBe(21);
      for (const expected of EXPECTED_21_TABLES) {
        expect(tableNames.has(expected)).toBe(true);
      }

      const fkViolations = await db.getAllAsync('PRAGMA foreign_key_check;');
      expect(fkViolations).toEqual([]);

      const onboardingRow = await db.getFirstAsync<{ value_json: string }>(
        `SELECT value_json FROM app_settings WHERE key = 'onboarding_completed';`
      );
      expect(onboardingRow?.value_json).toBe('0');

      const migRow = await db.getFirstAsync<{ version: number; name: string }>(
        `SELECT version, name FROM schema_migrations WHERE version = 1;`
      );
      expect(migRow).toEqual({ version: 1, name: '0001_initial_v1_schema' });

      // Re-running must be a no-op
      const vRepeat = await runner.runPendingMigrations();
      expect(vRepeat).toBe(1);
      const migCount = await db.getFirstAsync<{ cnt: number }>(
        `SELECT count(*) AS cnt FROM schema_migrations;`
      );
      expect(migCount?.cnt).toBe(1);
    } finally {
      await db.closeAsync();
    }
  });

  it('enforces MIG-001 CHECK constraints and partial unique indexes', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      const runner = new MigrationRunner(db, txManager, [migration0001InitialV1Schema]);
      await runner.runPendingMigrations();

      const now = '2026-12-09T10:00:00.000Z';
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, icon_name, color_hex, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        ['acc-1', 'HDFC Bank', 'BANK', 'bank', '#6D28D9', now, now]
      );

      // Duplicate active account name rejected (case-insensitive trimmed)
      await expect(
        db.runAsync(
          `INSERT INTO accounts (id, name, account_type, icon_name, color_hex, created_at_utc, updated_at_utc)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          ['acc-2', ' hdfc bank ', 'BANK', 'bank', '#6D28D9', now, now]
        )
      ).rejects.toThrow();

      // Archived account allows reuse of name
      await db.runAsync(`UPDATE accounts SET is_archived = 1 WHERE id = 'acc-1';`);
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, icon_name, color_hex, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        ['acc-2', 'HDFC Bank', 'BANK', 'bank', '#6D28D9', now, now]
      );

      // Non-positive transaction amount rejected
      await expect(
        db.runAsync(
          `INSERT INTO transactions (id, tx_type, amount_minor, account_id, tx_date, tx_time, created_at_utc, updated_at_utc)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          ['tx-bad', 'EXPENSE', 0, 'acc-2', '2026-12-09', '10:00:00', now, now]
        )
      ).rejects.toThrow();

      // Self-transfer rejected
      await expect(
        db.runAsync(
          `INSERT INTO transactions (id, tx_type, amount_minor, account_id, to_account_id, tx_date, tx_time, created_at_utc, updated_at_utc)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          ['tx-self', 'TRANSFER', 5000, 'acc-2', 'acc-2', '2026-12-09', '10:00:00', now, now]
        )
      ).rejects.toThrow();
    } finally {
      await db.closeAsync();
    }
  });

  it('invokes pre-migration VACUUM INTO backup on upgrade, rolls back failed migrations, and blocks future schema versions', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-mig-'));
    const dbPath = path.join(tmpDir, 'test.db');
    const snapPath = path.join(tmpDir, 'pre_migrate_v1_to_v2.db');
    const db = new NodeSQLiteConnection(dbPath);
    try {
      const txManager = new TransactionManager(db);
      const r1 = new MigrationRunner(db, txManager, [migration0001InitialV1Schema]);
      await r1.runPendingMigrations();

      const cleaned: string[] = [];
      const failingV2: DatabaseMigration = {
        version: 2,
        name: '0002_failing_upgrade',
        checksumSha256: 'bad',
        async up(conn) {
          await conn.execAsync('CREATE TABLE temp_abort_test (id TEXT PRIMARY KEY);');
          throw new Error('simulated upgrade crash');
        },
      };

      const r2 = new MigrationRunner(db, txManager, [migration0001InitialV1Schema, failingV2], {
        async createPreMigrationBackup() {
          await db.exportConsistentSnapshotAsync(snapPath);
          return snapPath;
        },
        async cleanupPreMigrationBackup(p) {
          cleaned.push(p);
        },
      });

      await expect(r2.runPendingMigrations()).rejects.toThrow('simulated upgrade crash');
      expect(fs.existsSync(snapPath)).toBe(true);
      expect(cleaned).toEqual([]);
      expect(await r2.getCurrentVersion()).toBe(1);

      const abortedTbl = await db.getFirstAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'temp_abort_test';`
      );
      expect(abortedTbl).toBeNull();

      // Reject downgrade (db v1 opened by 0-migration app or newer user_version)
      await db.execAsync('PRAGMA user_version = 99;');
      await expect(r1.runPendingMigrations()).rejects.toThrow(MigrationError);
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('serializes concurrent transactions, rejects nested transactions, and rolls back multi-step errors atomically', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      const runner = new MigrationRunner(db, txManager, [migration0001InitialV1Schema]);
      await runner.runPendingMigrations();

      // Nested guard
      await expect(
        txManager.runInTransaction(async () => {
          await txManager.runInTransaction(async () => undefined);
        })
      ).rejects.toThrow(DatabaseError);

      // Atomic rollback across multi-step write
      const now = '2026-12-09T10:00:00.000Z';
      await expect(
        txManager.runInTransaction(async (conn) => {
          await conn.runAsync(
            `INSERT INTO tags (id, name, created_at_utc, updated_at_utc) VALUES (?, ?, ?, ?);`,
            ['tag-1', 'Groceries', now, now]
          );
          throw new Error('mid-tx failure');
        })
      ).rejects.toThrow('mid-tx failure');

      const tagRow = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM tags WHERE id = 'tag-1';`
      );
      expect(tagRow).toBeNull();

      // Concurrent serialized execution preserves strict ordering without SQLITE_BUSY overlap
      const order: number[] = [];
      await Promise.all([
        txManager.runInTransaction(async (conn) => {
          await new Promise((r) => setTimeout(r, 15));
          await conn.runAsync(
            `INSERT INTO tags (id, name, created_at_utc, updated_at_utc) VALUES (?, ?, ?, ?);`,
            ['tag-a', 'Alpha', now, now]
          );
          order.push(1);
        }),
        txManager.runInTransaction(async (conn) => {
          await conn.runAsync(
            `INSERT INTO tags (id, name, created_at_utc, updated_at_utc) VALUES (?, ?, ?, ?);`,
            ['tag-b', 'Beta', now, now]
          );
          order.push(2);
        }),
      ]);
      expect(order).toEqual([1, 2]);
      const countRow = await db.getFirstAsync<{ cnt: number }>(`SELECT count(*) AS cnt FROM tags;`);
      expect(countRow?.cnt).toBe(2);
    } finally {
      await db.closeAsync();
    }
  });
});
