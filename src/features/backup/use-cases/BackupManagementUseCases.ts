import type { BackupHistoryRecord, BackupHistoryRepository } from '../repositories/BackupHistoryRepository';
import type { BackupCredentialVaultService } from '../services/BackupCredentialVaultService';
import type { DriveAuthStatus, DriveBackupFileEntry, GoogleDrivePort } from '../infra/GoogleDriveAppDataClient';
import type {
  ApplicationSettingsRepository,
  BackupScheduleFrequency,
  BackupSchedulePreferences,
} from '@features/settings/repositories/ApplicationSettingsRepository';

export type { BackupHistoryRecord, BackupScheduleFrequency, BackupSchedulePreferences };
import type { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import type { NativeCryptoProvider } from '@infra/crypto/CryptoService';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  syncAutoBackupWorkManagerSchedule,
  type AutoBackupRunResult,
  type AutoBackupScheduler,
} from './AutoBackupScheduler';
import type {
  ExecuteRestoreResult,
  ExecuteRestoreUseCase,
  VerifiedRestorePreview,
} from './ExecuteRestoreUseCase';
import type { RunBackupPipeline, RunBackupResult } from './RunBackupPipeline';
import { ValidationError } from '@core/errors/AppError';
import { BACKUP_ARCHIVE_EXTENSION } from '../domain/BackupManifestPolicy';

export class BackupManagementUseCases {
  constructor(
    private readonly runBackupPipeline: RunBackupPipeline,
    private readonly autoScheduler: AutoBackupScheduler,
    private readonly restoreUseCase: ExecuteRestoreUseCase,
    private readonly backupHistoryRepo: BackupHistoryRepository,
    private readonly credentialVault: BackupCredentialVaultService,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly securityEventRepo: SecurityEventRepository,
    private readonly driveClient: GoogleDrivePort | null,
    private readonly crypto: NativeCryptoProvider,
    private readonly schemaVersion: number
  ) {}

  async getBackupOverview(): Promise<{
    readonly hasPassphrase: boolean;
    readonly recoveryKey: string | null;
    readonly schedule: BackupSchedulePreferences;
    readonly driveStatus: DriveAuthStatus;
    readonly history: readonly BackupHistoryRecord[];
  }> {
    const [hasPassphrase, recoveryKey, schedule, driveStatus, history] = await Promise.all([
      this.credentialVault.hasBackupCredentialConfigured(),
      this.credentialVault.getConfiguredRecoveryKey(),
      this.settingsRepo.loadBackupSchedulePreferences(),
      this.driveClient
        ? this.driveClient.getAuthStatus()
        : Promise.resolve<DriveAuthStatus>({
            connected: false,
            connectedAtUtc: null,
            playServicesAvailable: false,
          }),
      this.backupHistoryRepo.listRecent(25),
    ]);
    return {
      hasPassphrase,
      recoveryKey,
      schedule,
      driveStatus,
      history,
    };
  }

