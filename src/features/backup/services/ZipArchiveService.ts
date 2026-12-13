import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { BackupError, RestoreError, ValidationError } from '@core/errors/AppError';
import { bytesToHex, type NativeCryptoProvider } from '@infra/crypto/CryptoService';
import {
  assertSafeArchiveEntryPath,
  BACKUP_MANIFEST_FILENAME,
  MAX_BACKUP_ZIP_ENTRIES,
  MAX_BACKUP_ZIP_UNCOMPRESSED_BYTES,
  validateBackupManifest,
  type BackupManifest,
} from '../domain/BackupManifestPolicy';

export interface PackagedZipBundle {
  readonly zipBytes: Uint8Array;
  readonly sha256Hex: string;
}

export interface UnpackedVerifiedBundle {
  readonly manifest: BackupManifest;
  readonly snapshotDbBytes: Uint8Array;
  readonly attachmentFiles: ReadonlyMap<string, Uint8Array>;
}

export interface ZipUnpackLimits {
  readonly maxEntries?: number;
  readonly maxUncompressedBytes?: number;
}

const UNIX_SYMLINK_FILE_TYPE = 0o120000;

function isUnixSymlinkAttr(attrs: number | undefined): boolean {
  if (typeof attrs !== 'number' || attrs <= 0) {
    return false;
  }
  const mode = (attrs >>> 16) & 0o170000;
  return mode === UNIX_SYMLINK_FILE_TYPE;
}

/**
 * Pure TypeScript ZIP bundler & security-hardened unpacker (`fflate` Deflate)
 * safe across both Android Hermes and Node Jest integration tests.
 */
export class ZipArchiveService {
  constructor(private readonly crypto: NativeCryptoProvider) {}

  async createBackupZipBundle(params: {
    manifest: BackupManifest;
    snapshotDbBytes: Uint8Array;
    attachments: ReadonlyArray<{ zipEntryPath: string; bytes: Uint8Array }>;
  }): Promise<PackagedZipBundle> {
    if (params.snapshotDbBytes.length === 0) {
      throw new BackupError('Cannot package empty SQLite snapshot.');
    }

    const dbSha = bytesToHex(await this.crypto.sha256(params.snapshotDbBytes));
    if (dbSha !== params.manifest.snapshotDbSha256Hex.toLowerCase()) {
      throw new BackupError('SQLite snapshot SHA-256 checksum mismatch prior to archiving.');
    }

    const entries: Zippable = {};
    entries[BACKUP_MANIFEST_FILENAME] = [strToU8(JSON.stringify(params.manifest)), { level: 6 }];
    entries[params.manifest.snapshotDbFileName] = [params.snapshotDbBytes, { level: 6 }];

    for (const item of params.attachments) {
      const safePath = assertSafeArchiveEntryPath(item.zipEntryPath);
      entries[safePath] = [item.bytes, { level: 1 }];
    }

    const zipBytes = zipSync(entries);
    const sha256Hex = bytesToHex(await this.crypto.sha256(zipBytes));
    return { zipBytes, sha256Hex };
  }

