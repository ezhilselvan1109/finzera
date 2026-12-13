import { BackupError, ValidationError } from '@core/errors/AppError';
import { Logger } from '@core/logging/Logger';
import type { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { bytesToHex, type NativeCryptoProvider } from '@infra/crypto/CryptoService';
import { streamEncryptFzbakArchive } from '@infra/crypto/ChunkedArchiveFormat';
import type { AttachmentStoragePort } from '@infra/storage/AttachmentStoragePort';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  BACKUP_ENCRYPTION_SCHEME_VERSION,
  BACKUP_MANIFEST_FORMAT_VERSION,
  BACKUP_SNAPSHOT_FILENAME,
  buildBackupArchiveFileName,
  validateBackupPassphrase,
  type BackupAttachmentManifestEntry,
  type BackupManifest,
} from '../domain/BackupManifestPolicy';
import {
  assertValidEncryptedUploadBytes,
  type GoogleDrivePort,
} from '../infra/GoogleDriveAppDataClient';
import type {
  BackupDestination,
  BackupHistoryRecord,
  BackupHistoryRepository,
  BackupTriggerType,
} from '../repositories/BackupHistoryRepository';
import type { BackupSnapshotPort } from '../services/BackupSnapshotPort';
import { ZipArchiveService } from '../services/ZipArchiveService';

export interface RunBackupRequest {
  readonly destination: BackupDestination;
  readonly triggerType: BackupTriggerType;
  readonly passphrase: string;
  readonly recoveryKey?: string | null;
  readonly includeAttachments: boolean;
  readonly appVersion?: string;
  readonly schemaVersion: number;
  readonly outputFileUri?: string;
  readonly maxDriveRetainedCount?: number;
}

export interface RunBackupResult {
  readonly history: BackupHistoryRecord;
  readonly archiveName: string;
  readonly archiveUri: string | null;
  readonly driveFileId: string | null;
  readonly sizeBytes: number;
  readonly manifest: BackupManifest;
}

export class RunBackupPipeline {
  private readonly zipService: ZipArchiveService;

  constructor(
    private readonly snapshotPort: BackupSnapshotPort,
    private readonly backupHistoryRepo: BackupHistoryRepository,
    private readonly attachmentRepo: AttachmentRepository,
    private readonly attachmentStorage: AttachmentStoragePort,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly securityEventRepo: SecurityEventRepository,
    private readonly fs: FileSystemPort,
    private readonly crypto: NativeCryptoProvider,
    private readonly driveClient: GoogleDrivePort | null,
    private readonly localBackupDirUri: string,
    private readonly nowUtc: () => string = () => new Date().toISOString()
  ) {
    this.zipService = new ZipArchiveService(crypto);
  }