  async configurePassphrase(passphrase: string): Promise<{ recoveryKey: string }> {
    const result = await this.credentialVault.saveBackupPassphrase(passphrase);
    const evId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      evId,
      'BACKUP_KEY_UPDATED',
      'Backup encryption passphrase and recovery key configured.'
    );
    return result;
  }

  async regenerateRecoveryKey(): Promise<string> {
    const key = await this.credentialVault.regenerateRecoveryKey();
    const evId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      evId,
      'BACKUP_KEY_UPDATED',
      'Backup recovery key regenerated.'
    );
    return key;
  }

  async updateSchedulePreferences(
    next: Partial<BackupSchedulePreferences>
  ): Promise<BackupSchedulePreferences> {
    const updated = await this.settingsRepo.saveBackupSchedulePreferences(next);
    await syncAutoBackupWorkManagerSchedule(updated);
    return updated;
  }

  async connectGoogleDrive(): Promise<DriveAuthStatus> {
    if (!this.driveClient) {
      throw new ValidationError('Google Drive client is unavailable.');
    }
    const status = await this.driveClient.connectInteractive();
    const evId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      evId,
      'GOOGLE_DRIVE_CONNECTED',
      'Connected Google Drive AppData scope.'
    );
    return status;
  }

  async disconnectGoogleDrive(): Promise<void> {
    if (!this.driveClient) return;
    await this.driveClient.disconnect();
    const evId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      evId,
      'GOOGLE_DRIVE_DISCONNECTED',
      'Disconnected Google Drive backup target.'
    );
  }

  async listDriveBackups(): Promise<DriveBackupFileEntry[]> {
    if (!this.driveClient) {
      throw new ValidationError('Google Drive client is unavailable.');
    }
    return this.driveClient.listAppDataBackups();
  }

  async runManualLocalBackup(params: {
    readonly passphrase?: string;
    readonly includeAttachments: boolean;
  }): Promise<RunBackupResult> {
    const secret =
      params.passphrase && params.passphrase.length > 0
        ? params.passphrase
        : await this.credentialVault.getConfiguredPassphrase();
    if (!secret) {
      throw new ValidationError('Set up a backup passphrase before creating a backup.');
    }
    const recoveryKey = await this.credentialVault.getConfiguredRecoveryKey();
    return this.runBackupPipeline.execute({
      destination: 'LOCAL_FILE',
      triggerType: 'MANUAL',
      passphrase: secret,
      recoveryKey,
      includeAttachments: params.includeAttachments,
      schemaVersion: this.schemaVersion,
    });
  }

  async runManualDriveBackup(params: {
    readonly passphrase?: string;
    readonly includeAttachments: boolean;
  }): Promise<RunBackupResult> {
    const secret =
      params.passphrase && params.passphrase.length > 0
        ? params.passphrase
        : await this.credentialVault.getConfiguredPassphrase();
    if (!secret) {
      throw new ValidationError('Set up a backup passphrase before uploading to Google Drive.');
    }
    const recoveryKey = await this.credentialVault.getConfiguredRecoveryKey();
    return this.runBackupPipeline.execute({
      destination: 'GOOGLE_DRIVE',
      triggerType: 'MANUAL',
      passphrase: secret,
      recoveryKey,
      includeAttachments: params.includeAttachments,
      schemaVersion: this.schemaVersion,
    });
  }

  async runScheduledDriveCheck(ignoreIntervalWindow = false): Promise<AutoBackupRunResult> {
    return this.autoScheduler.evaluateAndRunIfDue({ ignoreIntervalWindow });
  }

  async previewRestoreFromBytes(params: {
    readonly archiveName: string;
    readonly archiveBytes: Uint8Array;
    readonly passphraseOrRecoveryKey: string;
  }): Promise<VerifiedRestorePreview> {
    if (!params.archiveName.toLowerCase().endsWith(BACKUP_ARCHIVE_EXTENSION)) {
      throw new ValidationError(`Please select a valid ${BACKUP_ARCHIVE_EXTENSION} archive file.`);
    }
    return this.restoreUseCase.decryptAndPreviewBackup(params);
  }

  async previewRestoreFromDrive(params: {
    readonly fileId: string;
    readonly archiveName: string;
    readonly passphraseOrRecoveryKey: string;
  }): Promise<VerifiedRestorePreview> {
    if (!this.driveClient) {
      throw new ValidationError('Google Drive client is unavailable.');
    }
    const bytes = await this.driveClient.downloadEncryptedBackup(params.fileId);
    return this.restoreUseCase.decryptAndPreviewBackup({
      archiveName: params.archiveName,
      archiveBytes: bytes,
      passphraseOrRecoveryKey: params.passphraseOrRecoveryKey,
    });
  }

  async executeRestore(preview: VerifiedRestorePreview): Promise<ExecuteRestoreResult> {
    return this.restoreUseCase.executeVerifiedRestore(preview);
  }
}
