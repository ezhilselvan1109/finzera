import { getGoogleOAuthClientConfig } from '@core/config/env';
import type { SQLiteConnection } from '@database/types';
import type { BackupHistoryRepository } from '@features/backup/repositories/BackupHistoryRepository';
import type { BackupCredentialVaultService } from '@features/backup/services/BackupCredentialVaultService';
import type { GoogleDrivePort } from '@features/backup/infra/GoogleDriveAppDataClient';
import type { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';

export interface VaultDiagnosticsReport {
  readonly checkedAtUtc: string;
  readonly sqlCipherActive: boolean;
  readonly sqlCipherVersion: string | null;
  readonly schemaVersion: number;
  readonly foreignKeyViolationsCount: number;
  readonly quickCheckResult: string;
  readonly rolledBackOnLastStartup: boolean;
  readonly hasBackupPassphraseConfigured: boolean;
  readonly driveConnected: boolean;
  readonly oauthClientIdConfigured: boolean;
  readonly oauthClientIdPreview: string;
  readonly lastSuccessfulBackupUtc: string | null;
  readonly missingAttachmentFilesCount: number;
  readonly overallHealthy: boolean;
}

export class DiagnosticsUseCase {
  constructor(
    private readonly db: SQLiteConnection,
    private readonly schemaVersion: number,
    private readonly sqlCipherVersion: string | null,
    private readonly rolledBackOnStartup: boolean,
    private readonly backupHistoryRepo: BackupHistoryRepository,
    private readonly credentialVault: BackupCredentialVaultService,
    private readonly driveClient: GoogleDrivePort | null,
    private readonly attachmentRepo: AttachmentRepository,
    private readonly resolveAttachmentUri: (relativePath: string) => string,
    private readonly fs: FileSystemPort,
    private readonly nowUtc: () => string = () => new Date().toISOString()
  ) {}

  async runDiagnostics(): Promise<VaultDiagnosticsReport> {
    const oauthCfg = getGoogleOAuthClientConfig();
    const fallbackDriveStatus: {
      connected: boolean;
      connectedAtUtc: string | null;
      playServicesAvailable: boolean;
      oauthClientIdConfigured?: boolean;
      oauthClientIdPreview?: string;
    } = {
      connected: false,
      connectedAtUtc: null,
      playServicesAvailable: false,
      oauthClientIdConfigured: oauthCfg.isConfigured,
      oauthClientIdPreview: oauthCfg.maskedPreview,
    };

    const [fkRows, quickCheckRows, hasPassphrase, driveStatus, lastBackup, activeAttachments] =
      await Promise.all([
        this.db.getAllAsync<{ table: string }>('PRAGMA foreign_key_check;').catch(() => []),
        this.db.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check;').catch(() => null),
        this.credentialVault.hasBackupCredentialConfigured().catch(() => false),
        this.driveClient
          ? this.driveClient.getAuthStatus().catch(() => fallbackDriveStatus)
          : Promise.resolve(fallbackDriveStatus),
        this.backupHistoryRepo.findLatestSuccessful().catch(() => null),
        this.attachmentRepo.listAllActive().catch(() => []),
      ]);

    let missingAttachments = 0;
    for (const att of activeAttachments) {
      const ok = await this.fs.exists(this.resolveAttachmentUri(att.relativePath)).catch(() => false);
      if (!ok) missingAttachments += 1;
    }

    const quickCheckResult = quickCheckRows?.quick_check ?? 'unavailable';
    const fkCount = fkRows.length;
    const healthy =
      fkCount === 0 &&
      (quickCheckResult === 'ok' || quickCheckResult === 'unavailable') &&
      missingAttachments === 0;

    return {
      checkedAtUtc: this.nowUtc(),
      sqlCipherActive: Boolean(this.sqlCipherVersion),
      sqlCipherVersion: this.sqlCipherVersion,
      schemaVersion: this.schemaVersion,
      foreignKeyViolationsCount: fkCount,
      quickCheckResult,
      rolledBackOnLastStartup: this.rolledBackOnStartup,
      hasBackupPassphraseConfigured: hasPassphrase,
      driveConnected: driveStatus.connected,
      oauthClientIdConfigured: driveStatus.oauthClientIdConfigured ?? oauthCfg.isConfigured,
      oauthClientIdPreview: driveStatus.oauthClientIdPreview ?? oauthCfg.maskedPreview,
      lastSuccessfulBackupUtc: lastBackup?.completedAtUtc ?? lastBackup?.startedAtUtc ?? null,
      missingAttachmentFilesCount: missingAttachments,
      overallHealthy: healthy,
    };
  }
}
