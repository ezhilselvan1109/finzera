import { Platform } from 'react-native';
import { Logger } from '@core/logging/Logger';
import type { NativeCryptoProvider } from '@infra/crypto/CryptoService';
import type { NetworkConnectivityPort } from '@infra/fx/FxProviderTypes';
import type { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import type {
  ApplicationSettingsRepository,
  BackupSchedulePreferences,
} from '@features/settings/repositories/ApplicationSettingsRepository';
import { generateUuidV4 } from '@shared/utils/uuid';
import type { GoogleDrivePort } from '../infra/GoogleDriveAppDataClient';
import type { BackupHistoryRepository } from '../repositories/BackupHistoryRepository';
import type { BackupCredentialVaultService } from '../services/BackupCredentialVaultService';
import type { RunBackupPipeline } from './RunBackupPipeline';

export const AUTO_BACKUP_WORKMANAGER_TASK = 'FINZERA_AUTO_DRIVE_BACKUP_TASK';

export interface SchedulerConnectivityPort extends NetworkConnectivityPort {
  isUnmeteredWifiAsync?(): Promise<boolean>;
}

export type AutoBackupEvaluationOutcome =
  | 'DISABLED'
  | 'NOT_DUE'
  | 'NO_CREDENTIAL'
  | 'DRIVE_NOT_CONNECTED'
  | 'DEFERRED_OFFLINE'
  | 'DEFERRED_WIFI_ONLY'
  | 'SKIPPED_NO_CHANGES'
  | 'SUCCEEDED';

export interface AutoBackupRunResult {
  readonly outcome: AutoBackupEvaluationOutcome;
  readonly archiveName?: string;
  readonly driveFileId?: string | null;
  readonly message: string;
}

const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000;
const WEEKLY_INTERVAL_MS = 7 * DAILY_INTERVAL_MS;

export class ExpoSchedulerConnectivityAdapter implements SchedulerConnectivityPort {
  async isConnectedAsync(): Promise<boolean> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Network = require('expo-network') as {
        getNetworkStateAsync: () => Promise<{ isConnected?: boolean; isInternetReachable?: boolean }>;
      };
      const state = await Network.getNetworkStateAsync();
      return Boolean(state.isConnected && state.isInternetReachable !== false);
    } catch {
      return false;
    }
  }

  async isUnmeteredWifiAsync(): Promise<boolean> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Network = require('expo-network') as {
        getNetworkStateAsync: () => Promise<{
          isConnected?: boolean;
          isInternetReachable?: boolean;
          type?: string;
        }>;
      };
      const state = await Network.getNetworkStateAsync();
      if (!state.isConnected || state.isInternetReachable === false) {
        return false;
      }
      return String(state.type ?? '').toUpperCase() === 'WIFI';
    } catch {
      return false;
    }
  }
}

