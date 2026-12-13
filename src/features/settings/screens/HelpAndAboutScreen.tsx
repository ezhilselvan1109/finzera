import { Image, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SettingsRow,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'HelpAndAbout'>;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pinEmblem = require('../../../../assets/adaptive-icon.png') as number;

const ACCOUNTING_GUIDE_ITEMS: ReadonlyArray<{ readonly title: string; readonly summary: string }> = [
  {
    title: 'Transfers vs. Income & Expenses',
    summary:
      'Transfers move money between your own accounts (including Credit Card repayments) and never inflate Income or Expense totals.',
  },
  {
    title: 'Split Expenses & Refunds',
    summary:
      'Split expenses aggregate spending by each category split line. Partial or full refunds offset historical category expenses proportionally.',
  },
  {
    title: 'Multi-Currency & Immutable FX Snapshots',
    summary:
      'Transactions preserve their original currency and posting-date FX rate snapshot. Current account balances use separately stored latest rates.',
  },
  {
    title: 'Credit Cards, Debts & Savings Goals',
    summary:
      'Card purchases increase outstanding liability; repayments settle outstanding balances without double-counting expenses. Goals earmark targets cleanly.',
  },
  {
    title: 'Offline SQLCipher & Encrypted .fzbak Backups',
    summary:
      'Your vault lives 100% offline in AES-256 SQLCipher storage. Backups use client-side 600k PBKDF2 + AES-256-GCM encryption before Google Drive or local export.',
  },
];

export function HelpAndAboutScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const schemaVersion = useSessionStore((s) => s.dbSchemaVersion);
  const sqlCipherVersion = useSessionStore((s) => s.sqlCipherVersion);
  const container = getAppContainer();

  return (
    <View testID="help-about-screen" style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Help & About"
        subtitle="Offline accounting guide, security & app details"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface safeBottom>
        <ListCard>
          <View style={styles.brandHeader}>
            <Image
              source={pinEmblem}
              resizeMode="contain"
              accessibilityLabel="Finzera pin-F emblem"
              style={styles.emblem}
            />
            <View style={styles.flex}>
              <Text
                style={{
                  color: tokens.colors.textPrimary,
                  fontSize: tokens.typography.headingLg.fontSize,
                  fontWeight: '700',
                }}
              >
                Finzera Personal Finance
              </Text>
              <Text
                style={{
                  color: tokens.colors.textSecondary,
                  fontSize: tokens.typography.captionSm.fontSize,
                }}
              >
                Offline-First Personal Finance & Expense Manager (Android v1)
              </Text>
            </View>
          </View>
        </ListCard>

        <SectionHeader title="Accounting & Architecture Guide" />
        {ACCOUNTING_GUIDE_ITEMS.map((item) => (
          <ListCard key={item.title}>
            <View style={styles.guideBlock}>
              <Text
                style={{
                  color: tokens.colors.textPrimary,
                  fontSize: tokens.typography.labelMd.fontSize,
                  fontWeight: '700',
                }}
              >
                {item.title}
              </Text>
              <Text
                style={{
                  color: tokens.colors.textSecondary,
                  fontSize: tokens.typography.bodyMd.fontSize,
                  lineHeight: 20,
                }}
              >
                {item.summary}
              </Text>
            </View>
          </ListCard>
        ))}

        <SectionHeader title="Application & Security Information" />
        <ListCard>
          <View style={styles.guideBlock}>
            <KeyValueRow label="Version" value="0.1.0 (Android v1)" />
            <KeyValueRow label="Schema Version" value={`v${schemaVersion ?? container.schemaVersion}`} />
            <KeyValueRow label="Encryption" value={sqlCipherVersion ? `SQLCipher ${sqlCipherVersion}` : 'SQLCipher 256-bit'} />
            <KeyValueRow label="Backup Encryption" value="FZBAK1 · PBKDF2-600k + AES-256-GCM" />
            <KeyValueRow label="Cloud Policy" value="Zero backend · Optional Google Drive AppData" />
            <KeyValueRow label="License" value="MIT Open Architecture" />
          </View>
        </ListCard>

        <SectionHeader title="Quick Tools" />
        <SettingsRow
          icon="cloudUpload"
          title="Data Management & Backups"
          subtitle="Encrypted .fzbak backups, restore, CSV/XLSX/JSON import & export"
          testID="help-data-management-row"
          onPress={() => navigation.navigate('DataManagement')}
        />
        <SettingsRow
          icon="database"
          title="Vault & Recovery Diagnostics"
          subtitle="Verify SQLCipher, foreign keys, and launch backup restore"
          testID="help-diagnostics-row"
          onPress={() => navigation.navigate('RecoveryDiagnostics', { errorMessage: null })}
        />
        <SettingsRow
          icon="shield"
          title="Security Activity Log"
          subtitle="Review PIN, biometric, backup, restore, and export audit events"
          testID="help-security-log-row"
          onPress={() => navigation.navigate('SecurityActivityLog')}
        />
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  brandHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  emblem: { width: 48, height: 48, borderRadius: 12 },
  guideBlock: { gap: 6 },
});
