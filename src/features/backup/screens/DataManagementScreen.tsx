import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { DriveAuthStatus } from '@features/backup/infra/GoogleDriveAppDataClient';
import type { BackupHistoryRecord } from '@features/backup/use-cases/BackupManagementUseCases';
import type { RootStackParamList } from '@navigation/types';
import {
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SettingsRow,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'DataManagement'>;

export function DataManagementScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const [hasPassphrase, setHasPassphrase] = useState(false);
  const [driveStatus, setDriveStatus] = useState<DriveAuthStatus>({
    connected: false,
    connectedAtUtc: null,
    playServicesAvailable: false,
  });
  const [lastBackup, setLastBackup] = useState<BackupHistoryRecord | null>(null);
  const [autoLabel, setAutoLabel] = useState('Off');

  const refreshSummary = useCallback(async () => {
    try {
      const overview = await getAppContainer().platform.backupUseCases.getBackupOverview();
      setHasPassphrase(overview.hasPassphrase);
      setDriveStatus(overview.driveStatus);
      setLastBackup(
        overview.history.find((h) => h.status === 'SUCCEEDED') ?? overview.history[0] ?? null
      );
      setAutoLabel(
        overview.schedule.autoBackupEnabled && overview.schedule.frequency !== 'OFF'
          ? `${overview.schedule.frequency} · ${overview.schedule.preferredWindowLabel}`
          : 'Off'
      );
    } catch {
      // Non-blocking hub summary load
    }
  }, []);

  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary, focusTick]);

  return (
    <View testID="data-management-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Data Management"
        subtitle="Encrypted backups, restore & data portability"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface safeBottom>
        <StateBanner
          kind="offline"
          title="Zero Mandatory Cloud Architecture"
          description="Your ledger works 100% offline. Google Drive AppData syncs only encrypted .fzbak snapshots when you connect or schedule them."
        />

        <SectionHeader
          title="Vault Portability Status"
          rightSlot={
            <StatusPill
              label={hasPassphrase ? 'Passphrase Set' : 'Setup Needed'}
              tone={hasPassphrase ? 'success' : 'warning'}
            />
          }
        />
        <ListCard>
          <View style={styles.kvGap}>
            <KeyValueRow
              label="Encryption Standard"
              value="FZBAK1 · PBKDF2-600k + AES-256-GCM"
            />
            <KeyValueRow
              label="Google Drive AppData"
              value={driveStatus.connected ? 'Connected (drive.appdata)' : 'Disconnected'}
            />
            <KeyValueRow label="Automatic Drive Schedule" value={autoLabel} />
            <KeyValueRow
              label="Latest Backup"
              value={
                lastBackup
                  ? `${lastBackup.status} · ${(lastBackup.completedAtUtc ?? lastBackup.startedAtUtc).slice(0, 16).replace('T', ' ')}`
                  : 'No backups created yet'
              }
            />
          </View>
        </ListCard>

        <SectionHeader title="Backup & Recovery Workflows" />
        <SettingsRow
          icon="cloudUpload"
          title="Encrypted Backup & Auto-Sync"
          subtitle="Manage passphrase, recovery key, Drive AppData & local .fzbak"
          badgeText={hasPassphrase ? 'Ready' : 'Configure'}
          badgeTone={hasPassphrase ? 'success' : 'warning'}
          testID="dm-backup-restore-row"
          onPress={() => navigation.navigate('BackupRestore')}
        />
        <SettingsRow
          icon="download"
          title="Restore Backup (.fzbak / Drive)"
          subtitle="Decrypt, preview manifest & atomically restore with safety rollback"
          testID="dm-restore-row"
          onPress={() => navigation.navigate('Restore')}
        />

        <SectionHeader title="Spreadsheets & Receipts Portability" />
        <SettingsRow
          icon="share"
          title="Export Filtered Ledger Data"
          subtitle="CSV, XLSX, JSON & PDF exports with optional receipt attachments ZIP"
          testID="dm-export-row"
          onPress={() => navigation.navigate('ImportExport', { initialTab: 'EXPORT' })}
        />
        <SettingsRow
          icon="fileText"
          title="Guided Import (CSV / XLSX / JSON)"
          subtitle="Map columns, inspect validation/duplicates & import atomically"
          testID="dm-import-row"
          onPress={() => navigation.navigate('ImportExport', { initialTab: 'IMPORT' })}
        />
        <SettingsRow
          icon="database"
          title="Vault Diagnostics & Integrity"
          subtitle="Verify SQLCipher, foreign keys & startup recovery status"
          testID="dm-diagnostics-row"
          onPress={() => navigation.navigate('RecoveryDiagnostics', { errorMessage: null })}
        />
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  kvGap: { gap: 6 },
});
