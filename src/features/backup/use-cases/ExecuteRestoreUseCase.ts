import { RestoreError } from '@core/errors/AppError';
import { Logger } from '@core/logging/Logger';
import type { SQLiteConnection } from '@database/types';
import {
  bytesToHex,
  type NativeCryptoProvider,
} from '@infra/crypto/CryptoService';
import {
  decryptFzbakToPayload,
  type FzbakKeySlotType,
} from '@infra/crypto/ChunkedArchiveFormat';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import {
  RestoreStateStore,
  type RestoreMarkerState,
} from '@infra/storage/RestoreStateStore';
import type { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  assertSupportedManifestCompatibility,
  MAX_BACKUP_ARCHIVE_FILE_BYTES,
  type BackupManifest,
} from '../domain/BackupManifestPolicy';
import { ZipArchiveService } from '../services/ZipArchiveService';

export interface VerifiedRestorePreview {
  readonly archiveName: string;
  readonly archiveSizeBytes: number;
  readonly verifiedSlotType: FzbakKeySlotType;
  readonly manifest: BackupManifest;
  readonly snapshotDbBytes: Uint8Array;
  readonly attachmentFiles: ReadonlyMap<string, Uint8Array>;
}

export interface ExecuteRestoreResult {
  readonly archiveName: string;
  readonly restoredSchemaVersion: number;
  readonly currentAppSchemaVersion: number;
  readonly attachmentsRestoredCount: number;
  readonly recordCounts: BackupManifest['recordCounts'];
}

export interface AtomicRestoreEnvironment {
  readonly fs: FileSystemPort;
  readonly crypto: NativeCryptoProvider;
  readonly currentAppSchemaVersion: number;
  readonly liveDbPath: string;
  readonly attachmentsRootDir: string;
  readonly restoreMarkerPath: string;
  readonly safetyDirPath: string;
  readonly getLiveConnection: () => SQLiteConnection;
  readonly closeLiveContainer: () => Promise<void>;
  readonly verifyAndRekeyStagedDb: (params: {
    readonly stagedDbFilePath: string;
    readonly snapshotKeyHex: string | null;
  }) => Promise<void>;
  readonly reopenAndMigrateLiveContainer: () => Promise<{
    readonly schemaVersion: number;
    readonly securityEventRepo: SecurityEventRepository;
  }>;
  readonly getSecurityEventRepoBeforeSwap?: () => SecurityEventRepository;
}

/**
 * Two-stage crash-safe `.fzbak` atomic restore engine (`FEAT-14-02` / `NFR-REL-004`).
 * Stage A decrypts & verifies SHA-256 + schema compatibility into memory/manifest preview
 * BEFORE mutating the live vault.
 * Stage B persists `restore_state.json`, creates a consistent `safety.db` + attachments
 * copy, verifies & rekeys the staged DB, swaps atomically, migrates forward (`v1/v2 -> v3`),
 * and rolls back to safety copy on any error.
 */
export class ExecuteRestoreUseCase {
  private readonly zipService: ZipArchiveService;

  constructor(private readonly env: AtomicRestoreEnvironment) {
    this.zipService = new ZipArchiveService(env.crypto);
  }

  async decryptAndPreviewBackup(params: {
    readonly archiveName: string;
    readonly archiveBytes: Uint8Array;
    readonly passphraseOrRecoveryKey: string;
  }): Promise<VerifiedRestorePreview> {
    if (params.archiveBytes.byteLength === 0) {
      throw new RestoreError('Selected .fzbak backup file is empty.');
    }
    if (params.archiveBytes.byteLength > MAX_BACKUP_ARCHIVE_FILE_BYTES) {
      throw new RestoreError(
        `Backup file exceeds maximum supported archive size (${MAX_BACKUP_ARCHIVE_FILE_BYTES} bytes).`
      );
    }

    const decrypted = await decryptFzbakToPayload({
      archiveBytes: params.archiveBytes,
      secret: params.passphraseOrRecoveryKey,
      crypto: this.env.crypto,
    });

    const unpacked = await this.zipService.unpackAndVerifyBackupZip(decrypted.plaintext);
    assertSupportedManifestCompatibility(
      unpacked.manifest,
      this.env.currentAppSchemaVersion
    );

    return {
      archiveName: params.archiveName,
      archiveSizeBytes: params.archiveBytes.byteLength,
      verifiedSlotType: decrypted.verifiedSlotType,
      manifest: unpacked.manifest,
      snapshotDbBytes: unpacked.snapshotDbBytes,
      attachmentFiles: unpacked.attachmentFiles,
    };
  }

