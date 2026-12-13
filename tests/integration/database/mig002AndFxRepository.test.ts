import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseLocalDate, parseUtcIsoTimestamp } from '@core/domain/LocalDate';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import {
  DATABASE_MIGRATIONS,
  migration0001InitialV1Schema,
} from '@database/migrations';

const MIGRATIONS_V1_V2 = DATABASE_MIGRATIONS.slice(0, 2);
import type { DatabaseMigration } from '@database/migrations/types';
import { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { NodeSQLiteConnection } from '../../helpers/nodeSqliteConnection';

describe('MIG-002 Schema Upgrade & FxRateRepository (TSK-0505-01, TC-FND-003)', () => {
  it('migrates cleanly from v0 to v2 with fx_rates, fx_rate_history, transaction FX columns & zero FK errors', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      const runner = new MigrationRunner(db, txManager, MIGRATIONS_V1_V2);

      const finalVersion = await runner.runPendingMigrations();
      expect(finalVersion).toBe(2);
      expect(await runner.getCurrentVersion()).toBe(2);

      const tables = await db.getAllAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';`
      );
      const names = new Set(tables.map((t) => t.name));
      expect(names.size).toBe(23);
      expect(names.has('fx_rates')).toBe(true);
      expect(names.has('fx_rate_history')).toBe(true);

      const txCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(transactions);');
      const txColSet = new Set(txCols.map((c) => c.name));
      for (const expectedCol of [
        'to_amount_minor',
        'to_currency_code',
        'fee_minor',
        'fee_currency_code',
        'applied_fx_numerator',
        'applied_fx_denominator',
        'fx_rate_scale',
        'fx_effective_date',
        'fx_retrieved_utc',
        'fx_source',
        'fx_provider_name',
        'reporting_currency_at_post',
        'converted_reporting_minor',
      ]) {
        expect(txColSet.has(expectedCol)).toBe(true);
      }

      expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);

      // Re-running MIG-002 is strictly idempotent
      expect(await runner.runPendingMigrations()).toBe(2);
    } finally {
      await db.closeAsync();
    }
  });

  it('upgrades existing v1 data cleanly to v2 without altering balances/amounts and rolls back failed upgrades', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-mig2-'));
    const dbPath = path.join(tmpDir, 'upgrade.db');
    const snapPathFail = path.join(tmpDir, 'pre_v1_to_v2_fail.db');
    const snapPathReal = path.join(tmpDir, 'pre_v1_to_v2_real.db');
    const db = new NodeSQLiteConnection(dbPath);

    try {
      const txManager = new TransactionManager(db);
      const r1 = new MigrationRunner(db, txManager, [migration0001InitialV1Schema]);
      expect(await r1.runPendingMigrations()).toBe(1);

      const now = '2026-12-09T10:00:00.000Z';
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, currency_minor_units, opening_balance_minor, current_balance_minor, icon_name, color_hex, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        ['acc-sbi', 'SBI Savings', 'BANK', 'INR', 2, 8500000, 9000000, 'bank', '#1D4ED8', now, now]
      );
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, currency_minor_units, opening_balance_minor, current_balance_minor, outstanding_minor, credit_limit_minor, icon_name, color_hex, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        ['acc-card', 'HDFC Regalia', 'CREDIT_CARD', 'INR', 2, 0, 0, 500000, 10000000, 'card', '#6D28D9', now, now]
      );
      await db.runAsync(
        `INSERT INTO transactions (id, tx_type, amount_minor, currency_code, account_id, to_account_id, tx_date, tx_time, title, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        ['tx-xfer-1', 'TRANSFER', 1500000, 'INR', 'acc-sbi', 'acc-card', '2026-12-09', '10:15', 'Card Settlement', now, now]
      );

      // Simulate failed v2 migration first -> ensure complete rollback to v1
      const badV2: DatabaseMigration = {
        version: 2,
        name: '0002_bad_fx_upgrade',
        checksumSha256: 'bad',
        async up(conn) {
          await conn.execAsync('CREATE TABLE fx_partial_broken (id TEXT PRIMARY KEY);');
          throw new Error('simulated mid-migration failure');
        },
      };
      const failingRunner = new MigrationRunner(
        db,
        txManager,
        [migration0001InitialV1Schema, badV2],
        {
          async createPreMigrationBackup() {
            await db.exportConsistentSnapshotAsync(snapPathFail);
            return snapPathFail;
          },
          async cleanupPreMigrationBackup() {},
        }
      );
      await expect(failingRunner.runPendingMigrations()).rejects.toThrow(
        'simulated mid-migration failure'
      );
      expect(await failingRunner.getCurrentVersion()).toBe(1);
      expect(fs.existsSync(snapPathFail)).toBe(true);

      // Now apply real MIG-002 -> preserves historical data and backfills TRANSFER destination leg
      const cleaned: string[] = [];
      const realRunner = new MigrationRunner(db, txManager, MIGRATIONS_V1_V2, {
        async createPreMigrationBackup() {
          await db.exportConsistentSnapshotAsync(snapPathReal);
          return snapPathReal;
        },
        async cleanupPreMigrationBackup(p) {
          cleaned.push(p);
        },
      });
      expect(await realRunner.runPendingMigrations()).toBe(2);
      expect(cleaned.length).toBe(1);
      expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);

      const accSbi = await db.getFirstAsync<{ current_balance_minor: number; currency_code: string }>(
        `SELECT current_balance_minor, currency_code FROM accounts WHERE id = 'acc-sbi';`
      );
      expect(accSbi).toEqual({ current_balance_minor: 9000000, currency_code: 'INR' });

      const tx = await db.getFirstAsync<{
        amount_minor: number;
        currency_code: string;
        to_amount_minor: number | null;
        to_currency_code: string | null;
      }>(
        `SELECT amount_minor, currency_code, to_amount_minor, to_currency_code FROM transactions WHERE id = 'tx-xfer-1';`
      );
      expect(tx).toEqual({
        amount_minor: 1500000,
        currency_code: 'INR',
        to_amount_minor: 1500000,
        to_currency_code: 'INR',
      });
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('enforces MANUAL/CACHED_PROVIDER uniqueness, never overwrites MANUAL during batch refresh, retains manual history, and persists refresh metadata', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      const runner = new MigrationRunner(db, txManager, MIGRATIONS_V1_V2);
      await runner.runPendingMigrations();

      const repo = new FxRateRepository(db, txManager);
      const settingsRepo = new ApplicationSettingsRepository(db, txManager);

      const d10 = parseLocalDate('2026-12-10');
      const t00 = parseUtcIsoTimestamp('2026-12-10T05:00:00.000Z');
      const t05 = parseUtcIsoTimestamp('2026-12-10T05:05:00.000Z');
      const t10 = parseUtcIsoTimestamp('2026-12-10T05:10:00.000Z');
      const t15 = parseUtcIsoTimestamp('2026-12-10T05:15:00.000Z');

      // Insert initial MANUAL rate: 1 USD = 84.50 INR -> 8450 / 100
      const m1 = await repo.upsertManualRate({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'INR',
        effectiveDate: d10,
        rateNumerator: 8450n,
        rateDenominator: 100n,
        rateScale: 2,
        source: 'MANUAL',
        providerName: 'Manual Entry',
        retrievedAtUtc: t00,
      });
      expect(m1.rateType).toBe('MANUAL');
      expect(m1.rateNumerator).toBe('8450');

      // Update MANUAL rate -> previous manual rate archived in fx_rate_history
      const m2 = await repo.upsertManualRate({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'INR',
        effectiveDate: d10,
        rateNumerator: 851250n,
        rateDenominator: 10000n,
        rateScale: 4,
        source: 'MANUAL',
        providerName: 'Manual Entry',
        retrievedAtUtc: t05,
      });
      expect(m2.id).toBe(m1.id);
      expect(m2.rateNumerator).toBe('851250');

      // Provider batch refresh for same pair & date inserts CACHED_PROVIDER alongside MANUAL without touching MANUAL
      await repo.upsertProviderRatesBatch([
        {
          baseCurrencyCode: 'USD',
          quoteCurrencyCode: 'INR',
          effectiveDate: d10,
          rateNumerator: 8425n,
          rateDenominator: 100n,
          rateScale: 2,
          source: 'FRANKFURTER_V2',
          providerName: 'Frankfurter v2',
          retrievedAtUtc: t10,
        },
        {
          baseCurrencyCode: 'EUR',
          quoteCurrencyCode: 'INR',
          effectiveDate: d10,
          rateNumerator: 8910n,
          rateDenominator: 100n,
          rateScale: 2,
          source: 'FRANKFURTER_V2',
          providerName: 'Frankfurter v2',
          retrievedAtUtc: t10,
        },
      ]);

      const all = await repo.listAll();
      expect(all.length).toBe(3);
      const usdManual = all.find((r) => r.baseCurrencyCode === 'USD' && r.rateType === 'MANUAL');
      const usdProv = all.find(
        (r) => r.baseCurrencyCode === 'USD' && r.rateType === 'CACHED_PROVIDER'
      );
      expect(usdManual?.rateNumerator).toBe('851250');
      expect(usdProv?.rateNumerator).toBe('8425');

      // Mixed-provider batch is rejected cleanly (Contract 1)
      await expect(
        repo.upsertProviderRatesBatch([
          {
            baseCurrencyCode: 'GBP',
            quoteCurrencyCode: 'INR',
            effectiveDate: d10,
            rateNumerator: 106n,
            rateDenominator: 1n,
            rateScale: 0,
            source: 'FRANKFURTER_V2',
            providerName: 'Frankfurter v2',
            retrievedAtUtc: t15,
          },
          {
            baseCurrencyCode: 'JPY',
            quoteCurrencyCode: 'INR',
            effectiveDate: d10,
            rateNumerator: 55n,
            rateDenominator: 100n,
            rateScale: 2,
            source: 'CURRENCY_API',
            providerName: 'Currency API',
            retrievedAtUtc: t15,
          },
        ])
      ).rejects.toThrow();

      // Clear manual rate -> records CLEARED in audit history and leaves CACHED_PROVIDER intact
      await repo.deleteManualRate(m2.id);
      const history = await repo.listRateHistory({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'INR',
      });
      expect(history.map((h) => h.action)).toEqual(['CLEARED', 'UPDATED', 'CREATED']);

      // Persist refresh metadata cleanly
      await settingsRepo.saveFxRefreshMetadata({
        status: 'SUCCESS',
        lastAttemptUtc: '2026-12-10T05:10:00.000Z',
        lastSuccessUtc: '2026-12-10T05:10:00.000Z',
        providerId: 'FRANKFURTER_V2',
        providerName: 'Frankfurter v2',
        lastErrorMessage: null,
      });
      const meta = await settingsRepo.loadFxRefreshMetadata();
      expect(meta.status).toBe('SUCCESS');
      expect(meta.providerId).toBe('FRANKFURTER_V2');
    } finally {
      await db.closeAsync();
    }
  });
});
