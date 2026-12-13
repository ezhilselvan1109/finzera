import { BackupError } from '@core/errors/AppError';
import { DATABASE_KEY_STORAGE_ALIAS } from '@database/KeyManager';
import type { SecureKeyStorePort, SQLiteConnection } from '@database/types';
import { bytesToHex, type NativeCryptoProvider } from '@infra/crypto/CryptoService';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';

export interface ExportedDatabaseSnapshot {
  readonly snapshotBytes: Uint8Array;
  readonly snapshotSha256Hex: string;
  readonly snapshotSizeBytes: number;
  readonly plaintextSnapshotKeyHex: string | null;
}

export interface BackupSnapshotPort {
  exportConsistentSnapshot(): Promise<ExportedDatabaseSnapshot>;
}

export class SqliteBackupSnapshotAdapter implements BackupSnapshotPort {
  constructor(
    private readonly connection: SQLiteConnection,
    private readonly fs: FileSystemPort,
    private readonly crypto: NativeCryptoProvider,
    private readonly keyStore: SecureKeyStorePort,
    private readonly sqlCipherVersion: string | null,
    private readonly stagingDirUri: string
  ) {}

  async exportConsistentSnapshot(): Promise<ExportedDatabaseSnapshot> {
    if (
      typeof this.connection.exportConsistentSnapshotAsync !== 'function' ||
      !this.fs.readBytes
    ) {
      throw new BackupError(
        'Database snapshot export (VACUUM INTO) or binary file read is unavailable.'
      );
    }

    const cleanDir = this.stagingDirUri.replace(/\/+$/, '');
    await this.fs.ensureDirectory(cleanDir);
    const tmpSnapshotUri = `${cleanDir}/finzera_vacuum_snap_${Date.now()}.db`;

    try {
      await this.fs.deleteFileIfExists(tmpSnapshotUri);
      await this.connection.exportConsistentSnapshotAsync(tmpSnapshotUri);
      const snapshotBytes = await this.fs.readBytes(tmpSnapshotUri);
      if (snapshotBytes.length === 0) {
        throw new BackupError('Consistent SQLite snapshot export produced an empty file.');
      }

      let plaintextSnapshotKeyHex: string | null = null;
      if (this.sqlCipherVersion) {
        const storedKey = await this.keyStore.getItemAsync(DATABASE_KEY_STORAGE_ALIAS);
        if (!storedKey) {
          throw new BackupError(
            'Active SQLCipher encryption key is unavailable in secure hardware storage.'
          );
        }
        plaintextSnapshotKeyHex = storedKey;
      }

      const snapshotSha256Hex = bytesToHex(await this.crypto.sha256(snapshotBytes));
      return {
        snapshotBytes,
        snapshotSha256Hex,
        snapshotSizeBytes: snapshotBytes.length,
        plaintextSnapshotKeyHex,
      };
    } finally {
      await this.fs.deleteFileIfExists(tmpSnapshotUri).catch(() => undefined);
    }
  }
}
