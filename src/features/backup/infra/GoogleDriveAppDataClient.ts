import { NativeModules, Platform } from 'react-native';
import { getGoogleOAuthClientConfig } from '@core/config/env';
import { ExternalServiceError, SecurityError, ValidationError } from '@core/errors/AppError';
import type { SecureKeyStorePort } from '@database/types';
import { BACKUP_ARCHIVE_EXTENSION } from '../domain/BackupManifestPolicy';

export const GOOGLE_DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const DRIVE_AUTH_META_KEY = 'finzera.google_drive.auth.v1';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const FZBAK_MAGIC_HEADER = 'FZBAK1';
const SQLITE_PLAINTEXT_HEADER = 'SQLite format 3';

interface FinzeraGoogleAuthNativeModule {
  isPlayServicesAvailable(): Promise<boolean>;
  authorizeDriveAppData(
    interactive: boolean
  ): Promise<{ accessToken: string; grantedScopes?: string[] }>;
  clearToken(accessToken: string): Promise<boolean>;
}

export interface DriveAuthStatus {
  readonly connected: boolean;
  readonly connectedAtUtc: string | null;
  readonly playServicesAvailable: boolean;
  readonly oauthClientIdConfigured?: boolean;
  readonly oauthClientIdPreview?: string;
}

export interface DriveBackupFileEntry {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes: number;
  readonly createdTimeUtc: string;
  readonly modifiedTimeUtc: string;
}

export interface GoogleDrivePort {
  getAuthStatus(): Promise<DriveAuthStatus>;
  connectInteractive(): Promise<DriveAuthStatus>;
  disconnect(): Promise<void>;
  ensureAccessToken(interactive: boolean): Promise<string>;
  listAppDataBackups(): Promise<DriveBackupFileEntry[]>;
  uploadEncryptedBackup(params: {
    readonly archiveName: string;
    readonly encryptedBytes: Uint8Array;
    readonly maxRetainedCount?: number;
  }): Promise<{ fileId: string; archiveName: string; sizeBytes: number }>;
  downloadEncryptedBackup(fileId: string): Promise<Uint8Array>;
}

interface StoredDriveMeta {
  readonly connected: boolean;
  readonly connectedAtUtc: string;
  readonly cachedAccessToken?: string;
}

export function assertValidEncryptedUploadBytes(bytes: Uint8Array): void {
  if (bytes.byteLength < 16) {
    throw new SecurityError('Refusing upload: encrypted archive is empty or truncated.');
  }
  const headText = new TextDecoder().decode(bytes.slice(0, 16));
  if (headText.startsWith(SQLITE_PLAINTEXT_HEADER)) {
    throw new SecurityError('SECURITY BLOCKED: Refusing to upload unencrypted SQLite database.');
  }
  if (!headText.startsWith(FZBAK_MAGIC_HEADER)) {
    throw new SecurityError('SECURITY BLOCKED: Backup payload must carry FZBAK1 encrypted header.');
  }
}

function getNativeAuthModule(): FinzeraGoogleAuthNativeModule | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  const mod = NativeModules.FinzeraGoogleAuth as FinzeraGoogleAuthNativeModule | undefined;
  return mod ?? null;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  if (typeof globalThis.btoa === 'function') {
    return globalThis.btoa(binary);
  }
  throw new ExternalServiceError('Base64 encoder unavailable in this runtime.');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 30000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    throw new ExternalServiceError(
      'Unable to reach Google Drive. Check your internet connection and try again.',
      err instanceof Error ? err.message : undefined
    );
  } finally {
    clearTimeout(timer);
  }
}

export class GoogleDriveAppDataClient implements GoogleDrivePort {
  constructor(
    private readonly keyStore: SecureKeyStorePort,
    private readonly nowUtc: () => string = () => new Date().toISOString()
  ) {}