  async unpackAndVerifyBackupZip(
    zipBytes: Uint8Array,
    limits: ZipUnpackLimits = {}
  ): Promise<UnpackedVerifiedBundle> {
    if (zipBytes.length === 0) {
      throw new RestoreError('Decrypted backup bundle is empty.');
    }

    const maxEntries = limits.maxEntries ?? MAX_BACKUP_ZIP_ENTRIES;
    const maxUncompressedBytes = limits.maxUncompressedBytes ?? MAX_BACKUP_ZIP_UNCOMPRESSED_BYTES;
    let entryCount = 0;
    let totalDeclaredUncompressed = 0;
    const seenEntryPaths = new Set<string>();

    let rawFiles: Record<string, Uint8Array>;
    try {
      rawFiles = unzipSync(zipBytes, {
        filter(info) {
          if (info.name.endsWith('/')) {
            return false;
          }
          const safePath = assertSafeArchiveEntryPath(info.name);
          if (seenEntryPaths.has(safePath)) {
            throw new ValidationError(`Duplicate archive entry path rejected: ${safePath}`);
          }
          seenEntryPaths.add(safePath);
          if (isUnixSymlinkAttr(info.attrs)) {
            throw new ValidationError(`Symbolic link archive entry rejected: ${info.name}`);
          }
          entryCount += 1;
          if (entryCount > maxEntries) {
            throw new ValidationError(`Archive exceeds maximum entry limit (${maxEntries}).`);
          }
          const declaredSize = typeof info.originalSize === 'number' ? info.originalSize : info.size;
          if (declaredSize > 0) {
            totalDeclaredUncompressed += declaredSize;
          }
          if (totalDeclaredUncompressed > maxUncompressedBytes) {
            throw new ValidationError(
              `Archive uncompressed payload exceeds security limit (${maxUncompressedBytes} bytes).`
            );
          }
          return true;
        },
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        throw new RestoreError(err.message, err.causeDetail);
      }
      throw new RestoreError(
        'Backup bundle ZIP archive is corrupted or unreadable.',
        err instanceof Error ? err.message : undefined
      );
    }

    let actualUncompressed = 0;
    const normalizedMap = new Map<string, Uint8Array>();
    for (const [entryName, data] of Object.entries(rawFiles)) {
      if (entryName.endsWith('/')) continue;
      const safeEntry = assertSafeArchiveEntryPath(entryName);
      actualUncompressed += data.byteLength;
      if (actualUncompressed > maxUncompressedBytes) {
        throw new RestoreError(
          `Expanded archive exceeds maximum byte limit (${maxUncompressedBytes} bytes).`
        );
      }
      normalizedMap.set(safeEntry, data);
    }

    const manifestBytes = normalizedMap.get(BACKUP_MANIFEST_FILENAME);
    if (!manifestBytes) {
      throw new RestoreError('Backup bundle missing required manifest.json.');
    }

    let manifestObj: unknown;
    try {
      manifestObj = JSON.parse(new TextDecoder().decode(manifestBytes));
    } catch {
      throw new RestoreError('Backup bundle manifest.json contains invalid JSON.');
    }
    const manifest = validateBackupManifest(manifestObj);

    const snapshotDbBytes = normalizedMap.get(manifest.snapshotDbFileName);
    if (!snapshotDbBytes || snapshotDbBytes.length === 0) {
      throw new RestoreError(`Backup bundle missing SQLite snapshot (${manifest.snapshotDbFileName}).`);
    }
    if (snapshotDbBytes.length !== manifest.snapshotDbSizeBytes) {
      throw new RestoreError('SQLite snapshot byte size does not match manifest metadata.');
    }
    const actualDbSha = bytesToHex(await this.crypto.sha256(snapshotDbBytes));
    if (actualDbSha !== manifest.snapshotDbSha256Hex.toLowerCase()) {
      throw new RestoreError('SQLite snapshot SHA-256 checksum failed integrity verification.');
    }

    const attachmentFiles = new Map<string, Uint8Array>();
    for (const entry of manifest.attachments) {
      const safeZipPath = assertSafeArchiveEntryPath(entry.zipEntryPath);
      const rawAtt = normalizedMap.get(safeZipPath);
      if (!rawAtt) {
        throw new RestoreError(`Backup archive missing attachment "${entry.zipEntryPath}".`);
      }
      if (rawAtt.length !== entry.fileSizeBytes) {
        throw new RestoreError(`Attachment byte size mismatch for "${entry.zipEntryPath}".`);
      }
      const attSha = bytesToHex(await this.crypto.sha256(rawAtt));
      if (attSha !== entry.sha256Hex.toLowerCase()) {
        throw new RestoreError(`Attachment SHA-256 verification failed for "${entry.zipEntryPath}".`);
      }
      const safeRelPath = assertSafeArchiveEntryPath(entry.relativePath);
      attachmentFiles.set(safeRelPath, rawAtt);
    }

    return {
      manifest,
      snapshotDbBytes,
      attachmentFiles,
    };
  }
}