export async function syncAutoBackupWorkManagerSchedule(
  prefs: BackupSchedulePreferences
): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const BackgroundTask = require('expo-background-task') as {
      registerTaskAsync: (name: string, options?: { minimumInterval?: number }) => Promise<void>;
      unregisterTaskAsync: (name: string) => Promise<void>;
    };
    if (!prefs.autoBackupEnabled || prefs.frequency === 'OFF') {
      await BackgroundTask.unregisterTaskAsync(AUTO_BACKUP_WORKMANAGER_TASK).catch(() => undefined);
      return false;
    }
    const minMinutes = prefs.frequency === 'WEEKLY' ? 7 * 24 * 60 : 24 * 60;
    await BackgroundTask.registerTaskAsync(AUTO_BACKUP_WORKMANAGER_TASK, {
      minimumInterval: minMinutes,
    });
    return true;
  } catch (err) {
    Logger.warn('AutoBackupScheduler', 'WorkManager background registration unavailable in this runtime.', {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return false;
  }
}

/**
 * WorkManager "Preferred Window (Best-Effort)" Google Drive backup scheduler (`OD-008`).
 * Evaluates connectivity, Wi-Fi-only policy, frequency window, and incremental mutation delta
 * so clean vaults record `SKIPPED_NO_CHANGES` instead of wasting bandwidth or Drive quota.
 */
export class AutoBackupScheduler {
  constructor(
    private readonly runBackupPipeline: RunBackupPipeline,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly backupHistoryRepo: BackupHistoryRepository,
    private readonly credentialVault: BackupCredentialVaultService,
    private readonly driveClient: GoogleDrivePort | null,
    private readonly connectivity: SchedulerConnectivityPort,
    private readonly securityEventRepo: SecurityEventRepository,
    private readonly crypto: NativeCryptoProvider,
    private readonly schemaVersion: number,
    private readonly nowMs: () => number = () => Date.now()
  ) {}

  async evaluateAndRunIfDue(options: {
    readonly ignoreIntervalWindow?: boolean;
  } = {}): Promise<AutoBackupRunResult> {
    const prefs = await this.settingsRepo.loadBackupSchedulePreferences();
    if (!prefs.autoBackupEnabled || prefs.frequency === 'OFF') {
      return {
        outcome: 'DISABLED',
        message: 'Automatic backup is turned off.',
      };
    }

    const passphrase = await this.credentialVault.getConfiguredPassphrase();
    if (!passphrase) {
      return {
        outcome: 'NO_CREDENTIAL',
        message: 'Set a backup encryption passphrase before automatic backups can run.',
      };
    }

    if (!this.driveClient) {
      return {
        outcome: 'DRIVE_NOT_CONNECTED',
        message: 'Google Drive client is unavailable.',
      };
    }
    const authStatus = await this.driveClient.getAuthStatus();
    if (!authStatus.connected) {
      return {
        outcome: 'DRIVE_NOT_CONNECTED',
        message: 'Connect Google Drive before automatic backups can run.',
      };
    }

    const now = this.nowMs();
    const nowIso = new Date(now).toISOString();
    const lastSuccess = await this.backupHistoryRepo.findLatestSuccessful('GOOGLE_DRIVE');

    if (!options.ignoreIntervalWindow && lastSuccess) {
      const lastCompletedMs = Date.parse(lastSuccess.completedAtUtc ?? lastSuccess.startedAtUtc);
      const requiredInterval =
        prefs.frequency === 'WEEKLY' ? WEEKLY_INTERVAL_MS : DAILY_INTERVAL_MS;
      if (Number.isFinite(lastCompletedMs) && now - lastCompletedMs < requiredInterval) {
        return {
          outcome: 'NOT_DUE',
          message: `Next automatic backup window (${prefs.preferredWindowLabel}) is not due yet.`,
        };
      }
    }

    const connected = await this.connectivity.isConnectedAsync();
    if (!connected) {
      await this.recordDeferredOrSkipped('DEFERRED_OFFLINE', nowIso, 'Device is offline; deferred auto-backup.');
      return {
        outcome: 'DEFERRED_OFFLINE',
        message: 'Deferred because the device is offline.',
      };
    }

    if (prefs.wifiOnly && this.connectivity.isUnmeteredWifiAsync) {
      const wifi = await this.connectivity.isUnmeteredWifiAsync();
      if (!wifi) {
        await this.recordDeferredOrSkipped(
          'DEFERRED_WIFI_ONLY',
          nowIso,
          'Waiting for Wi-Fi connection per backup schedule preference.'
        );
        return {
          outcome: 'DEFERRED_WIFI_ONLY',
          message: 'Deferred until Wi-Fi is available.',
        };
      }
    }

    const [lastDbMutation, lastSettingMutation] = await Promise.all([
      this.backupHistoryRepo.getLatestDataMutationTimestampUtc(),
      this.settingsRepo.getLastLocalMutationUtc(),
    ]);
    const latestMutationUtc =
      lastDbMutation && lastSettingMutation
        ? lastDbMutation >= lastSettingMutation
          ? lastDbMutation
          : lastSettingMutation
        : lastDbMutation ?? lastSettingMutation;

    if (lastSuccess) {
      const lastBackupTs = lastSuccess.completedAtUtc ?? lastSuccess.startedAtUtc;
      const latestMutMs = latestMutationUtc ? Date.parse(latestMutationUtc) : NaN;
      const lastBakMs = Date.parse(lastBackupTs);
      if (
        Number.isFinite(lastBakMs) &&
        (!Number.isFinite(latestMutMs) || latestMutMs <= lastBakMs)
      ) {
        await this.recordDeferredOrSkipped(
          'SKIPPED_NO_CHANGES',
          nowIso,
          'No ledger changes since the last successful backup.'
        );
        const evId = generateUuidV4(await this.crypto.randomBytes(16));
        await this.securityEventRepo.appendEvent(
          evId,
          'AUTO_BACKUP_SKIPPED',
          'Automatic Drive backup skipped because no data changed since last backup.'
        );
        return {
          outcome: 'SKIPPED_NO_CHANGES',
          message: 'Skipped — no local changes since last successful backup.',
        };
      }
    }

    const recoveryKey = await this.credentialVault.getConfiguredRecoveryKey();
    const res = await this.runBackupPipeline.execute({
      destination: 'GOOGLE_DRIVE',
      triggerType: 'AUTO_SCHEDULE',
      passphrase,
      recoveryKey,
      includeAttachments: prefs.includeAttachments,
      schemaVersion: this.schemaVersion,
    });
    return {
      outcome: 'SUCCEEDED',
      archiveName: res.archiveName,
      driveFileId: res.driveFileId,
      message: `Automatic encrypted backup uploaded (${res.archiveName}).`,
    };
  }

  private async recordDeferredOrSkipped(
    status: 'SKIPPED_NO_CHANGES' | 'DEFERRED_OFFLINE' | 'DEFERRED_WIFI_ONLY',
    nowIso: string,
    detail: string
  ): Promise<void> {
    const id = generateUuidV4(await this.crypto.randomBytes(16));
    await this.backupHistoryRepo.insertHistoryEntry({
      id,
      destination: 'GOOGLE_DRIVE',
      triggerType: 'AUTO_SCHEDULE',
      archiveName: 'auto_schedule_check.fzbak',
      sizeBytes: 0,
      includeAttachments: false,
      status,
      errorMessage: detail,
      schemaVersion: this.schemaVersion,
      startedAtUtc: nowIso,
      completedAtUtc: nowIso,
    });
  }
}
