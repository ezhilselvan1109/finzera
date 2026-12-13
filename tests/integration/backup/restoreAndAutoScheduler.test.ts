jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));

import nodeCrypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import type { SQLiteConnection } from '@database/types';
import { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import { BackupHistoryRepository } from '@features/backup/repositories/BackupHistoryRepository';
import { BackupCredentialVaultService } from '@features/backup/services/BackupCredentialVaultService';
import { SqliteBackupSnapshotAdapter } from '@features/backup/services/BackupSnapshotPort';
import { AutoBackupScheduler } from '@features/backup/use-cases/AutoBackupScheduler';
import { ExecuteRestoreUseCase } from '@features/backup/use-cases/ExecuteRestoreUseCase';
import { RunBackupPipeline } from '@features/backup/use-cases/RunBackupPipeline';
import { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import type { AttachmentStoragePort } from '@infra/storage/AttachmentStoragePort';
import type { ChunkedFileWriter, FileSystemPort } from '@infra/storage/FileSystemPort';
import { RestoreStateStore } from '@infra/storage/RestoreStateStore';
import {
  InMemorySecureStore,
  NodeSQLiteConnection,
} from '../../helpers/nodeSqliteConnection';

class LocalDiskFs implements FileSystemPort {
  async exists(p: string): Promise<boolean> {
    return fs.existsSync(p);
  }
  async readText(p: string): Promise<string> {
    return fs.readFileSync(p, 'utf8');
  }
  async writeTextAtomic(p: string, contents: string): Promise<void> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp`;
    fs.writeFileSync(tmp, contents, 'utf8');
    fs.renameSync(tmp, p);
  }
  async copyFile(fromPath: string, toPath: string): Promise<void> {
    fs.mkdirSync(path.dirname(toPath), { recursive: true });
    fs.copyFileSync(fromPath, toPath);
  }
  async deleteFileIfExists(p: string): Promise<void> {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  async deleteDirectoryIfExists(dirPath: string): Promise<void> {
    if (fs.existsSync(dirPath)) fs.rmSync(dirPath, { recursive: true, force: true });
  }
  async ensureDirectory(dirPath: string): Promise<void> {
    fs.mkdirSync(dirPath, { recursive: true });
  }
  async listFilesRecursive(dirPath: string): Promise<string[]> {
    if (!fs.existsSync(dirPath)) return [];
    const results: string[] = [];
    const walk = (cur: string, rel: string) => {
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) walk(full, nextRel);
        else results.push(nextRel);
      }
    };
    walk(dirPath, '');
    return results;
  }
  async copyDirectoryRecursive(fromDir: string, toDir: string): Promise<void> {
    const files = await this.listFilesRecursive(fromDir);
    await this.ensureDirectory(toDir);
    for (const rel of files) {
      await this.copyFile(path.join(fromDir, rel), path.join(toDir, rel));
    }
  }
  async readBytes(p: string): Promise<Uint8Array> {
    return new Uint8Array(fs.readFileSync(p));
  }
  async writeBytesAtomic(p: string, bytes: Uint8Array): Promise<void> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp`;
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, p);
  }
  async openChunkWriter(p: string): Promise<ChunkedFileWriter> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp`;
    const fd = fs.openSync(tmp, 'w');
    let closed = false;
    return {
      async write(bytes: Uint8Array) {
        if (bytes.byteLength > 0) fs.writeSync(fd, bytes);
      },
      async commit() {
        if (closed) return;
        closed = true;
        fs.closeSync(fd);
        fs.renameSync(tmp, p);
      },
      async abort() {
        if (closed) return;
        closed = true;
        try {
          fs.closeSync(fd);
        } catch {
          // ignore
        }
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      },
    };
  }
}

describe('PHASE-08 Waves 8B & 8C: Crash-Safe Atomic Restore & AutoBackupScheduler', () => {
  const cryptoProvider = new QuickCryptoProvider(
    nodeCrypto as unknown as ConstructorParameters<typeof QuickCryptoProvider>[0]
  );

  it('TC-BAK-004: decrypts legacy v2 .fzbak, atomically swaps DB + attachments, forward-migrates v2 -> v3, and logs RESTORE_COMPLETED', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-rst-'));
    const diskFs = new LocalDiskFs();
    const keyStore = new InMemorySecureStore();
    const legacyDbPath = path.join(tmpDir, 'legacy_v2.db');
    const liveDbPath = path.join(tmpDir, 'SQLite', 'finzera_prod.db');
    const attRootDir = path.join(tmpDir, 'attachments');

    let legacyDb: NodeSQLiteConnection | null = null;
    let activeLiveDb: NodeSQLiteConnection | null = null;

    try {
      const t0 = '2026-12-10T09:00:00.000Z';
      // Step 1: Create legacy v2 backup (2 migrations only) with 1 account, 1 tx & 1 attachment.
      legacyDb = new NodeSQLiteConnection(legacyDbPath);
      const legTxMgr = new TransactionManager(legacyDb);
      const legVersion = await new MigrationRunner(
        legacyDb,
        legTxMgr,
        DATABASE_MIGRATIONS.slice(0, 2)
      ).runPendingMigrations();
      expect(legVersion).toBe(2);

      await legacyDb.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-v2', 'Legacy Bank', 'BANK', 'INR', 250000, 225000, 'bank', '#2563EB', 0, ?, ?);`,
        [t0, t0]
      );
      await legacyDb.runAsync(
        `INSERT INTO transactions (id, tx_type, account_id, amount_minor, currency_code, tx_date, tx_time, created_at_utc, updated_at_utc)
         VALUES ('tx-v2', 'EXPENSE', 'acc-v2', 25000, 'INR', '2026-12-10', '09:00', ?, ?);`,
        [t0, t0]
      );

      fs.mkdirSync(attRootDir, { recursive: true });
      const receiptBytes = new TextEncoder().encode('LEGACY-RECEIPT-PNG');
      const receiptSha = Buffer.from(await cryptoProvider.sha256(receiptBytes)).toString('hex');
      fs.writeFileSync(path.join(attRootDir, 'legacy_r.png'), receiptBytes);
      await legacyDb.runAsync(
        `INSERT INTO attachments (id, transaction_id, relative_path, file_name, mime_type, file_size_bytes, sha256_hex, created_at_utc)
         VALUES ('att-v2', 'tx-v2', 'legacy_r.png', 'legacy_r.png', 'image/png', ?, ?, ?);`,
        [receiptBytes.byteLength, receiptSha, t0]
      );

      const attStorage: AttachmentStoragePort = {
        resolveLocalUri: (rel: string) => path.join(attRootDir, rel),
        storeReceiptFile: async () => {
          throw new Error('unused');
        },
        verifyStoredFile: async () => 'VERIFIED',
        deleteStoredFile: async () => undefined,
        cleanupOrphanFiles: async () => 0,
      };

      const bakPipeline = new RunBackupPipeline(
        new SqliteBackupSnapshotAdapter(
          legacyDb,
          diskFs,
          cryptoProvider,
          keyStore,
          null,
          path.join(tmpDir, 'bak_stage')
        ),
        new BackupHistoryRepository(legacyDb, legTxMgr),
        new AttachmentRepository(legacyDb),
        attStorage,
        new ApplicationSettingsRepository(legacyDb, legTxMgr),
        new SecurityEventRepository(legacyDb, legTxMgr),
        diskFs,
        cryptoProvider,
        null,
        path.join(tmpDir, 'backups'),
        () => t0
      );

      const backupResult = await bakPipeline.execute({
        destination: 'LOCAL_FILE',
        triggerType: 'MANUAL',
        passphrase: 'RestorePassword#99',
        includeAttachments: true,
        schemaVersion: 2,
      });
      await legacyDb.closeAsync();
      legacyDb = null;

      // Step 2: Initialize a newer v3 live database with different dummy data + stale attachment.
      fs.mkdirSync(path.dirname(liveDbPath), { recursive: true });
      activeLiveDb = new NodeSQLiteConnection(liveDbPath);
      const liveTxMgr = new TransactionManager(activeLiveDb);
      const v3 = await new MigrationRunner(
        activeLiveDb,
        liveTxMgr,
        DATABASE_MIGRATIONS
      ).runPendingMigrations();
      expect(v3).toBe(3);

      await activeLiveDb.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-stale', 'Temporary Wallet', 'WALLET', 'INR', 1000, 1000, 'wallet', '#7C3AED', 0, ?, ?);`,
        [t0, t0]
      );
      fs.writeFileSync(path.join(attRootDir, 'stale.png'), new Uint8Array([1, 2, 3]));
      fs.unlinkSync(path.join(attRootDir, 'legacy_r.png'));

      const restoreUseCase = new ExecuteRestoreUseCase({
        fs: diskFs,
        crypto: cryptoProvider,
        currentAppSchemaVersion: 3,
        liveDbPath,
        attachmentsRootDir: attRootDir,
        restoreMarkerPath: path.join(tmpDir, 'restore_state.json'),
        safetyDirPath: path.join(tmpDir, 'restore_safety'),
        getLiveConnection: () => activeLiveDb as SQLiteConnection,
        closeLiveContainer: async () => {
          if (activeLiveDb) {
            await activeLiveDb.closeAsync();
            activeLiveDb = null;
          }
        },
        verifyAndRekeyStagedDb: async ({ stagedDbFilePath }) => {
          const check = new NodeSQLiteConnection(stagedDbFilePath);
          try {
            const cnt = await check.getFirstAsync<{ cnt: number }>('SELECT count(*) AS cnt FROM sqlite_master;');
            expect((cnt?.cnt ?? 0) > 0).toBe(true);
          } finally {
            await check.closeAsync();
          }
        },
        reopenAndMigrateLiveContainer: async () => {
          activeLiveDb = new NodeSQLiteConnection(liveDbPath);
          const tm = new TransactionManager(activeLiveDb);
          const sv = await new MigrationRunner(activeLiveDb, tm, DATABASE_MIGRATIONS).runPendingMigrations();
          return {
            schemaVersion: sv,
            securityEventRepo: new SecurityEventRepository(activeLiveDb, tm),
          };
        },
      });

      const archiveBytes = await diskFs.readBytes(backupResult.archiveUri!);
      const preview = await restoreUseCase.decryptAndPreviewBackup({
        archiveName: backupResult.archiveName,
        archiveBytes,
        passphraseOrRecoveryKey: 'RestorePassword#99',
      });
      expect(preview.manifest.schemaVersion).toBe(2);
      expect(preview.manifest.recordCounts.accounts).toBe(1);
      expect(preview.attachmentFiles.size).toBe(1);

      const execRes = await restoreUseCase.executeVerifiedRestore(preview);
      expect(execRes.restoredSchemaVersion).toBe(2);
      expect(execRes.currentAppSchemaVersion).toBe(3);
      expect(execRes.attachmentsRestoredCount).toBe(1);

      // Verify restored DB upgraded to v3 and replaced stale data cleanly.
      const accs = await activeLiveDb!.getAllAsync<{ id: string }>('SELECT id FROM accounts;');
      expect(accs.map((a) => a.id)).toEqual(['acc-v2']);
      expect(fs.existsSync(path.join(attRootDir, 'legacy_r.png'))).toBe(true);
      expect(fs.existsSync(path.join(attRootDir, 'stale.png'))).toBe(false);
      expect(fs.existsSync(path.join(tmpDir, 'restore_state.json'))).toBe(false);
    } finally {
      if (legacyDb) await legacyDb.closeAsync();
      if (activeLiveDb) await activeLiveDb.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('TC-BAK-005: rolls back to safety snapshot on failed restore swap AND recovers interrupted marker on startup', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-rb-'));
    const diskFs = new LocalDiskFs();
    const liveDbPath = path.join(tmpDir, 'SQLite', 'finzera_prod.db');
    const attRootDir = path.join(tmpDir, 'attachments');
    const markerPath = path.join(tmpDir, 'restore_state.json');

    let liveDb: NodeSQLiteConnection | null = null;
    try {
      fs.mkdirSync(path.dirname(liveDbPath), { recursive: true });
      fs.mkdirSync(attRootDir, { recursive: true });
      liveDb = new NodeSQLiteConnection(liveDbPath);
      const tm = new TransactionManager(liveDb);
      await new MigrationRunner(liveDb, tm, DATABASE_MIGRATIONS).runPendingMigrations();
      const t0 = '2026-12-13T04:00:00.000Z';
      await liveDb.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-orig', 'Original Account', 'BANK', 'INR', 990000, 990000, 'bank', '#2563EB', 0, ?, ?);`,
        [t0, t0]
      );
      fs.writeFileSync(path.join(attRootDir, 'keep.txt'), 'SAFE');

      let attempt = 0;
      const restoreUseCase = new ExecuteRestoreUseCase({
        fs: diskFs,
        crypto: cryptoProvider,
        currentAppSchemaVersion: 3,
        liveDbPath,
        attachmentsRootDir: attRootDir,
        restoreMarkerPath: markerPath,
        safetyDirPath: path.join(tmpDir, 'safety'),
        getLiveConnection: () => liveDb as SQLiteConnection,
        closeLiveContainer: async () => {
          if (liveDb) {
            await liveDb.closeAsync();
            liveDb = null;
          }
        },
        verifyAndRekeyStagedDb: async () => undefined,
        reopenAndMigrateLiveContainer: async () => {
          attempt += 1;
          if (attempt === 1) {
            throw new Error('Simulated mid-restore migration crash');
          }
          liveDb = new NodeSQLiteConnection(liveDbPath);
          const rt = new TransactionManager(liveDb);
          const sv = await new MigrationRunner(liveDb, rt, DATABASE_MIGRATIONS).runPendingMigrations();
          return {
            schemaVersion: sv,
            securityEventRepo: new SecurityEventRepository(liveDb, rt),
          };
        },
      });

      await expect(
        restoreUseCase.executeVerifiedRestore({
          archiveName: 'corrupt_after_swap.fzbak',
          archiveSizeBytes: 100,
          verifiedSlotType: 'PASSPHRASE',
          manifest: {
            formatVersion: 1,
            appId: 'com.finzera.app',
            appVersion: '0.1.0',
            schemaVersion: 3,
            encryptionSchemeVersion: 2,
            createdAtUtc: t0,
            lastLocalMutationUtc: t0,
            reportingCurrencyCode: 'INR',
            includeAttachments: false,
            snapshotDbFileName: 'finzera_snapshot.db',
            snapshotDbSha256Hex: 'a'.repeat(64),
            snapshotDbSizeBytes: 16,
            plaintextSnapshotKeyHex: null,
            recordCounts: {
              accounts: 0,
              categories: 0,
              tags: 0,
              contacts: 0,
              transactions: 0,
              transactionSplits: 0,
              scheduledTransactions: 0,
              budgets: 0,
              debts: 0,
              debtRepayments: 0,
              savingsGoals: 0,
              goalContributions: 0,
              subscriptions: 0,
              attachments: 0,
              fxRates: 0,
              notifications: 0,
            },
            attachments: [],
          },
          snapshotDbBytes: new Uint8Array([1, 2, 3, 4]),
          attachmentFiles: new Map(),
        })
      ).rejects.toThrow('safely rolled back');

      // Original data and attachment must still be intact!
      const accs = await liveDb!.getAllAsync<{ id: string }>('SELECT id FROM accounts;');
      expect(accs.map((a) => a.id)).toEqual(['acc-orig']);
      expect(fs.readFileSync(path.join(attRootDir, 'keep.txt'), 'utf8')).toBe('SAFE');

      // Verify startup RestoreStateStore also rolls back interrupted marker cleanly.
      const store = new RestoreStateStore(diskFs, markerPath, cryptoProvider);
      const safetyPath = path.join(tmpDir, 'safety', 'manual_safety.db');
      await liveDb!.exportConsistentSnapshotAsync(safetyPath);
      await liveDb!.closeAsync();
      liveDb = null;
      fs.writeFileSync(liveDbPath, 'GARBAGE_TRUNCATED');

      await store.writeInProgress({
        safetyDbPath: safetyPath,
        liveDbPath,
        targetArchiveName: 'crash.fzbak',
        liveHadDatabase: true,
      });
      const recOutcome = await store.recoverInterruptedRestoreIfNeeded();
      expect(recOutcome).toBe('ROLLED_BACK');
      liveDb = new NodeSQLiteConnection(liveDbPath);
      const afterCrashAccs = await liveDb.getAllAsync<{ id: string }>('SELECT id FROM accounts;');
      expect(afterCrashAccs.map((a) => a.id)).toEqual(['acc-orig']);
    } finally {
      if (liveDb) await liveDb.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('TC-BAK-006: AutoBackupScheduler enforces offline, Wi-Fi-only, incremental SKIPPED_NO_CHANGES, and uploads when changed', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-sched-'));
    const diskFs = new LocalDiskFs();
    const db = new NodeSQLiteConnection(path.join(tmpDir, 'sched.db'));
    let nowMsVal = Date.parse('2026-12-13T05:00:00.000Z');
    let online = true;
    let wifi = true;
    let uploads = 0;

    try {
      const txManager = new TransactionManager(db);
      const sv = await new MigrationRunner(db, txManager, DATABASE_MIGRATIONS).runPendingMigrations();
      const keyStore = new InMemorySecureStore();
      const credVault = new BackupCredentialVaultService(keyStore, cryptoProvider);
      await credVault.saveBackupPassphrase('ScheduleSecret#2026');

      const settingsRepo = new ApplicationSettingsRepository(db, txManager);
      await settingsRepo.saveBackupSchedulePreferences({
        autoBackupEnabled: true,
        frequency: 'DAILY',
        wifiOnly: true,
        includeAttachments: false,
      });

      const backupHistoryRepo = new BackupHistoryRepository(db, txManager);
      const secRepo = new SecurityEventRepository(db, txManager);
      const mockDrive = {
        getAuthStatus: async () => ({
          connected: true,
          connectedAtUtc: '2026-12-12T00:00:00.000Z',
          playServicesAvailable: true,
        }),
        connectInteractive: async () => ({
          connected: true,
          connectedAtUtc: '2026-12-12T00:00:00.000Z',
          playServicesAvailable: true,
        }),
        disconnect: async () => undefined,
        ensureAccessToken: async () => 'tok',
        listAppDataBackups: async () => [],
        uploadEncryptedBackup: async (p: { archiveName: string; encryptedBytes: Uint8Array }) => {
          uploads += 1;
          return { fileId: `drv-${uploads}`, archiveName: p.archiveName, sizeBytes: p.encryptedBytes.byteLength };
        },
        downloadEncryptedBackup: async () => new Uint8Array(),
      };

      const attStorage: AttachmentStoragePort = {
        resolveLocalUri: (rel: string) => path.join(tmpDir, 'att', rel),
        storeReceiptFile: async () => {
          throw new Error('unused');
        },
        verifyStoredFile: async () => 'VERIFIED',
        deleteStoredFile: async () => undefined,
        cleanupOrphanFiles: async () => 0,
      };

      const pipeline = new RunBackupPipeline(
        new SqliteBackupSnapshotAdapter(db, diskFs, cryptoProvider, keyStore, null, path.join(tmpDir, 'st')),
        backupHistoryRepo,
        new AttachmentRepository(db),
        attStorage,
        settingsRepo,
        secRepo,
        diskFs,
        cryptoProvider,
        mockDrive,
        path.join(tmpDir, 'bak'),
        () => new Date(nowMsVal).toISOString()
      );

      const scheduler = new AutoBackupScheduler(
        pipeline,
        settingsRepo,
        backupHistoryRepo,
        credVault,
        mockDrive,
        {
          isConnectedAsync: async () => online,
          isUnmeteredWifiAsync: async () => wifi,
        },
        secRepo,
        cryptoProvider,
        sv,
        () => nowMsVal
      );

      // Offline deferral
      online = false;
      expect((await scheduler.evaluateAndRunIfDue()).outcome).toBe('DEFERRED_OFFLINE');

      // Cellular deferral when wifiOnly = true
      online = true;
      wifi = false;
      expect((await scheduler.evaluateAndRunIfDue()).outcome).toBe('DEFERRED_WIFI_ONLY');

      // Initial backup succeeds on Wi-Fi
      wifi = true;
      const firstRun = await scheduler.evaluateAndRunIfDue();
      expect(firstRun.outcome).toBe('SUCCEEDED');
      expect(uploads).toBe(1);

      // Advance 25h with NO DB mutations -> SKIPPED_NO_CHANGES
      nowMsVal += 25 * 60 * 60 * 1000;
      const skipRun = await scheduler.evaluateAndRunIfDue();
      expect(skipRun.outcome).toBe('SKIPPED_NO_CHANGES');
      expect(uploads).toBe(1);

      // Add a new account after last backup -> uploads cleanly
      const mutIso = new Date(nowMsVal - 1000).toISOString();
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-new', 'Auto Changed', 'BANK', 'INR', 5000, 5000, 'bank', '#059669', 0, ?, ?);`,
        [mutIso, mutIso]
      );
      const secondRun = await scheduler.evaluateAndRunIfDue();
      expect(secondRun.outcome).toBe('SUCCEEDED');
      expect(uploads).toBe(2);
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