  async execute(req: RunBackupRequest): Promise<RunBackupResult> {
    const validPassphrase = validateBackupPassphrase(req.passphrase, 'Backup encryption passphrase');
    const startedAtUtc = this.nowUtc();
    const archiveName = buildBackupArchiveFileName(startedAtUtc);
    const historyId = generateUuidV4(await this.crypto.randomBytes(16));

    await this.backupHistoryRepo.insertHistoryEntry({
      id: historyId,
      destination: req.destination,
      triggerType: req.triggerType,
      archiveName,
      sizeBytes: 0,
      includeAttachments: req.includeAttachments,
      status: 'IN_PROGRESS',
      schemaVersion: req.schemaVersion,
      encryptionSchemeVersion: BACKUP_ENCRYPTION_SCHEME_VERSION,
      startedAtUtc,
    });

    const cleanDir = this.localBackupDirUri.replace(/\/+$/, '');
    const targetUri =
      req.outputFileUri ?? `${cleanDir}/${archiveName}`;

    try {
      const [snapshot, prefs, lastLocalMutationUtc, counts] = await Promise.all([
        this.snapshotPort.exportConsistentSnapshot(),
        this.settingsRepo.loadPreferences(),
        this.settingsRepo.getLastLocalMutationUtc(),
        this.backupHistoryRepo.countRecordsForManifest(),
      ]);

      const attachmentManifestEntries: BackupAttachmentManifestEntry[] = [];
      const attachmentPayloads: Array<{ zipEntryPath: string; bytes: Uint8Array }> = [];

      if (req.includeAttachments) {
        const activeRows = await this.attachmentRepo.listAllActive();
        for (const row of activeRows) {
          const uri = this.attachmentStorage.resolveLocalUri(row.relativePath);
          const exists = await this.fs.exists(uri);
          if (!exists || !this.fs.readBytes) {
            continue;
          }
          const bytes = await this.fs.readBytes(uri);
          const sha256Hex = bytesToHex(await this.crypto.sha256(bytes));
          if (sha256Hex !== row.sha256Hex.toLowerCase()) {
            throw new BackupError(
              `Attachment integrity check failed before backup for "${row.fileName}".`
            );
          }
          const zipEntryPath = `attachments/${row.relativePath.replace(/^\/+/, '')}`;
          attachmentManifestEntries.push({
            id: row.id,
            transactionId: row.transactionId,
            relativePath: row.relativePath,
            zipEntryPath,
            fileName: row.fileName ?? row.relativePath.split('/').pop() ?? row.id,
            mimeType: row.mimeType,
            fileSizeBytes: bytes.byteLength,
            sha256Hex,
          });
          attachmentPayloads.push({ zipEntryPath, bytes });
        }
      }

      const manifest: BackupManifest = {
        formatVersion: BACKUP_MANIFEST_FORMAT_VERSION,
        appId: 'com.finzera.app',
        appVersion: req.appVersion ?? '0.1.0',
        schemaVersion: req.schemaVersion,
        encryptionSchemeVersion: BACKUP_ENCRYPTION_SCHEME_VERSION,
        createdAtUtc: startedAtUtc,
        lastLocalMutationUtc,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        includeAttachments: req.includeAttachments,
        snapshotDbFileName: BACKUP_SNAPSHOT_FILENAME,
        snapshotDbSha256Hex: snapshot.snapshotSha256Hex,
        snapshotDbSizeBytes: snapshot.snapshotSizeBytes,
        plaintextSnapshotKeyHex: snapshot.plaintextSnapshotKeyHex,
        recordCounts: counts,
        attachments: attachmentManifestEntries,
      };

      const zipBundle = await this.zipService.createBackupZipBundle({
        manifest,
        snapshotDbBytes: snapshot.snapshotBytes,
        attachments: attachmentPayloads,
      });

      await this.fs.ensureDirectory(cleanDir);
      let encryptedBytesForDrive: Uint8Array | null = null;
      let writtenSize = 0;

      if (this.fs.openChunkWriter) {
        const writer = await this.fs.openChunkWriter(targetUri);
        const driveChunks: Uint8Array[] = [];
        try {
          await streamEncryptFzbakArchive({
            totalPlaintextBytes: zipBundle.zipBytes.byteLength,
            plaintextSha256Hex: zipBundle.sha256Hex,
            async readPlaintextChunks(chunkSize, onChunk) {
              for (let off = 0; off < zipBundle.zipBytes.byteLength; off += chunkSize) {
                await onChunk(
                  zipBundle.zipBytes.subarray(
                    off,
                    Math.min(off + chunkSize, zipBundle.zipBytes.byteLength)
                  )
                );
              }
            },
            async writeOutputBytes(chunk) {
              await writer.write(chunk);
              writtenSize += chunk.byteLength;
              if (req.destination === 'GOOGLE_DRIVE') {
                driveChunks.push(chunk);
              }
            },
            passphrase: validPassphrase,
            recoveryKey: req.recoveryKey ?? null,
            createdAtUtc: startedAtUtc,
            crypto: this.crypto,
          });
          await writer.commit();
        } catch (streamErr) {
          await writer.abort().catch(() => undefined);
          throw streamErr;
        }
        if (req.destination === 'GOOGLE_DRIVE') {
          encryptedBytesForDrive = concatChunks(driveChunks, writtenSize);
        }
      } else if (this.fs.writeBytesAtomic) {
        const parts: Uint8Array[] = [];
        await streamEncryptFzbakArchive({
          totalPlaintextBytes: zipBundle.zipBytes.byteLength,
          plaintextSha256Hex: zipBundle.sha256Hex,
          async readPlaintextChunks(chunkSize, onChunk) {
            for (let off = 0; off < zipBundle.zipBytes.byteLength; off += chunkSize) {
              await onChunk(
                zipBundle.zipBytes.subarray(
                  off,
                  Math.min(off + chunkSize, zipBundle.zipBytes.byteLength)
                )
              );
            }
          },
          async writeOutputBytes(chunk) {
            parts.push(chunk);
            writtenSize += chunk.byteLength;
          },
          passphrase: validPassphrase,
          recoveryKey: req.recoveryKey ?? null,
          createdAtUtc: startedAtUtc,
          crypto: this.crypto,
        });
        const fullArchive = concatChunks(parts, writtenSize);
        assertValidEncryptedUploadBytes(fullArchive);
        await this.fs.writeBytesAtomic(targetUri, fullArchive);
        encryptedBytesForDrive = fullArchive;
      } else {
        throw new BackupError('Binary storage write support is unavailable.');
      }

      if (this.fs.readBytes) {
        const prefix = (await this.fs.readBytes(targetUri)).slice(0, 16);
        assertValidEncryptedUploadBytes(prefix);
      }

      let driveFileId: string | null = null;
      let archiveUri: string | null = targetUri;

      if (req.destination === 'GOOGLE_DRIVE') {
        if (!this.driveClient) {
          throw new ValidationError('Google Drive client is not configured.');
        }
        if (!encryptedBytesForDrive && this.fs.readBytes) {
          encryptedBytesForDrive = await this.fs.readBytes(targetUri);
        }
        if (!encryptedBytesForDrive) {
          throw new BackupError('Unable to read encrypted .fzbak bytes for Google Drive upload.');
        }
        assertValidEncryptedUploadBytes(encryptedBytesForDrive);
        const uploaded = await this.driveClient.uploadEncryptedBackup({
          archiveName,
          encryptedBytes: encryptedBytesForDrive,
          maxRetainedCount: req.maxDriveRetainedCount ?? 10,
        });
        driveFileId = uploaded.fileId;
        // Remove staging copy inside local backups dir if only Drive was targeted cleanly.
        if (!req.outputFileUri) {
          await this.fs.deleteFileIfExists(targetUri).catch(() => undefined);
          archiveUri = null;
        }
      }

      const completedAtUtc = this.nowUtc();
      await this.backupHistoryRepo.markOutcome({
        id: historyId,
        status: 'SUCCEEDED',
        archiveName,
        driveFileId,
        sizeBytes: writtenSize,
        schemaVersion: req.schemaVersion,
        encryptionSchemeVersion: BACKUP_ENCRYPTION_SCHEME_VERSION,
        plaintextSha256Hex: zipBundle.sha256Hex,
        completedAtUtc,
      });

      const eventId = generateUuidV4(await this.crypto.randomBytes(16));
      await this.securityEventRepo.appendEvent(
        eventId,
        'BACKUP_CREATED',
        `${req.destination} encrypted backup completed (${archiveName}).`
      );

      Logger.info('Backup', 'Encrypted backup created.', {
        destination: req.destination,
        triggerType: req.triggerType,
        sizeBytes: writtenSize,
        includeAttachments: req.includeAttachments,
      });

      const history = await this.backupHistoryRepo.findById(historyId);
      if (!history) {
        throw new BackupError('Unable to reload backup history record after completion.');
      }

      return {
        history,
        archiveName,
        archiveUri,
        driveFileId,
        sizeBytes: writtenSize,
        manifest,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backup pipeline failed.';
      await this.fs.deleteFileIfExists(targetUri).catch(() => undefined);
      await this.backupHistoryRepo
        .markOutcome({
          id: historyId,
          status: 'FAILED',
          errorMessage: msg,
          completedAtUtc: this.nowUtc(),
        })
        .catch(() => undefined);
      const failEventId = generateUuidV4(await this.crypto.randomBytes(16));
      await this.securityEventRepo
        .appendEvent(failEventId, 'BACKUP_FAILED', `${req.destination} backup failed: ${msg}`)
        .catch(() => undefined);
      throw err;
    }
  }
}

function concatChunks(chunks: readonly Uint8Array[], totalSize: number): Uint8Array {
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.byteLength;
  }
  return out;
}
