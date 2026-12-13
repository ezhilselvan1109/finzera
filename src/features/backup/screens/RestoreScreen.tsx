import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import { pickLocalFileWithBytes } from '@features/backup/infra/BackupFilePickerAdapter';
import type { DriveBackupFileEntry } from '@features/backup/infra/GoogleDriveAppDataClient';
import type { VerifiedRestorePreview } from '@features/backup/use-cases/ExecuteRestoreUseCase';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppInput,
  ConfirmationModal,
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Restore'>;

export function RestoreScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const [source, setSource] = useState<'LOCAL_FILE' | 'GOOGLE_DRIVE'>(
    route.params?.source ?? 'LOCAL_FILE'
  );
  const [selectedFile, setSelectedFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveBackupFileEntry[]>([]);
  const [selectedDriveFile, setSelectedDriveFile] = useState<DriveBackupFileEntry | null>(null);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [preview, setPreview] = useState<VerifiedRestorePreview | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    kind: 'success' | 'error' | 'warning' | 'info';
    title: string;
    description?: string;
  } | null>(null);

  const handlePickLocalFzbak = async () => {
    setBanner(null);
    setPreview(null);
    try {
      const picked = await pickLocalFileWithBytes({
        fs: getAppContainer().infra.fs,
        mimeTypes: ['application/octet-stream', '*/*'],
      });
      if (!picked) return;
      setSelectedFile({ name: picked.name, bytes: picked.bytes });
      setBanner({
        kind: 'info',
        title: `Selected ${picked.name}`,
        description: `${picked.bytes.byteLength} bytes ready. Enter your backup passphrase or recovery key to decrypt and preview.`,
      });
    } catch (err) {
      setBanner({
        kind: 'error',
        title: 'Unable to open selected file',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleLoadDriveBackups = useCallback(async () => {
    setBusy('DRIVE_LIST');
    setBanner(null);
    try {
      const container = getAppContainer();
      const overview = await container.platform.backupUseCases.getBackupOverview();
      if (!overview.driveStatus.connected) {
        await container.platform.backupUseCases.connectGoogleDrive();
      }
      const list = await container.platform.backupUseCases.listDriveBackups();
      setDriveFiles(list);
      if (list.length > 0 && !selectedDriveFile) {
        setSelectedDriveFile(list[0]!);
      }
      if (list.length === 0) {
        setBanner({
          kind: 'info',
          title: 'No backups found in Google Drive AppData',
          description: 'Select Local .fzbak File instead or create a Drive backup first.',
        });
      }
    } catch (err) {
      setBanner({
        kind: 'error',
        title: 'Unable to list Google Drive backups',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(null);
    }
  }, [selectedDriveFile]);

  const handleDecryptPreview = async () => {
    if (!passphraseInput.trim()) {
      setBanner({
        kind: 'error',
        title: 'Passphrase or recovery key required',
      });
      return;
    }
    setBusy('DECRYPT');
    setBanner(null);
    try {
      const container = getAppContainer();
      let result: VerifiedRestorePreview;
      if (source === 'LOCAL_FILE') {
        if (!selectedFile) {
          setBanner({ kind: 'error', title: 'Select a .fzbak backup file first.' });
          return;
        }
        result = await container.platform.backupUseCases.previewRestoreFromBytes({
          archiveName: selectedFile.name,
          archiveBytes: selectedFile.bytes,
          passphraseOrRecoveryKey: passphraseInput,
        });
      } else {
        if (!selectedDriveFile) {
          setBanner({ kind: 'error', title: 'Select a Google Drive backup file first.' });
          return;
        }
        result = await container.platform.backupUseCases.previewRestoreFromDrive({
          fileId: selectedDriveFile.id,
          archiveName: selectedDriveFile.name,
          passphraseOrRecoveryKey: passphraseInput,
        });
      }
      setPreview(result);
      setBanner({
        kind: 'success',
        title: 'Archive Decrypted & SHA-256 Verified',
        description: `Unlocked cleanly via ${result.verifiedSlotType}. Review manifest details before confirming swap.`,
      });
    } catch (err) {
      setPreview(null);
      setBanner({
        kind: 'error',
        title: 'Backup verification failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(null);
    }
  };

  const handleExecuteRestore = async () => {
    if (!preview) return;
    setConfirmOpen(false);
    setBusy('RESTORING');
    setBanner(null);
    try {
      const res = await getAppContainer().platform.backupUseCases.executeRestore(preview);
      setPreview(null);
      setPassphraseInput('');
      setBanner({
        kind: 'success',
        title: 'Vault Restored Successfully',
        description: `Restored ${res.archiveName} (schema v${res.restoredSchemaVersion} -> v${res.currentAppSchemaVersion}, ${res.attachmentsRestoredCount} receipt file(s)).`,
      });
      if (useSessionStore.getState().onboardingCompleted) {
        navigation.reset({ index: 0, routes: [{ name: 'WorkspaceShell' }] });
      }
    } catch (err) {
      setBanner({
        kind: 'error',
        title: 'Restore rolled back safely',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View testID="restore-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Restore Encrypted Backup"
        subtitle="Verify .fzbak integrity before atomic vault replacement"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface safeBottom>
        <StateBanner
          kind="warning"
          title="Atomic Overwrite with Safety Rollback"
          description="Restoring replaces your current local vault only after passphrase & SHA-256 verification. A safety snapshot protects against mid-restore interruption."
        />

        {banner ? (
          <StateBanner kind={banner.kind} title={banner.title} description={banner.description} />
        ) : null}

        <SegmentedControl<'LOCAL_FILE' | 'GOOGLE_DRIVE'>
          testID="restore-source-tabs"
          value={source}
          onChange={(next) => {
            setSource(next);
            setPreview(null);
          }}
          options={[
            { value: 'LOCAL_FILE', label: 'Local .fzbak File' },
            { value: 'GOOGLE_DRIVE', label: 'Google Drive AppData' },
          ]}
        />

        {source === 'LOCAL_FILE' ? (
          <ListCard>
            <View style={styles.gapMd}>
              <KeyValueRow
                label="Selected File"
                value={selectedFile ? `${selectedFile.name} (${selectedFile.bytes.byteLength} B)` : 'None'}
              />
              <AppButton
                testID="restore-choose-local-btn"
                title="Choose .fzbak File"
                variant="secondary"
                disabled={busy !== null}
                onPress={() => {
                  void handlePickLocalFzbak();
                }}
              />
            </View>
          </ListCard>
        ) : (
          <ListCard>
            <View style={styles.gapMd}>
              <AppButton
                testID="restore-load-drive-btn"
                title={busy === 'DRIVE_LIST' ? 'Loading Drive Backups...' : 'Refresh Google Drive Backups'}
                variant="secondary"
                disabled={busy !== null}
                onPress={() => {
                  void handleLoadDriveBackups();
                }}
              />
              {driveFiles.map((f) => {
                const selected = selectedDriveFile?.id === f.id;
                return (
                  <AppButton
                    key={f.id}
                    testID={`restore-drive-file-${f.id}`}
                    title={`${selected ? '✓ ' : ''}${f.name} (${f.sizeBytes} B)`}
                    variant={selected ? 'primary' : 'ghost'}
                    onPress={() => {
                      setSelectedDriveFile(f);
                      setPreview(null);
                    }}
                  />
                );
              })}
            </View>
          </ListCard>
        )}

        <SectionHeader title="Decrypt & Verify Manifest" />
        <ListCard>
          <View style={styles.gapMd}>
            <AppInput
              testID="restore-passphrase-input"
              label="Backup Passphrase or Recovery Key *"
              placeholder="Enter passphrase or recovery key"
              secureTextEntry
              value={passphraseInput}
              onChangeText={setPassphraseInput}
            />
            <AppButton
              testID="restore-decrypt-preview-btn"
              title={busy === 'DECRYPT' ? 'Decrypting & Verifying SHA-256...' : 'Verify & Preview Backup Manifest'}
              disabled={busy !== null}
              onPress={() => {
                void handleDecryptPreview();
              }}
            />
          </View>
        </ListCard>

        {preview ? (
          <>
            <SectionHeader title="Verified Backup Manifest Preview" />
            <ListCard>
              <View style={styles.gapSm}>
                <KeyValueRow label="Archive" value={preview.archiveName} />
                <KeyValueRow
                  label="Created At"
                  value={preview.manifest.createdAtUtc.slice(0, 19).replace('T', ' ') + ' UTC'}
                />
                <KeyValueRow
                  label="Schema / Currency"
                  value={`v${preview.manifest.schemaVersion} · ${preview.manifest.reportingCurrencyCode}`}
                />
                <KeyValueRow label="Accounts" value={String(preview.manifest.recordCounts.accounts)} />
                <KeyValueRow label="Transactions" value={String(preview.manifest.recordCounts.transactions)} />
                <KeyValueRow
                  label="Budgets / Debts / Goals"
                  value={`${preview.manifest.recordCounts.budgets} / ${preview.manifest.recordCounts.debts} / ${preview.manifest.recordCounts.savingsGoals}`}
                />
                <KeyValueRow
                  label="Verified Receipt Files"
                  value={String(preview.attachmentFiles.size)}
                />
              </View>
              <Text
                style={{
                  color: tokens.colors.error,
                  fontSize: tokens.typography.captionSm.fontSize,
                  marginTop: 10,
                }}
              >
                Restoring replaces current local financial records with this verified snapshot.
              </Text>
              <View style={{ marginTop: 12 }}>
                <AppButton
                  testID="restore-execute-btn"
                  title={busy === 'RESTORING' ? 'Restoring Atomically...' : 'Restore This Vault Now'}
                  disabled={busy !== null}
                  onPress={() => setConfirmOpen(true)}
                />
              </View>
            </ListCard>
          </>
        ) : null}
      </PageSurface>

      <ConfirmationModal
        visible={confirmOpen}
        tone="danger"
        title="Confirm Atomic Vault Restore?"
        description="Your current local ledger and receipt files will be replaced with the verified backup snapshot. A safety snapshot will be created before swapping."
        confirmLabel="Restore Vault"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          void handleExecuteRestore();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gapMd: { gap: 12 },
  gapSm: { gap: 6 },
});