  private async readStoredMeta(): Promise<StoredDriveMeta | null> {
    const raw = await this.keyStore.getItemAsync(DRIVE_AUTH_META_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredDriveMeta>;
      if (parsed.connected && typeof parsed.connectedAtUtc === 'string') {
        return {
          connected: true,
          connectedAtUtc: parsed.connectedAtUtc,
          cachedAccessToken: parsed.cachedAccessToken,
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  async getAuthStatus(): Promise<DriveAuthStatus> {
    const oauthCfg = getGoogleOAuthClientConfig();
    const native = getNativeAuthModule();
    let playServicesAvailable = false;
    if (native) {
      playServicesAvailable = await native.isPlayServicesAvailable().catch(() => false);
    }
    const meta = await this.readStoredMeta();
    return {
      connected: Boolean(meta?.connected),
      connectedAtUtc: meta?.connectedAtUtc ?? null,
      playServicesAvailable,
      oauthClientIdConfigured: oauthCfg.isConfigured,
      oauthClientIdPreview: oauthCfg.maskedPreview,
    };
  }

  async connectInteractive(): Promise<DriveAuthStatus> {
    const token = await this.ensureAccessToken(true);
    const now = this.nowUtc();
    await this.keyStore.setItemAsync(
      DRIVE_AUTH_META_KEY,
      JSON.stringify({
        connected: true,
        connectedAtUtc: now,
        cachedAccessToken: token,
      } satisfies StoredDriveMeta)
    );
    return this.getAuthStatus();
  }

  async disconnect(): Promise<void> {
    const meta = await this.readStoredMeta();
    const native = getNativeAuthModule();
    if (native && meta?.cachedAccessToken) {
      await native.clearToken(meta.cachedAccessToken).catch(() => false);
    }
    await this.keyStore.deleteItemAsync(DRIVE_AUTH_META_KEY);
  }

  async ensureAccessToken(interactive: boolean): Promise<string> {
    const oauthCfg = getGoogleOAuthClientConfig();
    if (!oauthCfg.isConfigured) {
      throw new ExternalServiceError(
        'Google OAuth Client ID (EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID) is not configured in .env.'
      );
    }
    const native = getNativeAuthModule();
    if (!native) {
      throw new ExternalServiceError(
        'Google Drive OAuth authorization is available only on Android with Google Play Services.'
      );
    }
    const playOk = await native.isPlayServicesAvailable();
    if (!playOk) {
      throw new ExternalServiceError(
        'Google Play Services is unavailable on this device. Use local .fzbak backup files instead.'
      );
    }
    let result: { accessToken: string; grantedScopes?: string[] };
    try {
      result = await native.authorizeDriveAppData(interactive);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Drive authorization failed.';
      throw new ExternalServiceError(message);
    }
    if (!result.accessToken || result.accessToken.trim().length === 0) {
      throw new ExternalServiceError('Google Drive authorization returned an empty access token.');
    }
    const meta = await this.readStoredMeta();
    await this.keyStore.setItemAsync(
      DRIVE_AUTH_META_KEY,
      JSON.stringify({
        connected: true,
        connectedAtUtc: meta?.connectedAtUtc ?? this.nowUtc(),
        cachedAccessToken: result.accessToken,
      } satisfies StoredDriveMeta)
    );
    return result.accessToken;
  }

  private async requestAuthorized(
    buildRequest: (accessToken: string) => Promise<Response>
  ): Promise<Response> {
    let token = await this.ensureAccessToken(false);
    let response = await buildRequest(token);

    if (response.status === 401) {
      const native = getNativeAuthModule();
      if (native) {
        await native.clearToken(token).catch(() => false);
      }
      token = await this.ensureAccessToken(false);
      response = await buildRequest(token);
    }

    if (response.status === 401 || response.status === 403) {
      throw new ExternalServiceError(
        `Google Drive authorization denied or expired (HTTP ${response.status}). Reconnect Google Drive and try again.`
      );
    }
    if (!response.ok) {
      throw new ExternalServiceError(
        `Google Drive request failed cleanly (HTTP ${response.status}).`
      );
    }
    return response;
  }

  async listAppDataBackups(): Promise<DriveBackupFileEntry[]> {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      orderBy: 'createdTime desc',
      pageSize: '25',
      fields: 'files(id,name,size,createdTime,modifiedTime)',
    });
    const res = await this.requestAuthorized((token) =>
      fetchWithTimeout(`${DRIVE_FILES_API}?${params.toString()}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    const json = (await res.json()) as {
      files?: Array<{
        id?: string;
        name?: string;
        size?: string;
        createdTime?: string;
        modifiedTime?: string;
      }>;
    };
    const rows = Array.isArray(json.files) ? json.files : [];
    return rows
      .filter((f) => typeof f.id === 'string' && typeof f.name === 'string')
      .filter((f) => f.name!.endsWith(BACKUP_ARCHIVE_EXTENSION))
      .map((f) => ({
        id: f.id!,
        name: f.name!,
        sizeBytes: Number(f.size ?? 0),
        createdTimeUtc: f.createdTime ?? this.nowUtc(),
        modifiedTimeUtc: f.modifiedTime ?? f.createdTime ?? this.nowUtc(),
      }));
  }

  async uploadEncryptedBackup(params: {
    readonly archiveName: string;
    readonly encryptedBytes: Uint8Array;
    readonly maxRetainedCount?: number;
  }): Promise<{ fileId: string; archiveName: string; sizeBytes: number }> {
    assertValidEncryptedUploadBytes(params.encryptedBytes);
    if (!params.archiveName.endsWith(BACKUP_ARCHIVE_EXTENSION)) {
      throw new ValidationError(`Backup archive filename must end with ${BACKUP_ARCHIVE_EXTENSION}.`);
    }

    const boundary = `finzera_fzbak_${Date.now()}`;
    const metadataJson = JSON.stringify({
      name: params.archiveName,
      parents: ['appDataFolder'],
      mimeType: 'application/octet-stream',
    });
    const payloadBase64 = uint8ToBase64(params.encryptedBytes);
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadataJson,
      `--${boundary}`,
      'Content-Type: application/octet-stream',
      'Content-Transfer-Encoding: base64',
      '',
      payloadBase64,
      `--${boundary}--`,
    ].join('\r\n');

    const res = await this.requestAuthorized((token) =>
      fetchWithTimeout(
        `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,size`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        },
        60000
      )
    );
    const uploaded = (await res.json()) as { id?: string; name?: string; size?: string };
    if (!uploaded.id) {
      throw new ExternalServiceError('Google Drive upload completed without returning a file ID.');
    }

    if (params.maxRetainedCount && params.maxRetainedCount > 0) {
      const existing = await this.listAppDataBackups().catch(() => []);
      const stale = existing.slice(params.maxRetainedCount);
      for (const oldFile of stale) {
        if (oldFile.id === uploaded.id) continue;
        await this.requestAuthorized((token) =>
          fetchWithTimeout(`${DRIVE_FILES_API}/${encodeURIComponent(oldFile.id)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          })
        ).catch(() => undefined);
      }
    }

    return {
      fileId: uploaded.id,
      archiveName: uploaded.name ?? params.archiveName,
      sizeBytes: Number(uploaded.size ?? params.encryptedBytes.byteLength),
    };
  }

  async downloadEncryptedBackup(fileId: string): Promise<Uint8Array> {
    if (!fileId.trim()) {
      throw new ValidationError('Google Drive file ID is required.');
    }
    const res = await this.requestAuthorized((token) =>
      fetchWithTimeout(
        `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        },
        60000
      )
    );
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    assertValidEncryptedUploadBytes(bytes);
    return bytes;
  }
}
