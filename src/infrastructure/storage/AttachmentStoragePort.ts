import type { LocalDate } from '@core/domain/LocalDate';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import {
  assertSafeRelativeAttachmentPath,
  buildAttachmentRelativePath,
  evaluateAttachmentIntegrity,
  MAX_ATTACHMENT_SIZE_BYTES,
  normalizeAttachmentMime,
  resolveExtensionForMime,
  sanitizeAttachmentFileName,
  validateAttachmentSizeBytes,
  type AllowedAttachmentMime,
  type AttachmentIntegrityStatus,
} from '@features/attachments/domain/AttachmentPolicy';
import {
  APPROVED_STREAM_CHUNK_BYTES,
  bytesToHex,
  type NativeCryptoProvider,
} from '@infra/crypto/CryptoService';
import type { FileSystemPort } from './FileSystemPort';

export interface StoredReceiptResult {
  readonly relativePath: string;
  readonly localUri: string;
  readonly fileName: string;
  readonly mimeType: AllowedAttachmentMime;
  readonly fileSizeBytes: number;
  readonly sha256Hex: string;
}

export interface PickedReceiptAsset {
  readonly uri: string;
  readonly fileName: string | null;
  readonly mimeType: string | null;
  readonly fileSizeBytes: number | null;
}

export interface ReceiptPickerPort {
  captureFromCamera(): Promise<PickedReceiptAsset | null>;
  pickFromGallery(): Promise<PickedReceiptAsset | null>;
  pickDocument(): Promise<PickedReceiptAsset | null>;
}

export interface AttachmentStoragePort {
  resolveLocalUri(relativePath: string): string;
  storeReceiptFile(params: {
    readonly sourceUri: string;
    readonly attachmentId: string;
    readonly txDate: LocalDate;
    readonly fileName?: string | null;
    readonly mimeType?: string | null;
    readonly declaredFileSizeBytes?: number | null;
  }): Promise<StoredReceiptResult>;
  verifyStoredFile(params: {
    readonly relativePath: string;
    readonly expectedSizeBytes: number;
    readonly expectedSha256Hex: string;
  }): Promise<AttachmentIntegrityStatus>;
  deleteStoredFile(relativePath: string): Promise<void>;
  cleanupOrphanFiles(retainedRelativePaths: ReadonlySet<string>): Promise<number>;
}

function joinUri(base: string, rel: string): string {
  const normBase = base.replace(/\/+$/, '');
  const normRel = rel.replace(/^\/+/, '');
  return normBase ? `${normBase}/${normRel}` : normRel;
}

export class ExpoAttachmentStorageAdapter implements AttachmentStoragePort {
  constructor(
    private readonly documentDirUri: string,
    private readonly fs: FileSystemPort,
    private readonly crypto: NativeCryptoProvider
  ) {}

  resolveLocalUri(relativePath: string): string {
    const safeRel = assertSafeRelativeAttachmentPath(relativePath);
    return joinUri(this.documentDirUri, safeRel);
  }

  private async computeFileSha256Hex(fileUri: string): Promise<string> {
    if (typeof this.crypto.createSha256Hasher === 'function' && typeof this.fs.readFileInChunks === 'function') {
      const hasher = this.crypto.createSha256Hasher();
      await this.fs.readFileInChunks(fileUri, APPROVED_STREAM_CHUNK_BYTES, (chunk) => {
        hasher.update(chunk);
      });
      return bytesToHex(hasher.digest());
    }
    if (typeof this.fs.readBytes === 'function') {
      const bytes = await this.fs.readBytes(fileUri);
      const digest = await this.crypto.sha256(bytes);
      return bytesToHex(digest);
    }
    throw new DomainRuleError('File byte reader is unavailable for receipt hashing.');
  }

