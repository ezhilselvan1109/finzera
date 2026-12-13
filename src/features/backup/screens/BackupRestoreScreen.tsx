import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import { shareLocalBinaryArchive } from '@features/backup/infra/BackupFilePickerAdapter';
import type { DriveAuthStatus } from '@features/backup/infra/GoogleDriveAppDataClient';
import type {
  BackupHistoryRecord,
  BackupScheduleFrequency,
  BackupSchedulePreferences,
} from '@features/backup/use-cases/BackupManagementUseCases';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppInput,
  AppSwitch,
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'BackupRestore'>;

const FREQ_OPTIONS: Array<{ value: BackupScheduleFrequency; label: string }> = [
  { value: 'OFF', label: 'Off' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
];

export function BackupRestoreScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const [activeDestination, setActiveDestination] = useState<'LOCAL' | 'DRIVE'>(
    route.params?.initialTab ?? 'LOCAL'
  );
  const [hasPassphrase, setHasPassphrase] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [driveStatus, setDriveStatus] = useState<DriveAuthStatus>({
    connected: false,
    connectedAtUtc: null,
    playServicesAvailable: false,
  });
  const [schedule, setSchedule] = useState<BackupSchedulePreferences>({
    autoBackupEnabled: false,
    frequency: 'OFF',
    wifiOnly: true,
    includeAttachments: true,
    preferredWindowLabel: 'Preferred Window (Best-Effort)',
  });
  const [history, setHistory] = useState<BackupHistoryRecord[]>([]);

  const [passphraseInput, setPassphraseInput] = useState('');
  const [confirmPassphraseInput, setConfirmPassphraseInput] = useState('');
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    kind: 'success' | 'error' | 'warning' | 'info';
    title: string;
    description?: string;
  } | null>(null);

  const loadState = useCallback(async () => {
    try {
      const overview = await getAppContainer().platform.backupUseCases.getBackupOverview();
      setHasPassphrase(overview.hasPassphrase);
      setRecoveryKey(overview.recoveryKey);
      setSchedule(overview.schedule);
      setIncludeAttachments(overview.schedule.includeAttachments);
      setDriveStatus(overview.driveStatus);
      setHistory([...overview.history]);
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Unable to load backup settings',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState, focusTick]);

  const handleSavePassphrase = async () => {
    if (passphraseInput.length < 8) {
      setStatusBanner({
        kind: 'error',
        title: 'Passphrase too short',
        description: 'Enter at least 8 characters to protect your .fzbak archive.',
      });
      return;
    }
    if (passphraseInput !== confirmPassphraseInput) {
      setStatusBanner({
        kind: 'error',
        title: 'Passphrases do not match',
      });
      return;
    }
    setBusyAction('SAVE_PASSPHRASE');
    try {
      const res = await getAppContainer().platform.backupUseCases.configurePassphrase(passphraseInput);
      setPassphraseInput('');
      setConfirmPassphraseInput('');
      setShowRecoveryKey(true);
      await loadState();
      setStatusBanner({
        kind: 'success',
        title: 'Backup Passphrase & Recovery Key Saved',
        description: `Independent Recovery Key (${res.recoveryKey.slice(0, 9)}...) generated cleanly in Hardware Keystore.`,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Unable to save passphrase',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateRecoveryKey = async () => {
    setBusyAction('REGEN_KEY');
    try {
      await getAppContainer().platform.backupUseCases.regenerateRecoveryKey();
      setShowRecoveryKey(true);
      await loadState();
      setStatusBanner({
        kind: 'success',
        title: 'Recovery Key Regenerated',
        description: 'Write down or store this key outside this device before overwriting older backups.',
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Could not regenerate recovery key',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunLocalBackup = async () => {
    setBusyAction('RUN_LOCAL');
    setStatusBanner(null);
    try {
      const res = await getAppContainer().platform.backupUseCases.runManualLocalBackup({
        includeAttachments,
      });
      let shared = false;
      if (res.archiveUri) {
        shared = await shareLocalBinaryArchive({
          fileUri: res.archiveUri,
          mimeType: 'application/octet-stream',
          dialogTitle: `Save or Share ${res.archiveName}`,
        });
      }
      await loadState();
      setStatusBanner({
        kind: 'success',
        title: `Created ${res.archiveName}`,
        description: `${res.sizeBytes} bytes encrypted (.fzbak)${shared ? ' and handed to Android Share Sheet.' : ' inside Finzera local backups.'}`,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Encrypted backup failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunDriveBackup = async () => {
    setBusyAction('RUN_DRIVE');
    setStatusBanner(null);
    try {
      const res = await getAppContainer().platform.backupUseCases.runManualDriveBackup({
        includeAttachments,
      });
      await loadState();
      setStatusBanner({
        kind: 'success',
        title: 'Encrypted Google Drive Backup Uploaded',
        description: `${res.archiveName} (${res.sizeBytes} bytes) stored inside isolated drive.appdata.`,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Google Drive upload failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectDrive = async () => {
    setBusyAction('DRIVE_CONNECT');
    setStatusBanner(null);
    try {
      await getAppContainer().platform.backupUseCases.connectGoogleDrive();
      await loadState();
      setStatusBanner({
        kind: 'success',
        title: 'Google Drive Connected',
        description: 'Authorized strictly for hidden app-private drive.appdata backups.',
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Google Drive authorization unavailable',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnectDrive = async () => {
    setBusyAction('DRIVE_DISCONNECT');
    try {
      await getAppContainer().platform.backupUseCases.disconnectGoogleDrive();
      await loadState();
      setStatusBanner({
        kind: 'info',
        title: 'Google Drive Disconnected',
        description: 'Local backups and transactions remain completely untouched.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const updateSchedule = async (patch: Partial<BackupSchedulePreferences>) => {
    try {
      const updated = await getAppContainer().platform.backupUseCases.updateSchedulePreferences(patch);
      setSchedule(updated);
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Schedule update failed',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <View testID="backup-restore-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Encrypted Backup & Auto-Sync"
        subtitle="FZBAK1 client-side encryption · Independent passphrase (OD-009)"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface safeBottom>
        {statusBanner ? (
          <StateBanner
            kind={statusBanner.kind}
            title={statusBanner.title}
            description={statusBanner.description}
          />
        ) : null}

        <SectionHeader
          title="1. Backup Encryption Key (Independent from PIN)"
          rightSlot={
            <StatusPill
              label={hasPassphrase ? 'Configured' : 'Required'}
              tone={hasPassphrase ? 'success' : 'warning'}
            />
          }
        />
        <ListCard>
          <View style={styles.gapMd}>
            <AppInput
              testID="backup-passphrase-input"
              label={hasPassphrase ? 'Update Backup Passphrase (min 8 chars)' : 'Backup Passphrase (min 8 chars) *'}
              placeholder="Enter strong encryption passphrase"
              secureTextEntry
              value={passphraseInput}
              onChangeText={setPassphraseInput}
            />
            <AppInput
              testID="backup-passphrase-confirm-input"
              label="Confirm Passphrase *"
              placeholder="Re-enter passphrase"
              secureTextEntry
              value={confirmPassphraseInput}
              onChangeText={setConfirmPassphraseInput}
            />
            <AppButton
              testID="backup-save-passphrase-btn"
              title={busyAction === 'SAVE_PASSPHRASE' ? 'Saving...' : hasPassphrase ? 'Update Backup Passphrase' : 'Save Backup Passphrase'}
              onPress={() => {
                void handleSavePassphrase();
              }}
              disabled={busyAction !== null}
            />

            {recoveryKey ? (
              <View style={styles.gapSm}>
                <KeyValueRow
                  label="Recovery Key Slot"
                  value={showRecoveryKey ? recoveryKey : '••••-••••-••••-••••-••••-••••'}
                />
                <View style={styles.rowGap}>
                  <AppButton
                    testID="backup-toggle-recovery-btn"
                    title={showRecoveryKey ? 'Hide Key' : 'Reveal Key'}
                    variant="secondary"
                    onPress={() => setShowRecoveryKey((v) => !v)}
                  />
                  <AppButton
                    testID="backup-regen-recovery-btn"
                    title={busyAction === 'REGEN_KEY' ? 'Rotating...' : 'Regenerate'}
                    variant="ghost"
                    onPress={() => {
                      void handleRegenerateRecoveryKey();
                    }}
                    disabled={busyAction !== null}
                  />
                </View>
              </View>
            ) : null}
          </View>
        </ListCard>

        <SectionHeader title="2. Backup Destination & Options" />
        <SegmentedControl<'LOCAL' | 'DRIVE'>
          testID="backup-destination-tabs"
          value={activeDestination}
          onChange={setActiveDestination}
          options={[
            { value: 'LOCAL', label: 'Local .fzbak File' },
            { value: 'DRIVE', label: 'Google Drive AppData' },
          ]}
        />

        <ListCard>
          <View style={styles.gapMd}>
            <AppSwitch
              testID="backup-include-attachments-switch"
              label="Include Receipt Images & PDFs"
              description="Bundles verified attachment files inside encrypted .fzbak archive"
              value={includeAttachments}
              onValueChange={(next) => {
                setIncludeAttachments(next);
                void updateSchedule({ includeAttachments: next });
              }}
            />

            {activeDestination === 'LOCAL' ? (
              <AppButton
                testID="backup-create-local-btn"
                title={busyAction === 'RUN_LOCAL' ? 'Encrypting Archive...' : 'Create & Export Encrypted .fzbak'}
                disabled={!hasPassphrase || busyAction !== null}
                onPress={() => {
                  void handleRunLocalBackup();
                }}
              />
            ) : (
              <View style={styles.gapMd}>
                <KeyValueRow
                  label="Google Play Services"
                  value={driveStatus.playServicesAvailable ? 'Available' : 'Unavailable / Sideloaded'}
                />
                <KeyValueRow
                  label="OAuth Client"
                  value={
                    driveStatus.oauthClientIdConfigured
                      ? (driveStatus.oauthClientIdPreview ?? 'Configured')
                      : 'Not configured (.env)'
                  }
                />
                <KeyValueRow
                  label="Drive Connection"
                  value={driveStatus.connected ? 'Connected (appDataFolder)' : 'Not Connected'}
                />
                {driveStatus.connected ? (
                  <View style={styles.gapSm}>
                    <AppButton
                      testID="backup-upload-drive-btn"
                      title={busyAction === 'RUN_DRIVE' ? 'Encrypting & Uploading...' : 'Back Up to Google Drive Now'}
                      disabled={!hasPassphrase || busyAction !== null}
                      onPress={() => {
                        void handleRunDriveBackup();
                      }}
                    />
                    <AppButton
                      testID="backup-disconnect-drive-btn"
                      title="Disconnect Google Drive"
                      variant="ghost"
                      disabled={busyAction !== null}
                      onPress={() => {
                        void handleDisconnectDrive();
                      }}
                    />
                  </View>
                ) : (
                  <AppButton
                    testID="backup-connect-drive-btn"
                    title={busyAction === 'DRIVE_CONNECT' ? 'Authorizing...' : 'Connect Google Drive (AppData)'}
                    variant="secondary"
                    disabled={busyAction !== null}
                    onPress={() => {
                      void handleConnectDrive();
                    }}
                  />
                )}
              </View>
            )}
          </View>
        </ListCard>

        <SectionHeader title="3. Automatic Google Drive Schedule (WorkManager)" />
        <ListCard>
          <View style={styles.gapMd}>
            <AppSwitch
              testID="backup-auto-enabled-switch"
              label="Enable Automatic Cloud Backup"
              description={`${schedule.preferredWindowLabel} · Skips upload when no ledger changes exist`}
              value={schedule.autoBackupEnabled}
              onValueChange={(next) => {
                void updateSchedule({
                  autoBackupEnabled: next,
                  frequency: next && schedule.frequency === 'OFF' ? 'DAILY' : schedule.frequency,
                });
              }}
            />
            <SegmentedControl<BackupScheduleFrequency>
              testID="backup-frequency-select"
              value={schedule.frequency}
              options={FREQ_OPTIONS}
              onChange={(freq) => {
                void updateSchedule({
                  frequency: freq,
                  autoBackupEnabled: freq !== 'OFF',
                });
              }}
            />
            <AppSwitch
              testID="backup-wifi-only-switch"
              label="Wi-Fi Only"
              description="Defers scheduled Drive uploads on cellular metered data"
              value={schedule.wifiOnly}
              onValueChange={(next) => {
                void updateSchedule({ wifiOnly: next });
              }}
            />
          </View>
        </ListCard>

        <SectionHeader title={`Backup History (${history.length})`} />
        {history.length === 0 ? (
          <ListCard>
            <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.bodyMd.fontSize }}>
              No backup attempts recorded yet.
            </Text>
          </ListCard>
        ) : (
          history.slice(0, 10).map((item) => (
            <ListCard key={item.id}>
              <View style={styles.historyHeader}>
                <StatusPill
                  label={item.status}
                  tone={
                    item.status === 'SUCCEEDED'
                      ? 'success'
                      : item.status === 'FAILED'
                        ? 'danger'
                        : item.status.startsWith('SKIPPED') || item.status.startsWith('DEFERRED')
                          ? 'warning'
                          : 'neutral'
                  }
                />
                <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.captionSm.fontSize }}>
                  {item.destination} · {item.triggerType}
                </Text>
              </View>
              <Text
                style={{
                  color: tokens.colors.textPrimary,
                  fontSize: tokens.typography.bodyMd.fontSize,
                  fontWeight: '600',
                  marginTop: 6,
                }}
              >
                {item.archiveName}
              </Text>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.captionSm.fontSize }}>
                {item.startedAtUtc.slice(0, 19).replace('T', ' ')} UTC · {item.sizeBytes} bytes
                {item.errorMessage ? ` · ${item.errorMessage}` : ''}
              </Text>
            </ListCard>
          ))
        )}
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gapMd: { gap: 12 },
  gapSm: { gap: 8 },
  rowGap: { flexDirection: 'row', gap: 10 },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
