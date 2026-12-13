import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { VaultDiagnosticsReport } from '@features/settings/use-cases/DiagnosticsUseCase';
import type { RootStackParamList } from '@navigation/types';
import { redactText } from '@core/logging/Logger';
import {
  AppButton,
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

export interface RecoveryDiagnosticsScreenProps {
  errorMessage?: string | null;
  onRetryInitialization?: () => void;
  onLaunchRestore?: () => void;
  onOpenSecurityLog?: () => void;
  onBack?: () => void;
}

export function RecoveryDiagnosticsScreen({
  errorMessage,
  onRetryInitialization,
  onLaunchRestore,
  onOpenSecurityLog,
  onBack,
}: RecoveryDiagnosticsScreenProps) {
  const { tokens } = useAppTheme();
  const dbStatus = useSessionStore((s) => s.dbStatus);
  const schemaVersion = useSessionStore((s) => s.dbSchemaVersion);
  const sqlCipherVersion = useSessionStore((s) => s.sqlCipherVersion);
  const sanitizedError = errorMessage ? redactText(errorMessage) : null;

  const [report, setReport] = useState<VaultDiagnosticsReport | null>(null);
  const [checking, setChecking] = useState(false);

  const runLiveDiagnostics = useCallback(async () => {
    if (dbStatus !== 'READY') return;
    setChecking(true);
    try {
      const rep = await getAppContainer().platform.diagnosticsUseCase.runDiagnostics();
      setReport(rep);
    } catch {
      setReport(null);
    } finally {
      setChecking(false);
    }
  }, [dbStatus]);

  useEffect(() => {
    void runLiveDiagnostics();
  }, [runLiveDiagnostics]);

  return (
    <View testID="recovery-diagnostics-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Vault & Recovery Diagnostics"
        subtitle="SQLCipher integrity checks & restore recovery"
        includeTopSafeArea
        onBack={onBack}
      />

      <PageSurface safeBottom>
        {sanitizedError ? (
          <StateBanner
            kind="error"
            title="Encrypted Vault Initialization Error"
            description={sanitizedError}
          />
        ) : report?.rolledBackOnLastStartup ? (
          <StateBanner
            kind="warning"
            title="Interrupted Restore Rolled Back"
            description="An incomplete restore was safely rolled back on startup using your pre-restore safety snapshot."
          />
        ) : (
          <StateBanner
            kind="offline"
            title={report?.overallHealthy === false ? 'Diagnostics Attention Needed' : 'Encrypted Local Vault Healthy'}
            description="SQLCipher database operates offline with Hardware Keystore custody."
          />
        )}

        <SectionHeader
          title="Storage & Integrity Runtime"
          rightSlot={report ? <StatusPill label={report.overallHealthy ? 'HEALTHY' : 'CHECK'} tone={report.overallHealthy ? 'success' : 'warning'} /> : undefined}
        />
        <ListCard>
          <View style={styles.listGap}>
            <KeyValueRow label="Database Status" value={dbStatus} />
            <KeyValueRow
              label="Schema Version"
              value={schemaVersion !== null ? `v${schemaVersion}` : 'Unavailable'}
            />
            <KeyValueRow
              label="SQLCipher Engine"
              value={sqlCipherVersion ?? 'Not active / unavailable'}
            />
            {report ? (
              <>
                <KeyValueRow
                  label="PRAGMA foreign_key_check"
                  value={report.foreignKeyViolationsCount === 0 ? '0 violations' : `${report.foreignKeyViolationsCount} violation(s)`}
                />
                <KeyValueRow label="PRAGMA quick_check" value={report.quickCheckResult} />
                <KeyValueRow
                  label="Missing Receipt Files"
                  value={String(report.missingAttachmentFilesCount)}
                />
                <KeyValueRow
                  label="Backup Passphrase"
                  value={report.hasBackupPassphraseConfigured ? 'Configured (SecureStore)' : 'Not configured'}
                />
                <KeyValueRow
                  label="Google Drive AppData"
                  value={report.driveConnected ? 'Connected' : 'Not connected'}
                />
                <KeyValueRow
                  label="Google OAuth Client"
                  value={report.oauthClientIdConfigured ? report.oauthClientIdPreview : 'Not configured'}
                />
                <KeyValueRow
                  label="Last Backup"
                  value={report.lastSuccessfulBackupUtc ? report.lastSuccessfulBackupUtc.slice(0, 19).replace('T', ' ') : 'None yet'}
                />
              </>
            ) : null}
          </View>
        </ListCard>

        <View style={styles.actions}>
          {onRetryInitialization ? (
            <AppButton
              testID="diagnostics-retry-unlock-btn"
              title="Retry Encrypted Vault Unlock"
              onPress={onRetryInitialization}
              variant="primary"
            />
          ) : null}
          {dbStatus === 'READY' ? (
            <AppButton
              testID="diagnostics-rerun-checks-btn"
              title={checking ? 'Running Integrity Checks...' : 'Re-Run Vault Integrity Checks'}
              onPress={() => {
                void runLiveDiagnostics();
              }}
              variant="secondary"
              disabled={checking}
            />
          ) : null}
          {onLaunchRestore && dbStatus === 'READY' ? (
            <AppButton
              testID="diagnostics-launch-restore-btn"
              title="Restore From .fzbak or Google Drive"
              onPress={onLaunchRestore}
              variant="secondary"
            />
          ) : null}
          {onOpenSecurityLog && dbStatus === 'READY' ? (
            <AppButton
              testID="diagnostics-security-log-btn"
              title="View Security Activity Log"
              onPress={onOpenSecurityLog}
              variant="ghost"
            />
          ) : null}
        </View>
      </PageSurface>
    </View>
  );
}

export function RecoveryDiagnosticsRouteScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, 'RecoveryDiagnostics'>) {
  return (
    <RecoveryDiagnosticsScreen
      errorMessage={route.params?.errorMessage}
      onBack={() => navigation.goBack()}
      onLaunchRestore={() => navigation.navigate('Restore')}
      onOpenSecurityLog={() => navigation.navigate('SecurityActivityLog')}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  listGap: { gap: 6 },
  actions: { gap: 10 },
});
