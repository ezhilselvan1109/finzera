import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { ValidationError } from '@core/errors/AppError';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import { MAX_BACKUP_ARCHIVE_FILE_BYTES } from '../domain/BackupManifestPolicy';

export interface PickedLocalFile {
  readonly uri: string;
  readonly name: string;
  readonly sizeBytes: number | null;
  readonly bytes: Uint8Array;
}

export async function pickLocalFileWithBytes(params: {
  readonly fs: FileSystemPort;
  readonly mimeTypes: readonly string[];
  readonly maxBytes?: number;
}): Promise<PickedLocalFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: [...params.mimeTypes],
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets || res.assets.length === 0) {
    return null;
  }
  const asset = res.assets[0]!;
  if (!asset.uri) {
    return null;
  }
  const maxBytes = params.maxBytes ?? MAX_BACKUP_ARCHIVE_FILE_BYTES;
  if (typeof asset.size === 'number' && asset.size > maxBytes) {
    throw new ValidationError(
      `Selected file is too large (${Math.ceil(asset.size / (1024 * 1024))} MB; limit ${Math.floor(maxBytes / (1024 * 1024))} MB).`
    );
  }
  let bytes: Uint8Array;
  if (params.fs.readBytes) {
    bytes = await params.fs.readBytes(asset.uri);
  } else {
    const text = await params.fs.readText(asset.uri);
    bytes = new TextEncoder().encode(text);
  }
  if (bytes.byteLength > maxBytes) {
    throw new ValidationError(
      `Selected file exceeds maximum allowed size (${Math.floor(maxBytes / (1024 * 1024))} MB).`
    );
  }
  return {
    uri: asset.uri,
    name: asset.name ?? asset.uri.split('/').pop() ?? 'selected_file',
    sizeBytes: typeof asset.size === 'number' ? asset.size : bytes.byteLength,
    bytes,
  };
}

export async function shareLocalBinaryArchive(params: {
  readonly fileUri: string;
  readonly mimeType: string;
  readonly dialogTitle: string;
}): Promise<boolean> {
  try {
    if (!(await Sharing.isAvailableAsync())) {
      return false;
    }
    await Sharing.shareAsync(params.fileUri, {
      mimeType: params.mimeType,
      dialogTitle: params.dialogTitle,
    });
    return true;
  } catch {
    return false;
  }
}
