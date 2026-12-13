import { z } from 'zod';
import { ValidationError } from '@core/errors/AppError';

export const BACKUP_FORMAT_MAGIC = 'FZBAK1' as const;
export const BACKUP_ARCHIVE_EXTENSION = '.fzbak' as const;
export const BACKUP_MANIFEST_FILENAME = 'manifest.json' as const;
export const BACKUP_SNAPSHOT_FILENAME = 'finzera_snapshot.db' as const;
export const BACKUP_MANIFEST_FORMAT_VERSION = 1 as const;
export const BACKUP_ENCRYPTION_SCHEME_VERSION = 2 as const;
export const RECOVERY_PASSPHRASE_MIN_LENGTH = 8;

export const MAX_BACKUP_ZIP_ENTRIES = 2048;
export const MAX_BACKUP_ZIP_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;
export const MAX_BACKUP_ARCHIVE_FILE_BYTES = 256 * 1024 * 1024;

export interface BackupRecordCounts {
  readonly accounts: number;
  readonly categories: number;
  readonly tags: number;
  readonly contacts: number;
  readonly transactions: number;
  readonly transactionSplits: number;
  readonly scheduledTransactions: number;
  readonly budgets: number;
  readonly debts: number;
  readonly debtRepayments: number;
  readonly savingsGoals: number;
  readonly goalContributions: number;
  readonly subscriptions: number;
  readonly attachments: number;
  readonly fxRates: number;
  readonly notifications: number;
}

export interface BackupAttachmentManifestEntry {
  readonly id: string;
  readonly transactionId: string;
  readonly relativePath: string;
  readonly zipEntryPath: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly sha256Hex: string;
}

export interface BackupManifest {
  readonly formatVersion: typeof BACKUP_MANIFEST_FORMAT_VERSION;
  readonly appId: 'com.finzera.app';
  readonly appVersion: string;
  readonly schemaVersion: number;
  readonly encryptionSchemeVersion: typeof BACKUP_ENCRYPTION_SCHEME_VERSION;
  readonly createdAtUtc: string;
  readonly lastLocalMutationUtc: string | null;
  readonly reportingCurrencyCode: string;
  readonly includeAttachments: boolean;
  readonly snapshotDbFileName: typeof BACKUP_SNAPSHOT_FILENAME;
  readonly snapshotDbSha256Hex: string;
  readonly snapshotDbSizeBytes: number;
  readonly plaintextSnapshotKeyHex: string | null;
  readonly recordCounts: BackupRecordCounts;
  readonly attachments: readonly BackupAttachmentManifestEntry[];
}

const nonNegativeInt = z.number().int().min(0);
const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/i, 'Invalid SHA-256 digest');

export const backupAttachmentManifestSchema = z.object({
  id: z.string().min(1),
  transactionId: z.string().min(1),
  relativePath: z.string().min(1),
  zipEntryPath: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  fileSizeBytes: nonNegativeInt,
  sha256Hex: sha256Schema,
});

export const backupManifestSchema = z.object({
  formatVersion: z.literal(BACKUP_MANIFEST_FORMAT_VERSION),
  appId: z.literal('com.finzera.app'),
  appVersion: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  encryptionSchemeVersion: z.literal(BACKUP_ENCRYPTION_SCHEME_VERSION),
  createdAtUtc: z.string().min(1),
  lastLocalMutationUtc: z.string().nullable(),
  reportingCurrencyCode: z.string().length(3),
  includeAttachments: z.boolean(),
  snapshotDbFileName: z.literal(BACKUP_SNAPSHOT_FILENAME),
  snapshotDbSha256Hex: sha256Schema,
  snapshotDbSizeBytes: nonNegativeInt,
  plaintextSnapshotKeyHex: z
    .string()
    .regex(/^[0-9a-f]{64}$/i)
    .nullable(),
  recordCounts: z.object({
    accounts: nonNegativeInt,
    categories: nonNegativeInt,
    tags: nonNegativeInt,
    contacts: nonNegativeInt,
    transactions: nonNegativeInt,
    transactionSplits: nonNegativeInt,
    scheduledTransactions: nonNegativeInt,
    budgets: nonNegativeInt,
    debts: nonNegativeInt,
    debtRepayments: nonNegativeInt,
    savingsGoals: nonNegativeInt,
    goalContributions: nonNegativeInt,
    subscriptions: nonNegativeInt,
    attachments: nonNegativeInt,
    fxRates: nonNegativeInt,
    notifications: nonNegativeInt,
  }),
  attachments: z.array(backupAttachmentManifestSchema),
});

export function validateBackupManifest(raw: unknown): BackupManifest {
  const parsed = backupManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(
      'Backup manifest is missing required integrity fields or has an unsupported format.',
      parsed.error.issues[0]?.message
    );
  }
  return parsed.data;
}

export function assertSupportedManifestCompatibility(
  manifest: BackupManifest,
  currentAppSchemaVersion: number
): void {
  if (manifest.schemaVersion > currentAppSchemaVersion) {
    throw new ValidationError(
      `This backup was created with newer Finzera schema v${manifest.schemaVersion} (app supports up to v${currentAppSchemaVersion}). Update Finzera before restoring.`
    );
  }
}

export function assertSafeArchiveEntryPath(entryPath: string): string {
  const normalized = entryPath.replace(/\\/g, '/').trim();
  if (
    !normalized ||
    normalized.startsWith('/') ||
    normalized.includes(':') ||
    normalized.includes('\0') ||
    /%(?:2e|2f|5c)/i.test(normalized)
  ) {
    throw new ValidationError(`Unsafe archive entry path rejected: ${entryPath}`);
  }
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') {
      throw new ValidationError(`Path traversal segment rejected in archive entry: ${entryPath}`);
    }
  }
  return segments.join('/');
}

export function validateBackupPassphrase(raw: string, label = 'Backup passphrase'): string {
  if (raw.length < RECOVERY_PASSPHRASE_MIN_LENGTH) {
    throw new ValidationError(
      `${label} must be at least ${RECOVERY_PASSPHRASE_MIN_LENGTH} characters.`
    );
  }
  if (raw.trim().length === 0) {
    throw new ValidationError(`${label} cannot be all whitespace.`);
  }
  return raw;
}

export function buildBackupArchiveFileName(timestampUtc: string): string {
  const compact = timestampUtc
    .replace(/[:-]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[^0-9TZ]/g, '');
  const stamp = compact.length >= 16 ? compact.slice(0, 16) : `${Date.now()}Z`;
  return `finzera_backup_${stamp}${BACKUP_ARCHIVE_EXTENSION}`;
}
