import { View } from 'react-native';
import { redactText } from '@core/logging/Logger';
import { useSessionStore } from '@core/session/SessionStore';
import {
  AppButton,
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

export interface RecoveryDiagnosticsScreenProps {
  errorMessage?: string | null;
  onRetryInitialization?: () => void;
  onBack?: () => void;
}

export function RecoveryDiagnosticsScreen({
  errorMessage,
  onRetryInitialization,
  onBack,
}: RecoveryDiagnosticsScreenProps) {
  const { tokens } = useAppTheme();
  const dbStatus = useSessionStore((s) => s.dbStatus);
  const schemaVersion = useSessionStore((s) => s.dbSchemaVersion);
  const sqlCipherVersion = useSessionStore((s) => s.sqlCipherVersion);
  const sanitizedError = errorMessage ? redactText(errorMessage) : null;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.colors.background }}>
      <GradientHeader
        title="Vault Diagnostics"
        subtitle="SQLCipher health & fail-closed status"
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
        ) : (
          <StateBanner
            kind="offline"
            title="Encrypted Local Storage Healthy"
            description="SQLCipher database opened offline using hardware keystore key custody."
          />
        )}

        <SectionHeader title="Storage & Encryption Runtime" />
        <ListCard>
          <View style={{ gap: 6 }}>
            <KeyValueRow label="Database Status" value={dbStatus} />
            <KeyValueRow
              label="Schema Version"
              value={schemaVersion !== null ? `v${schemaVersion}` : 'Unavailable'}
            />
            <KeyValueRow
              label="SQLCipher Engine"
              value={sqlCipherVersion ?? 'Not active / unavailable'}
            />
          </View>
        </ListCard>

        {onRetryInitialization ? (
          <AppButton
            title="Retry Encrypted Vault Unlock"
            onPress={onRetryInitialization}
            variant="primary"
          />
        ) : null}
      </PageSurface>
    </View>
  );
}
