jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(async () => ({ uri: 'file:///cache/exports/finzera-audit.pdf' })),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));

import nodeCrypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8 } from 'fflate';
import type { LocalDate, UtcIsoTimestamp } from '@core/domain/LocalDate';
import {
  convertMinorUnitsByRate,
  toMoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import type { DatabaseMigration } from '@database/migrations/types';
import type { SafetyBackupHandler } from '@database/types';
import { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import { ImportHistoryRepository } from '@features/backup/repositories/ImportHistoryRepository';
import { FilteredExportUseCase } from '@features/backup/use-cases/FilteredExportUseCase';
import { GuidedImportUseCase } from '@features/backup/use-cases/GuidedImportUseCase';
import { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import type { FxRateEntry } from '@features/fx/domain/FxConversionPolicy';
import { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import { computeNetWorthBalanceSheet } from '@features/wealth/domain/NetWorthPolicy';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import type { AttachmentStoragePort } from '@infra/storage/AttachmentStoragePort';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import { NodeSQLiteConnection } from '../../helpers/nodeSqliteConnection';

class LocalDiskFs implements FileSystemPort {
  async exists(p: string): Promise<boolean> {
    return fs.existsSync(p);
  }
  async readText(p: string): Promise<string> {
    return fs.readFileSync(p, 'utf8');
  }
  async writeTextAtomic(p: string, contents: string): Promise<void> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, contents, 'utf8');
  }
  async copyFile(fromPath: string, toPath: string): Promise<void> {
    fs.mkdirSync(path.dirname(toPath), { recursive: true });
    fs.copyFileSync(fromPath, toPath);
  }
  async deleteFileIfExists(p: string): Promise<void> {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  async ensureDirectory(dirPath: string): Promise<void> {
    fs.mkdirSync(dirPath, { recursive: true });
  }
  async listFilesRecursive(): Promise<string[]> {
    return [];
  }
  async readBytes(p: string): Promise<Uint8Array> {
    return new Uint8Array(fs.readFileSync(p));
  }
  async writeBytesAtomic(p: string, bytes: Uint8Array): Promise<void> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, bytes);
  }
}

describe('PHASE-09 Audit: Migrations, Multi-Decimal FX/NetWorth, and Import/Export Edge Cases', () => {
  const cryptoProvider = new QuickCryptoProvider(
    nodeCrypto as unknown as ConstructorParameters<typeof QuickCryptoProvider>[0]
  );

  it('WS-11: upgrades realistic v1 database cleanly to v3 preserving legacy rows and rolls back failed migration atomically', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-mig-'));
    const db = new NodeSQLiteConnection(path.join(tmpDir, 'legacy.db'));

    try {
      const txManager = new TransactionManager(db);
      const v1Runner = new MigrationRunner(db, txManager, DATABASE_MIGRATIONS.slice(0, 1));
      const v1 = await v1Runner.runPendingMigrations();
      expect(v1).toBe(1);

      // Seed realistic v1 ledger rows including backup_history (rebuilt in MIG-003)
      const now = '2026-12-01T10:00:00.000Z';
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-v1', 'Legacy Bank', 'BANK', 'INR', 100000, 95000, 'bank', '#2563EB', 0, ?, ?);`,
        [now, now]
      );
      await db.runAsync(
        `INSERT INTO transactions (id, tx_type, account_id, amount_minor, currency_code, tx_date, tx_time, title, created_at_utc, updated_at_utc)
         VALUES ('tx-v1', 'EXPENSE', 'acc-v1', 5000, 'INR', '2025-12-31', '23:59', 'New Year Eve Dinner', ?, ?);`,
        [now, now]
      );
      await db.runAsync(
        `INSERT INTO backup_history (id, destination, trigger_type, archive_name, size_bytes, include_attachments, status, started_at_utc, completed_at_utc)
         VALUES ('bh-v1', 'LOCAL_FILE', 'MANUAL', 'legacy_v1.fzbak', 4096, 1, 'SUCCEEDED', ?, ?);`,
        [now, now]
      );

      const backupCalls: string[] = [];
      const safetyHandler: SafetyBackupHandler = {
        createPreMigrationBackup: async (fromVersion) => {
          backupCalls.push(`backup:v${fromVersion}`);
          return path.join(tmpDir, `safety-v${fromVersion}.db`);
        },
        cleanupPreMigrationBackup: async (p) => {
          backupCalls.push(`cleanup:${path.basename(p)}`);
        },
      };

      const v3Runner = new MigrationRunner(db, txManager, DATABASE_MIGRATIONS, safetyHandler);
      const upgraded = await v3Runner.runPendingMigrations();
      expect(upgraded).toBe(3);
      expect(backupCalls).toEqual(['backup:v1', 'cleanup:safety-v1.db']);

      const bhRow = await db.getFirstAsync<{ archive_name: string; schema_version: number | null }>(
        `SELECT archive_name, schema_version FROM backup_history WHERE id = 'bh-v1';`
      );
      expect(bhRow?.archive_name).toBe('legacy_v1.fzbak');
      expect(bhRow?.schema_version).toBeNull();

      const fkCheck = await db.getAllAsync<{ table: string }>('PRAGMA foreign_key_check;');
      expect(fkCheck).toHaveLength(0);

      // Interrupted / failing v4 migration must roll back atomically and keep v3 intact
      const failingV4: DatabaseMigration = {
        version: 4,
        name: '0004_simulated_crash',
        checksumSha256: 'simulated-crash',
        async up(conn) {
          await conn.execAsync(`CREATE TABLE partial_should_rollback (id TEXT PRIMARY KEY);`);
          throw new Error('Simulated disk-full interrupt during migration');
        },
      };

      const v4BackupCalls: string[] = [];
      const v4Runner = new MigrationRunner(
        db,
        txManager,
        [...DATABASE_MIGRATIONS, failingV4],
        {
          createPreMigrationBackup: async (v) => {
            v4BackupCalls.push(`backup:v${v}`);
            return 'safety-v3.db';
          },
          cleanupPreMigrationBackup: async (p) => {
            v4BackupCalls.push(`cleanup:${p}`);
          },
        }
      );

      await expect(v4Runner.runPendingMigrations()).rejects.toThrow('Simulated disk-full');
      expect(await v4Runner.getCurrentVersion()).toBe(3);
      expect(v4BackupCalls).toEqual(['backup:v3']); // Safety backup NOT discarded on failure

      const rolledBackTable = await db.getFirstAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='partial_should_rollback';`
      );
      expect(rolledBackTable).toBeNull();
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('WS-08/09: computes cross-decimal FX (BHD 3 dec, JPY 0 dec, INR 2 dec) & multi-crore negative net worth with zero float drift', () => {
    // 100.500 BHD = 100500 fils @ 1 BHD = 225.00 INR -> 2261250 paise (₹22,612.50)
    const bhdToInr = convertMinorUnitsByRate(toMoneyMinorUnits(100500), 3, 2, {
      numerator: 225n,
      denominator: 1n,
    });
    expect(bhdToInr).toBe(2261250);

    // 10,000 JPY = 10000 yen @ 1 JPY = 0.56 INR -> 560000 paise (₹5,600.00)
    const jpyToInr = convertMinorUnitsByRate(toMoneyMinorUnits(10000), 0, 2, {
      numerator: 56n,
      denominator: 100n,
    });
    expect(jpyToInr).toBe(560000);

    const nowUtc = '2026-12-13T08:00:00.000Z' as UtcIsoTimestamp;
    const fxRates: FxRateEntry[] = [
      {
        id: 'fx-bhd',
        baseCurrencyCode: 'BHD',
        quoteCurrencyCode: 'INR',
        effectiveDate: '2026-12-13' as LocalDate,
        rateNumerator: '225',
        rateDenominator: '1',
        rateScale: 6,
        rateType: 'MANUAL',
        source: 'MANUAL',
        providerName: null,
        retrievedAtUtc: nowUtc,
        updatedAtUtc: nowUtc,
      },
      {
        id: 'fx-jpy',
        baseCurrencyCode: 'JPY',
        quoteCurrencyCode: 'INR',
        effectiveDate: '2026-12-13' as LocalDate,
        rateNumerator: '56',
        rateDenominator: '100',
        rateScale: 6,
        rateType: 'MANUAL',
        source: 'MANUAL',
        providerName: null,
        retrievedAtUtc: nowUtc,
        updatedAtUtc: nowUtc,
      },
    ];

    const accounts: AccountRecord[] = [
      {
        id: 'acc-bhd',
        name: 'Bahrain Wallet',
        accountType: 'WALLET',
        currencyCode: 'BHD',
        currencyMinorUnits: 3,
        openingBalanceMinor: toMoneyMinorUnits(100500),
        currentBalanceMinor: toMoneyMinorUnits(100500),
        outstandingMinor: toMoneyMinorUnits(0),
        creditLimitMinor: null,
        statementDay: null,
        dueDay: null,
        institutionName: null,
        last4Digits: null,
        iconName: 'wallet',
        colorHex: '#6D28D9',
        isArchived: false,
        archivedAtUtc: null,
        createdAtUtc: nowUtc,
        updatedAtUtc: nowUtc,
      },
      {
        id: 'acc-jpy',
        name: 'Tokyo Cash',
        accountType: 'BANK',
        currencyCode: 'JPY',
        currencyMinorUnits: 0,
        openingBalanceMinor: toMoneyMinorUnits(10000),
        currentBalanceMinor: toMoneyMinorUnits(10000),
        outstandingMinor: toMoneyMinorUnits(0),
        creditLimitMinor: null,
        statementDay: null,
        dueDay: null,
        institutionName: null,
        last4Digits: null,
        iconName: 'bank',
        colorHex: '#0284C7',
        isArchived: false,
        archivedAtUtc: null,
        createdAtUtc: nowUtc,
        updatedAtUtc: nowUtc,
      },
      {
        id: 'acc-cc-inr',
        name: 'Corporate Card',
        accountType: 'CREDIT_CARD',
        currencyCode: 'INR',
        currencyMinorUnits: 2,
        openingBalanceMinor: toMoneyMinorUnits(0),
        currentBalanceMinor: toMoneyMinorUnits(0),
        // Liability ₹5,000,000.00 (500,000,000 minor units) > total assets -> negative net worth
        outstandingMinor: toMoneyMinorUnits(500000000),
        creditLimitMinor: toMoneyMinorUnits(1000000000),
        statementDay: 5,
        dueDay: 25,
        institutionName: null,
        last4Digits: '9988',
        iconName: 'card',
        colorHex: '#DC2626',
        isArchived: false,
        archivedAtUtc: null,
        createdAtUtc: nowUtc,
        updatedAtUtc: nowUtc,
      },
    ];

    const sheet = computeNetWorthBalanceSheet({
      accounts,
      debts: [],
      reportingCurrencyCode: 'INR',
      fxRates,
      referenceNowUtc: nowUtc,
    });

    expect(sheet.consolidatedAvailable).toBe(true);
    expect(sheet.consolidatedAssetsMinor).toBe(2261250 + 560000);
    expect(sheet.consolidatedLiabilitiesMinor).toBe(500000000);
    expect(sheet.consolidatedNetWorthMinor).toBe(2261250 + 560000 - 500000000);
  });

  it('WS-10: handles UTF-8 BOM, Unicode emojis, year-boundary dates, and formula-prefix neutralization cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-edge-'));
    const diskFs = new LocalDiskFs();
    const db = new NodeSQLiteConnection(path.join(tmpDir, 'edge.db'));

    try {
      const txManager = new TransactionManager(db);
      await new MigrationRunner(db, txManager, DATABASE_MIGRATIONS).runPendingMigrations();

      const now = '2026-01-01T00:05:00.000Z';
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-1', 'Main INR', 'BANK', 'INR', 500000, 500000, 'bank', '#2563EB', 0, ?, ?);`,
        [now, now]
      );

      const importUseCase = new GuidedImportUseCase(
        txManager,
        new AccountRepository(db, txManager),
        new CategoryRepository(db, txManager),
        new ImportHistoryRepository(db, txManager),
        new ApplicationSettingsRepository(db, txManager),
        new SecurityEventRepository(db, txManager),
        cryptoProvider
      );

      // UTF-8 BOM + Unicode emojis + formula characters (+, -, @, =) + leap/year boundaries
      const csvBom =
        '\uFEFF' +
        [
          'Date,Type,Amount,Currency,Title,Notes',
          '2025-12-31,EXPENSE,125.00,INR,"Café ☕️ — Crêpes","Year end"',
          '2026-01-01,EXPENSE,10.00,INR,+SUM(A1),Plus prefix',
          '2026-01-01,EXPENSE,20.00,INR,-2+3,Minus prefix',
          '2024-02-29,EXPENSE,30.00,INR,@CMD(calc),Leap day at prefix',
        ].join('\n');

      const parsed = importUseCase.parseFileBytes('unicode_bom.csv', strToU8(csvBom));
      expect(parsed.headers[0]).toBe('Date');
      expect(parsed.rows).toHaveLength(4);

      const dryRun = await importUseCase.runDryRunValidation({
        parsed,
        mapping: parsed.suggestedMapping,
        defaultAccountId: 'acc-1',
      });
      expect(dryRun.validCandidates).toHaveLength(4);
      await importUseCase.commitImportBatch(dryRun);

      const attStorage: AttachmentStoragePort = {
        resolveLocalUri: (rel) => path.join(tmpDir, rel),
        storeReceiptFile: async () => {
          throw new Error('unused');
        },
        verifyStoredFile: async () => 'MISSING',
        deleteStoredFile: async () => undefined,
        cleanupOrphanFiles: async () => 0,
      };

      const exportUseCase = new FilteredExportUseCase(
        new TransactionQueryRepository(db, txManager),
        new AttachmentRepository(db),
        attStorage,
        new SecurityEventRepository(db, txManager),
        diskFs,
        cryptoProvider,
        path.join(tmpDir, 'exports')
      );

      const exported = await exportUseCase.execute({
        format: 'CSV',
        hideBalances: false,
        exportedAtUtc: now,
      });
      const csvText = fs.readFileSync(exported.fileUri, 'utf8');
      expect(csvText).toContain('Café ☕️ — Crêpes');
      expect(csvText).toContain("'+SUM(A1)");
      expect(csvText).toContain("'-2+3");
      expect(csvText).toContain("'@CMD(calc)");
      expect(csvText).toContain('2024-02-29');
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