  async executeVerifiedRestore(
    preview: VerifiedRestorePreview
  ): Promise<ExecuteRestoreResult> {
    const fs = this.env.fs;
    if (!fs.writeBytesAtomic) {
      throw new RestoreError('Binary file storage write support is unavailable for restore.');
    }

    const safetyDir = this.env.safetyDirPath.replace(/\/+$/, '');
    const safetyDbPath = `${safetyDir}/safety_live.db`;
    const safetyAttachmentsDir = `${safetyDir}/safety_attachments`;
    const stagedDbPath = `${safetyDir}/restore_staged.db`;
    const restoreStore = new RestoreStateStore(fs, this.env.restoreMarkerPath, this.env.crypto);

    const logPreSwap = this.env.getSecurityEventRepoBeforeSwap?.();
    if (logPreSwap) {
      const startId = generateUuidV4(await this.env.crypto.randomBytes(16));
      await logPreSwap
        .appendEvent(
          startId,
          'RESTORE_STARTED',
          `Atomic restore initiated from ${preview.archiveName} (schema v${preview.manifest.schemaVersion}).`
        )
        .catch(() => undefined);
    }

    await fs.ensureDirectory(safetyDir);
    await fs.writeBytesAtomic(stagedDbPath, preview.snapshotDbBytes);

    // Fail-closed BEFORE closing live database: verify & rekey staged SQLCipher DB.
    try {
      await this.env.verifyAndRekeyStagedDb({
        stagedDbFilePath: stagedDbPath,
        snapshotKeyHex: preview.manifest.plaintextSnapshotKeyHex,
      });
    } catch (verifyErr) {
      await fs.deleteFileIfExists(stagedDbPath).catch(() => undefined);
      throw new RestoreError(
        'Verified backup snapshot could not be opened or re-keyed cleanly. Your live vault was left untouched.',
        verifyErr instanceof Error ? verifyErr.message : undefined
      );
    }

    // Export consistent pre-restore safety snapshot of current live database + attachments.
    const liveExists = await fs.exists(this.env.liveDbPath);
    if (liveExists) {
      const liveConn = this.env.getLiveConnection();
      if (typeof liveConn.exportConsistentSnapshotAsync === 'function') {
        await liveConn.exportConsistentSnapshotAsync(safetyDbPath);
      } else {
        await fs.copyFile(this.env.liveDbPath, safetyDbPath);
      }
      if (await fs.exists(this.env.attachmentsRootDir) && fs.copyDirectoryRecursive) {
        await fs.ensureDirectory(safetyAttachmentsDir);
        await fs.copyDirectoryRecursive(this.env.attachmentsRootDir, safetyAttachmentsDir);
      }
    }

    let safetyShaHex: string | undefined;
    if (liveExists && fs.readBytes && (await fs.exists(safetyDbPath))) {
      const safetyBytes = await fs.readBytes(safetyDbPath);
      safetyShaHex = bytesToHex(await this.env.crypto.sha256(safetyBytes));
    }

    const marker: RestoreMarkerState = await restoreStore.writeInProgress({
      safetyDbPath,
      liveDbPath: this.env.liveDbPath,
      targetArchiveName: preview.archiveName,
      safetyDirPath: safetyDir,
      safetyAttachmentsDir,
      attachmentsRootDir: this.env.attachmentsRootDir,
      safetyDbSha256Hex: safetyShaHex,
      liveHadDatabase: liveExists,
    });

    await this.env.closeLiveContainer();

    try {
      // Atomic database swap + sidecar removal.
      await fs.deleteFileIfExists(`${this.env.liveDbPath}-wal`).catch(() => undefined);
      await fs.deleteFileIfExists(`${this.env.liveDbPath}-shm`).catch(() => undefined);
      await fs.deleteFileIfExists(`${this.env.liveDbPath}-journal`).catch(() => undefined);

      const liveParentIdx = this.env.liveDbPath.lastIndexOf('/');
      if (liveParentIdx > 0) {
        await fs.ensureDirectory(this.env.liveDbPath.slice(0, liveParentIdx));
      }
      await fs.copyFile(stagedDbPath, this.env.liveDbPath);
      await fs.deleteFileIfExists(stagedDbPath).catch(() => undefined);

      // Atomic attachments directory replacement matching manifest.
      if (fs.deleteDirectoryIfExists) {
        await fs.deleteDirectoryIfExists(this.env.attachmentsRootDir).catch(() => undefined);
      }
      const normAttRoot = this.env.attachmentsRootDir.replace(/\/+$/, '');
      await fs.ensureDirectory(normAttRoot);
      for (const [relPath, fileBytes] of preview.attachmentFiles.entries()) {
        const dstUri = `${normAttRoot}/${relPath.replace(/^\/+/, '')}`;
        const lastSlash = dstUri.lastIndexOf('/');
        if (lastSlash > 0) {
          await fs.ensureDirectory(dstUri.slice(0, lastSlash));
        }
        await fs.writeBytesAtomic(dstUri, fileBytes);
      }

      // Reopen & auto-migrate (e.g. v1/v2 -> v3) + verify FK integrity inside reopen.
      const reopened = await this.env.reopenAndMigrateLiveContainer();

      await restoreStore.clearCompletedRestore(marker);

      const doneId = generateUuidV4(await this.env.crypto.randomBytes(16));
      await reopened.securityEventRepo
        .appendEvent(
          doneId,
          'RESTORE_COMPLETED',
          `Restored ${preview.archiveName} cleanly (manifest schema v${preview.manifest.schemaVersion} -> v${reopened.schemaVersion}).`
        )
        .catch(() => undefined);

      Logger.info('Restore', 'Atomic backup restore succeeded.', {
        archiveName: preview.archiveName,
        sourceSchema: preview.manifest.schemaVersion,
        targetSchema: reopened.schemaVersion,
        attachmentsCount: preview.attachmentFiles.size,
      });

      return {
        archiveName: preview.archiveName,
        restoredSchemaVersion: preview.manifest.schemaVersion,
        currentAppSchemaVersion: reopened.schemaVersion,
        attachmentsRestoredCount: preview.attachmentFiles.size,
        recordCounts: preview.manifest.recordCounts,
      };
    } catch (swapOrMigrationErr) {
      await fs.deleteFileIfExists(stagedDbPath).catch(() => undefined);
      await restoreStore.markRollbackPending(marker).catch(() => undefined);
      await restoreStore.recoverInterruptedRestoreIfNeeded().catch(() => undefined);

      try {
        const recovered = await this.env.reopenAndMigrateLiveContainer();
        const rbId = generateUuidV4(await this.env.crypto.randomBytes(16));
        await recovered.securityEventRepo
          .appendEvent(
            rbId,
            'RESTORE_ROLLED_BACK',
            `Restore of ${preview.archiveName} failed and rolled back cleanly to pre-restore vault.`
          )
          .catch(() => undefined);
      } catch {
        // Startup marker rollback already restored safety copy if live DB couldn't reopen.
      }

      throw new RestoreError(
        'Backup restore failed and was safely rolled back to your previous database.',
        swapOrMigrationErr instanceof Error ? swapOrMigrationErr.message : undefined
      );
    }
  }
}