  async storeReceiptFile(params: {
    readonly sourceUri: string;
    readonly attachmentId: string;
    readonly txDate: LocalDate;
    readonly fileName?: string | null;
    readonly mimeType?: string | null;
    readonly declaredFileSizeBytes?: number | null;
  }): Promise<StoredReceiptResult> {
    const sourceUri = params.sourceUri.trim();
    if (!sourceUri) {
      throw new ValidationError('Select a receipt file before attaching.');
    }

    const mime = normalizeAttachmentMime(params.mimeType, params.fileName);
    const ext = resolveExtensionForMime(mime);
    const safeFileName = sanitizeAttachmentFileName(params.fileName, params.attachmentId, ext);

    if (
      params.declaredFileSizeBytes !== undefined &&
      params.declaredFileSizeBytes !== null &&
      params.declaredFileSizeBytes > MAX_ATTACHMENT_SIZE_BYTES
    ) {
      throw new ValidationError('Attachment exceeds maximum 15 MiB size limit.');
    }

    const exists = await this.fs.exists(sourceUri);
    if (!exists) {
      throw new ValidationError('Selected receipt source file could not be found.');
    }

    let actualSize =
      typeof this.fs.getFileSize === 'function' ? await this.fs.getFileSize(sourceUri) : null;
    if (actualSize === null && params.declaredFileSizeBytes !== undefined && params.declaredFileSizeBytes !== null) {
      actualSize = params.declaredFileSizeBytes;
    }
    if (actualSize === null && typeof this.fs.readBytes === 'function') {
      const bytes = await this.fs.readBytes(sourceUri);
      actualSize = bytes.length;
    }
    const validSizeBytes = validateAttachmentSizeBytes(actualSize ?? 0);

    const relativePath = buildAttachmentRelativePath(params.attachmentId, params.txDate, ext);
    const targetUri = this.resolveLocalUri(relativePath);
    const lastSlash = targetUri.lastIndexOf('/');
    if (lastSlash > 0) {
      await this.fs.ensureDirectory(targetUri.slice(0, lastSlash));
    }

    const sha256Hex = await this.computeFileSha256Hex(sourceUri);
    await this.fs.copyFile(sourceUri, targetUri);

    const copiedSize =
      typeof this.fs.getFileSize === 'function' ? await this.fs.getFileSize(targetUri) : validSizeBytes;
    if (copiedSize !== null && copiedSize !== validSizeBytes) {
      await this.fs.deleteFileIfExists(targetUri);
      throw new DomainRuleError('Copied receipt file size verification failed.');
    }

    return {
      relativePath,
      localUri: targetUri,
      fileName: safeFileName,
      mimeType: mime,
      fileSizeBytes: validSizeBytes,
      sha256Hex,
    };
  }

  async verifyStoredFile(params: {
    readonly relativePath: string;
    readonly expectedSizeBytes: number;
    readonly expectedSha256Hex: string;
  }): Promise<AttachmentIntegrityStatus> {
    const uri = this.resolveLocalUri(params.relativePath);
    const exists = await this.fs.exists(uri);
    if (!exists) {
      return 'MISSING';
    }
    let actualSize: number | null =
      typeof this.fs.getFileSize === 'function' ? await this.fs.getFileSize(uri) : null;
    if (actualSize === null && typeof this.fs.readBytes === 'function') {
      actualSize = (await this.fs.readBytes(uri)).length;
    }
    if (actualSize !== params.expectedSizeBytes) {
      return evaluateAttachmentIntegrity({
        exists: true,
        actualSizeBytes: actualSize,
        actualSha256Hex: null,
        expectedSizeBytes: params.expectedSizeBytes,
        expectedSha256Hex: params.expectedSha256Hex,
      });
    }
    const actualSha256Hex = await this.computeFileSha256Hex(uri);
    return evaluateAttachmentIntegrity({
      exists: true,
      actualSizeBytes: actualSize,
      actualSha256Hex,
      expectedSizeBytes: params.expectedSizeBytes,
      expectedSha256Hex: params.expectedSha256Hex,
    });
  }

  async deleteStoredFile(relativePath: string): Promise<void> {
    const uri = this.resolveLocalUri(relativePath);
    await this.fs.deleteFileIfExists(uri);
  }

  async cleanupOrphanFiles(retainedRelativePaths: ReadonlySet<string>): Promise<number> {
    if (typeof this.fs.listFilesRecursive !== 'function') {
      return 0;
    }
    const rootAttachmentsUri = joinUri(this.documentDirUri, 'attachments');
    const files = await this.fs.listFilesRecursive(rootAttachmentsUri);
    let removedCount = 0;
    for (const subRel of files) {
      const normalizedRel = assertSafeRelativeAttachmentPath(`attachments/${subRel}`);
      if (!retainedRelativePaths.has(normalizedRel)) {
        await this.fs.deleteFileIfExists(joinUri(this.documentDirUri, normalizedRel));
        removedCount += 1;
      }
    }
    return removedCount;
  }
}

export class ExpoReceiptPickerAdapter implements ReceiptPickerPort {
  async captureFromCamera(): Promise<PickedReceiptAsset | null> {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      throw new DomainRuleError(
        'Camera permission was declined. Enable Camera permission in Android settings or choose Gallery / PDF import.'
      );
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }
    const asset = result.assets[0]!;
    return {
      uri: asset.uri,
      fileName: asset.fileName ?? `camera_${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? 'image/jpeg',
      fileSizeBytes: asset.fileSize ?? null,
    };
  }

  async pickFromGallery(): Promise<PickedReceiptAsset | null> {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new DomainRuleError(
        'Photos library permission was declined. Enable Photos permission or use PDF / Document import.'
      );
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.95,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }
    const asset = result.assets[0]!;
    return {
      uri: asset.uri,
      fileName: asset.fileName ?? null,
      mimeType: asset.mimeType ?? 'image/jpeg',
      fileSizeBytes: asset.fileSize ?? null,
    };
  }

  async pickDocument(): Promise<PickedReceiptAsset | null> {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const DocumentPicker = require('expo-document-picker') as typeof import('expo-document-picker');
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*', 'text/plain'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }
    const asset = result.assets[0]!;
    return {
      uri: asset.uri,
      fileName: asset.name ?? null,
      mimeType: asset.mimeType ?? null,
      fileSizeBytes: asset.size ?? null,
    };
  }
}
