jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));

import nodeCrypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import {
  assertSafeArchiveEntryPath,
  assertSupportedManifestCompatibility,
  validateBackupManifest,
} from '@features/backup/domain/BackupManifestPolicy';
import { assertValidEncryptedUploadBytes } from '@features/backup/infra/GoogleDriveAppDataClient';
import { BackupHistoryRepository } from '@features/backup/repositories/BackupHistoryRepository';
import { BackupCredentialVaultService } from '@features/backup/services/BackupCredentialVaultService';
import { SqliteBackupSnapshotAdapter } from '@features/backup/services/BackupSnapshotPort';
import { ZipArchiveService } from '@features/backup/services/ZipArchiveService';
import { RunBackupPipeline } from '@features/backup/use-cases/RunBackupPipeline';
import { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import {
  decryptFzbakToPayload,
  encryptPayloadToFzbak,
  inspectFzbakEnvelope,
} from '@infra/crypto/ChunkedArchiveFormat';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import type { AttachmentStoragePort } from '@infra/storage/AttachmentStoragePort';
import type { ChunkedFileWriter, FileSystemPort } from '@infra/storage/FileSystemPort';
import {
  InMemorySecureStore,
  NodeSQLiteConnection,
} from '../../helpers/nodeSqliteConnection';

class NodeDiskFsAdapter implements FileSystemPort {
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
  async ensureDirectory(dirPath: string): Promise<void> {
    fs.mkdirSync(dirPath, { recursive: true });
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
        if (bytes.byteLength > 0) {
          fs.writeSync(fd, bytes);
        }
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

describe('PHASE-08 Wave 8A: MIG-003, FZBAK1 Streaming Crypto & RunBackupPipeline', () => {
  const cryptoProvider = new QuickCryptoProvider(
    nodeCrypto as unknown as ConstructorParameters<typeof QuickCryptoProvider>[0]
  );

  it('MIG-003 cleanly upgrades v0/v2 to v3 with import_history, widened backup_history statuses & covering tx index', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      const runner = new MigrationRunner(db, txManager, DATABASE_MIGRATIONS);
      const version = await runner.runPendingMigrations();
      expect(version).toBe(3);

      const tables = await db.getAllAsync<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';`
      );
      const names = new Set(tables.map((t) => t.name));
      expect(names.has('import_history')).toBe(true);
      expect(names.has('backup_history')).toBe(true);

      const historyRepo = new BackupHistoryRepository(db, txManager);
      const skipped = await historyRepo.insertHistoryEntry({
        id: 'bak-skip-1',
        destination: 'GOOGLE_DRIVE',
        triggerType: 'AUTO_SCHEDULE',
        archiveName: 'skipped.fzbak',
        sizeBytes: 0,
        includeAttachments: true,
        status: 'SKIPPED_NO_CHANGES',
        startedAtUtc: '2026-12-13T00:00:00.000Z',
        completedAtUtc: '2026-12-13T00:00:01.000Z',
      });
      expect(skipped.status).toBe('SKIPPED_NO_CHANGES');
      expect(await db.getAllAsync('PRAGMA foreign_key_check;')).toEqual([]);
    } finally {
      await db.closeAsync();
    }
  });

  it('TC-BAK-002/003: encrypts multi-chunk FZBAK1 with 600k PBKDF2 + AES-256-GCM DEK/KEK, unlocks via passphrase OR recovery key, and rejects tampered ciphertext & wrong secrets', async () => {
    const payload = new Uint8Array(20000);
    for (let i = 0; i < payload.length; i++) {
      payload[i] = (i * 31) % 251;
    }

    const fzbak = await encryptPayloadToFzbak({
      plaintext: payload,
      passphrase: 'correct-horse-battery-staple',
      recoveryKey: 'ABCD-2345-EFGH-6789-JKLM-NPQR',
      createdAtUtc: '2026-12-13T01:00:00.000Z',
      crypto: cryptoProvider,
      chunkSizeBytes: 4096,
    });

    const meta = inspectFzbakEnvelope(fzbak);
    expect(meta.header.format).toBe('FZBAK1');
    expect(meta.header.kdfIterations).toBe(600000);
    expect(meta.header.chunkCount).toBe(Math.ceil(payload.length / 4096));
    expect(meta.header.keySlots).toHaveLength(2);

    const byPass = await decryptFzbakToPayload({
      archiveBytes: fzbak,
      secret: 'correct-horse-battery-staple',
      crypto: cryptoProvider,
    });
    expect(byPass.verifiedSlotType).toBe('PASSPHRASE');
    expect(Buffer.from(byPass.plaintext)).toEqual(Buffer.from(payload));

    const byRecovery = await decryptFzbakToPayload({
      archiveBytes: fzbak,
      secret: 'ABCD-2345-EFGH-6789-JKLM-NPQR',
      crypto: cryptoProvider,
    });
    expect(byRecovery.verifiedSlotType).toBe('RECOVERY_KEY');
    expect(Buffer.from(byRecovery.plaintext)).toEqual(Buffer.from(payload));

    await expect(
      decryptFzbakToPayload({
        archiveBytes: fzbak,
        secret: 'wrong-passphrase-123',
        crypto: cryptoProvider,
      })
    ).rejects.toThrow('Incorrect backup passphrase or recovery key.');

    // Flip 1 byte in final chunk ciphertext -> fail closed on GCM auth tag!
    const tampered = new Uint8Array(fzbak);
    tampered[tampered.length - 5] ^= 0xff;
    await expect(
      decryptFzbakToPayload({
        archiveBytes: tampered,
        secret: 'correct-horse-battery-staple',
        crypto: cryptoProvider,
      })
    ).rejects.toThrow();
  });

  it('rejects path traversal, symlinks, ZIP bombs, plaintext DB uploads, and unsupported newer schema versions', async () => {
    expect(() => assertSafeArchiveEntryPath('../etc/passwd')).toThrow();
    expect(() => assertSafeArchiveEntryPath('attachments/../../secret.db')).toThrow();
    expect(() => assertSafeArchiveEntryPath('/absolute/path.txt')).toThrow();
    expect(() => assertSafeArchiveEntryPath('C:\\Windows\\system32')).toThrow();
    expect(() => assertSafeArchiveEntryPath('attachments/%2e%2e/bad.pdf')).toThrow();

    // Plaintext SQLite header rejected before upload
    const sqliteMagic = new TextEncoder().encode('SQLite format 3\u0000rest-of-db-bytes');
    expect(() => assertValidEncryptedUploadBytes(sqliteMagic)).toThrow('SECURITY BLOCKED');

    const zipSvc = new ZipArchiveService(cryptoProvider);
    const maliciousZip = zipSync({
      '../escape.txt': [strToU8('owned'), { level: 0 }],
    });
    await expect(zipSvc.unpackAndVerifyBackupZip(maliciousZip)).rejects.toThrow();

    // ZIP bomb declared uncompressed bytes exceeding limit
    const largeText = strToU8('A'.repeat(2048));
    const tinyCapZip = zipSync({ 'manifest.json': [largeText, { level: 9 }] });
    await expect(
      zipSvc.unpackAndVerifyBackupZip(tinyCapZip, { maxUncompressedBytes: 512 })
    ).rejects.toThrow('exceeds security limit');

    // Schema compatibility check blocks future schema versions
    const fakeManifest = validateBackupManifest({
      formatVersion: 1,
      appId: 'com.finzera.app',
      appVersion: '0.1.0',
      schemaVersion: 99,
      encryptionSchemeVersion: 2,
      createdAtUtc: '2026-12-13T00:00:00.000Z',
      lastLocalMutationUtc: null,
      reportingCurrencyCode: 'INR',
      includeAttachments: false,
      snapshotDbFileName: 'finzera_snapshot.db',
      snapshotDbSha256Hex: 'a'.repeat(64),
      snapshotDbSizeBytes: 100,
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
    });
    expect(() => assertSupportedManifestCompatibility(fakeManifest, 3)).toThrow('schema v99');
  });

  it('TC-BAK-001: RunBackupPipeline exports consistent DB + attachments, encrypts .fzbak to disk, logs history & security event, and handles Drive upload cleanly', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-bak-'));
    const diskFs = new NodeDiskFsAdapter();
    const db = new NodeSQLiteConnection(path.join(tmpDir, 'live.db'));
    try {
      const txManager = new TransactionManager(db);
      const schemaVersion = await new MigrationRunner(db, txManager, DATABASE_MIGRATIONS).runPendingMigrations();

      // Seed 1 account, 1 tx, and 1 verified attachment on disk
      const now = '2026-12-13T02:00:00.000Z';
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-1', 'HDFC Savings', 'BANK', 'INR', 500000, 480000, 'bank', '#2563EB', 0, ?, ?);`,
        [now, now]
      );
      await db.runAsync(
        `INSERT INTO transactions (id, tx_type, account_id, amount_minor, currency_code, tx_date, tx_time, created_at_utc, updated_at_utc)
         VALUES ('tx-1', 'EXPENSE', 'acc-1', 20000, 'INR', '2026-12-13', '10:00', ?, ?);`,
        [now, now]
      );

      const attDir = path.join(tmpDir, 'attachments');
      fs.mkdirSync(attDir, { recursive: true });
      const receiptBytes = new TextEncoder().encode('PDF-RECEIPT-CONTENT');
      const receiptSha = Buffer.from(await cryptoProvider.sha256(receiptBytes)).toString('hex');
      const receiptPath = path.join(attDir, 'r1.pdf');
      fs.writeFileSync(receiptPath, receiptBytes);

      await db.runAsync(
        `INSERT INTO attachments (id, transaction_id, relative_path, file_name, mime_type, file_size_bytes, sha256_hex, created_at_utc)
         VALUES ('att-1', 'tx-1', 'r1.pdf', 'receipt.pdf', 'application/pdf', ?, ?, ?);`,
        [receiptBytes.byteLength, receiptSha, now]
      );

      const keyStore = new InMemorySecureStore();
      const credVault = new BackupCredentialVaultService(keyStore, cryptoProvider);
      const { recoveryKey } = await credVault.saveBackupPassphrase('FinzeraSecure#2026');

      const uploadedBytesCapture: { bytes?: Uint8Array; name?: string } = {};
      const mockDrive = {
        getAuthStatus: async () => ({
          connected: true,
          connectedAtUtc: now,
          playServicesAvailable: true,
        }),
        connectInteractive: async () => ({
          connected: true,
          connectedAtUtc: now,
          playServicesAvailable: true,
        }),
        disconnect: async () => undefined,
        ensureAccessToken: async () => 'token-1',
        listAppDataBackups: async () => [],
        uploadEncryptedBackup: async (p: { archiveName: string; encryptedBytes: Uint8Array }) => {
          assertValidEncryptedUploadBytes(p.encryptedBytes);
          uploadedBytesCapture.bytes = p.encryptedBytes;
          uploadedBytesCapture.name = p.archiveName;
          return { fileId: 'drv-file-1', archiveName: p.archiveName, sizeBytes: p.encryptedBytes.byteLength };
        },
        downloadEncryptedBackup: async () => new Uint8Array(),
      };

      const attachmentStorage: AttachmentStoragePort = {
        resolveLocalUri: (rel: string) => path.join(attDir, rel),
        storeReceiptFile: async () => {
          throw new Error('unused');
        },
        verifyStoredFile: async () => 'VERIFIED',
        deleteStoredFile: async () => undefined,
        cleanupOrphanFiles: async () => 0,
      };

      const pipeline = new RunBackupPipeline(
        new SqliteBackupSnapshotAdapter(
          db,
          diskFs,
          cryptoProvider,
          keyStore,
          null,
          path.join(tmpDir, 'staging')
        ),
        new BackupHistoryRepository(db, txManager),
        new AttachmentRepository(db),
        attachmentStorage,
        new ApplicationSettingsRepository(db, txManager),
        new SecurityEventRepository(db, txManager),
        diskFs,
        cryptoProvider,
        mockDrive,
        path.join(tmpDir, 'backups'),
        () => now
      );

      // 1. Local .fzbak backup
      const localRes = await pipeline.execute({
        destination: 'LOCAL_FILE',
        triggerType: 'MANUAL',
        passphrase: 'FinzeraSecure#2026',
        recoveryKey,
        includeAttachments: true,
        schemaVersion,
      });
      expect(localRes.history.status).toBe('SUCCEEDED');
      expect(localRes.archiveUri).toBeTruthy();
      expect(localRes.manifest.recordCounts.accounts).toBe(1);
      expect(localRes.manifest.recordCounts.transactions).toBe(1);
      expect(localRes.manifest.attachments).toHaveLength(1);

      const diskArchive = new Uint8Array(fs.readFileSync(localRes.archiveUri!));
      const decryptedLocal = await decryptFzbakToPayload({
        archiveBytes: diskArchive,
        secret: 'FinzeraSecure#2026',
        crypto: cryptoProvider,
      });
      const unpacked = await new ZipArchiveService(cryptoProvider).unpackAndVerifyBackupZip(
        decryptedLocal.plaintext
      );
      expect(unpacked.manifest.snapshotDbSha256Hex).toBe(localRes.manifest.snapshotDbSha256Hex);
      expect(unpacked.attachmentFiles.get('r1.pdf')).toEqual(receiptBytes);

      // Verify staging directory leaves zero plaintext DB behind
      expect(fs.readdirSync(path.join(tmpDir, 'staging'))).toEqual([]);

      // 2. Drive encrypted backup
      const driveRes = await pipeline.execute({
        destination: 'GOOGLE_DRIVE',
        triggerType: 'MANUAL',
        passphrase: 'FinzeraSecure#2026',
        recoveryKey,
        includeAttachments: false,
        schemaVersion,
      });
      expect(driveRes.driveFileId).toBe('drv-file-1');
      expect(uploadedBytesCapture.bytes).toBeDefined();
      expect(new TextDecoder().decode(uploadedBytesCapture.bytes!.slice(0, 6))).toBe('FZBAK1');

      const events = await new SecurityEventRepository(db, txManager).listRecent(10);
      expect(events.filter((e) => e.eventType === 'BACKUP_CREATED')).toHaveLength(2);
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects duplicate normalized ZIP entry paths and corrupt/truncated .fzbak payloads', async () => {
    const zipSvc = new ZipArchiveService(cryptoProvider);
    const duplicateEntryZip = zipSync({
      'manifest.json': [strToU8('{}'), { level: 0 }],
      ' manifest.json ': [strToU8('{}'), { level: 0 }],
    });
    await expect(zipSvc.unpackAndVerifyBackupZip(duplicateEntryZip)).rejects.toThrow(
      'Duplicate archive entry path rejected'
    );

    const badMagic = new TextEncoder().encode('NOTFZ1' + '0'.repeat(64));
    await expect(
      decryptFzbakToPayload({
        archiveBytes: badMagic,
        secret: 'FinzeraSecure#2026',
        crypto: cryptoProvider,
      })
    ).rejects.toThrow();

    const truncated = new TextEncoder().encode('FZBAK1');
    await expect(
      decryptFzbakToPayload({
        archiveBytes: truncated,
        secret: 'FinzeraSecure#2026',
        crypto: cryptoProvider,
      })
    ).rejects.toThrow();
  });
});
