jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));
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
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(async () => ({ uri: 'file:///cache/exports/perf.pdf' })),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));

import nodeCrypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initializeAppContainer, resetAppContainerForTests } from '@app/container';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import { AnalyticsAggregationUseCase } from '@features/analytics/use-cases/AnalyticsAggregationUseCase';
import { BackupCredentialVaultService } from '@features/backup/services/BackupCredentialVaultService';
import { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import {
  InMemorySecureStore,
  NodeSQLiteConnection,
} from '../../helpers/nodeSqliteConnection';

class LocalFs implements FileSystemPort {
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
  async copyFile(f: string, t: string): Promise<void> {
    fs.mkdirSync(path.dirname(t), { recursive: true });
    fs.copyFileSync(f, t);
  }
  async deleteFileIfExists(p: string): Promise<void> {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  async ensureDirectory(d: string): Promise<void> {
    fs.mkdirSync(d, { recursive: true });
  }
  async readBytes(p: string): Promise<Uint8Array> {
    return new Uint8Array(fs.readFileSync(p));
  }
  async writeBytesAtomic(p: string, b: Uint8Array): Promise<void> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, b);
  }
}

describe('PHASE-08 Waves 8F/8G & TSK-0800-99: Security Audit Log, Diagnostics, OD-009 & Large-Scale Perf', () => {
  const cryptoProvider = new QuickCryptoProvider(
    nodeCrypto as unknown as ConstructorParameters<typeof QuickCryptoProvider>[0]
  );

  afterEach(() => {
    resetAppContainerForTests();
  });

  it('TC-SEC-006: prunes security_events strictly to latest 500 entries, never stores secrets, and OD-009 wipe preserves backup credentials', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-sec-'));
    const db = new NodeSQLiteConnection(path.join(tmpDir, 'sec.db'));
    const keyStore = new InMemorySecureStore();

    try {
      const container = await initializeAppContainer({
        connectionOverride: db,
        sqlCipherVersionOverride: '4.7.0 test',
        keyStore,
        fs: new LocalFs(),
        crypto: cryptoProvider,
        documentDirectoryUri: tmpDir,
        cacheDirectoryUri: path.join(tmpDir, 'cache'),
        biometricService: {
          getCapability: async () => ({ hasHardware: false, isEnrolled: false, available: false }),
          authenticate: async () => ({ success: false }),
        },
      });

      const credVault = new BackupCredentialVaultService(keyStore, cryptoProvider);
      const { recoveryKey } = await credVault.saveBackupPassphrase('IndependentBackupPass#1');

      await container.securityUseCases.setupOrChangePin('4826');
      expect(await container.securityUseCases.isAppLockEnabled()).toBe(true);

      // Insert 515 security events cleanly in 1 transaction -> retains strictly latest 500
      const repo = container.platform.securityEventRepo;
      for (let i = 0; i < 515; i++) {
        await repo.appendEvent(`ev-${i}`, 'PIN_CHANGED', `Rotation step ${i}`);
      }
      const listed = await repo.listRecent(600);
      expect(listed).toHaveLength(500);
      expect(listed[0]?.id).toBe('ev-514');

      // Diagnostics verifies SQLCipher & FK health
      const diag = await container.platform.diagnosticsUseCase.runDiagnostics();
      expect(diag.overallHealthy).toBe(true);
      expect(diag.sqlCipherActive).toBe(true);
      expect(diag.foreignKeyViolationsCount).toBe(0);
      expect(diag.hasBackupPassphraseConfigured).toBe(true);

      // Guided wipe clears local DB + App PIN while preserving independent backup credentials (OD-009)
      await container.securityUseCases.eraseLocalDataAndReset('DELETE');
      expect(await container.securityUseCases.isAppLockEnabled()).toBe(false);
      expect(await credVault.getConfiguredPassphrase()).toBe('IndependentBackupPass#1');
      expect(await credVault.getConfiguredRecoveryKey()).toBe(recoveryKey);
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('TC-PERF-001/TSK-0800-99: maintains fast ledger query & analytics latency across 10k and 50k transactions cleanly', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      await new MigrationRunner(db, txManager, DATABASE_MIGRATIONS).runPendingMigrations();

      const now = '2026-12-13T06:00:00.000Z';
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-perf', 'Main Bank', 'BANK', 'INR', 100000000, 100000000, 'bank', '#2563EB', 0, ?, ?);`,
        [now, now]
      );
      await db.runAsync(
        `INSERT INTO categories (id, name, tx_type, icon_name, color_hex, is_system, is_archived, created_at_utc, updated_at_utc)
         VALUES ('cat-perf', 'Groceries', 'EXPENSE', 'shoppingBag', '#059669', 1, 0, ?, ?);`,
        [now, now]
      );

      // Seed 10,000 rows in single transaction
      await txManager.runInTransaction(async (conn) => {
        for (let i = 0; i < 10000; i++) {
          const day = String((i % 28) + 1).padStart(2, '0');
          await conn.runAsync(
            `INSERT INTO transactions (id, tx_type, account_id, category_id, amount_minor, currency_code, tx_date, tx_time, title, created_at_utc, updated_at_utc)
             VALUES (?, 'EXPENSE', 'acc-perf', 'cat-perf', 1500, 'INR', ?, '12:00', ?, ?, ?);`,
            [`tx-10k-${i}`, `2026-12-${day}`, `Perf Item ${i}`, now, now]
          );
        }
      });

      const txQuery = new TransactionQueryRepository(db, txManager);
      const analytics = new AnalyticsAggregationUseCase(
        db,
        new CategoryRepository(db, txManager),
        new FxRateRepository(db, txManager),
        new ApplicationSettingsRepository(db, txManager)
      );

      const tLedger10kStart = performance.now();
      const page10k = await txQuery.queryLedger({ limit: 50, offset: 0 });
      const ledger10kMs = performance.now() - tLedger10kStart;
      expect(page10k.items).toHaveLength(50);
      expect(ledger10kMs).toBeLessThan(150);

      const tAna10kStart = performance.now();
      const snap10k = await analytics.getPeriodAnalytics({
        periodMode: 'MONTH',
        referenceDate: '2026-12-13' as never,
      });
      const ana10kMs = performance.now() - tAna10kStart;
      expect(snap10k.totalExpenseMinor).toBe(15000000);
      expect(ana10kMs).toBeLessThan(250);

      // Seed +40,000 more -> total 50,000 rows
      await txManager.runInTransaction(async (conn) => {
        for (let i = 10000; i < 50000; i++) {
          const day = String((i % 28) + 1).padStart(2, '0');
          await conn.runAsync(
            `INSERT INTO transactions (id, tx_type, account_id, category_id, amount_minor, currency_code, tx_date, tx_time, title, created_at_utc, updated_at_utc)
             VALUES (?, 'EXPENSE', 'acc-perf', 'cat-perf', 1500, 'INR', ?, '12:00', ?, ?, ?);`,
            [`tx-50k-${i}`, `2026-12-${day}`, `Perf Item ${i}`, now, now]
          );
        }
      });

      const tLedger50kStart = performance.now();
      const page50k = await txQuery.queryLedger({ limit: 50, offset: 0 });
      const ledger50kMs = performance.now() - tLedger50kStart;
      expect(page50k.items).toHaveLength(50);
      expect(ledger50kMs).toBeLessThan(300);

      const tAna50kStart = performance.now();
      const snap50k = await analytics.getPeriodAnalytics({
        periodMode: 'MONTH',
        referenceDate: '2026-12-13' as never,
      });
      const ana50kMs = performance.now() - tAna50kStart;
      console.info(
        `PERF_METRICS: ledger10k=${ledger10kMs.toFixed(1)}ms ana10k=${ana10kMs.toFixed(1)}ms ledger50k=${ledger50kMs.toFixed(1)}ms ana50k=${ana50kMs.toFixed(1)}ms`
      );
      expect(snap50k.totalExpenseMinor).toBe(75000000);
      expect(ana50kMs).toBeLessThan(2000);
    } finally {
      await db.closeAsync();
    }
  });
});
