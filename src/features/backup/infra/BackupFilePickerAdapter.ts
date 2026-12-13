import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';

export interface PickedLocalFile {
  readonly uri: string;
  readonly name: string;
  readonly sizeBytes: number | null;
  readonly bytes: Uint8Array;
}

export async function pickLocalFileWithBytes(params: {
  readonly fs: FileSystemPort;
  readonly mimeTypes: readonly string[];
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
  let bytes: Uint8Array;
  if (params.fs.readBytes) {
    bytes = await params.fs.readBytes(asset.uri);
  } else {
    const text = await params.fs.readText(asset.uri);
    bytes = new TextEncoder().encode(text);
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
