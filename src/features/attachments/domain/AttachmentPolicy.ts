import { parseLocalDate, type LocalDate, type UtcIsoTimestamp } from '@core/domain/LocalDate';
import { ValidationError } from '@core/errors/AppError';
import type { LedgerTxType } from '@features/transactions/domain/TransactionPolicy';

export const MAX_ATTACHMENT_SIZE_BYTES = 15 * 1024 * 1024; // 15 MiB

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
  'text/plain',
] as const;

export type AllowedAttachmentMime = (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number];
export type AttachmentVisualKind = 'IMAGE' | 'PDF' | 'TEXT';
export type AttachmentIntegrityStatus = 'VERIFIED' | 'MISSING' | 'TAMPERED';

export interface AttachmentRecord {
  readonly id: string;
  readonly transactionId: string;
  readonly relativePath: string;
  readonly fileName: string | null;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly sha256Hex: string;
  readonly deletedAtUtc: UtcIsoTimestamp | null;
  readonly createdAtUtc: UtcIsoTimestamp;
}

export interface AttachmentVaultItem extends AttachmentRecord {
  readonly txTitle: string | null;
  readonly txDate: LocalDate;
  readonly txType: LedgerTxType;
  readonly amountMinor: number;
  readonly currencyCode: string;
  readonly accountName: string;
  readonly integrityStatus: AttachmentIntegrityStatus;
  readonly localUri: string;
}

const MIME_TO_EXTENSION: Readonly<Record<AllowedAttachmentMime, string>> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
};

const EXT_TO_MIME: Readonly<Record<string, AllowedAttachmentMime>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  pdf: 'application/pdf',
  txt: 'text/plain',
};

export function sanitizeAttachmentFileName(rawName: string | null | undefined, fallbackId: string, ext: string): string {
  const base = (rawName ?? '').trim().replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_');
  if (base.length === 0) {
    return `receipt_${fallbackId.slice(0, 8)}.${ext}`;
  }
  return base.slice(0, 120);
}

export function normalizeAttachmentMime(
  mimeType: string | null | undefined,
  fileName?: string | null
): AllowedAttachmentMime {
  const normalized = (mimeType ?? '').trim().toLowerCase().split(';')[0]?.trim() ?? '';
  if ((ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(normalized)) {
    return normalized === 'image/jpg' ? 'image/jpeg' : (normalized as AllowedAttachmentMime);
  }
  const cleanName = (fileName ?? '').trim().toLowerCase();
  const dotIdx = cleanName.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < cleanName.length - 1) {
    const ext = cleanName.slice(dotIdx + 1);
    const inferred = EXT_TO_MIME[ext];
    if (inferred) {
      return inferred;
    }
  }
  throw new ValidationError(
    `Unsupported attachment format "${mimeType || 'unknown'}". Allowed formats: JPEG, PNG, WEBP, HEIC, PDF, or TXT.`
  );
}

export function resolveExtensionForMime(mime: AllowedAttachmentMime): string {
  return MIME_TO_EXTENSION[mime] ?? 'bin';
}

export function classifyAttachmentKind(mimeType: string): AttachmentVisualKind {
  const lower = mimeType.toLowerCase();
  if (lower.startsWith('image/')) return 'IMAGE';
  if (lower === 'application/pdf') return 'PDF';
  return 'TEXT';
}

export function validateAttachmentSizeBytes(fileSizeBytes: number): number {
  if (!Number.isInteger(fileSizeBytes) || fileSizeBytes <= 0) {
    throw new ValidationError('Attachment file appears to be empty or unreadable.');
  }
  if (fileSizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new ValidationError(
      `Attachment exceeds maximum 15 MiB limit (${formatAttachmentSize(fileSizeBytes)}).`
    );
  }
  return fileSizeBytes;
}

export function buildAttachmentRelativePath(
  attachmentId: string,
  txDate: LocalDate,
  ext: string
): string {
  const validDate = parseLocalDate(txDate);
  const year = validDate.slice(0, 4);
  const safeId = attachmentId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bin';
  if (!safeId) {
    throw new ValidationError('Invalid attachment identifier.');
  }
  return `attachments/${year}/${safeId}.${safeExt}`;
}

export function assertSafeRelativeAttachmentPath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (
    !normalized.startsWith('attachments/') ||
    normalized.includes('..') ||
    normalized.includes('\0')
  ) {
    throw new ValidationError(`Unsafe attachment relative path rejected: "${relativePath}".`);
  }
  return normalized;
}

export function evaluateAttachmentIntegrity(params: {
  readonly exists: boolean;
  readonly actualSizeBytes: number | null;
  readonly actualSha256Hex: string | null;
  readonly expectedSizeBytes: number;
  readonly expectedSha256Hex: string;
}): AttachmentIntegrityStatus {
  if (!params.exists || params.actualSizeBytes === null || !params.actualSha256Hex) {
    return 'MISSING';
  }
  if (
    params.actualSizeBytes !== params.expectedSizeBytes ||
    params.actualSha256Hex.toLowerCase() !== params.expectedSha256Hex.toLowerCase()
  ) {
    return 'TAMPERED';
  }
  return 'VERIFIED';
}

export function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
