import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  EmptyState,
  FilterChipGroup,
  GradientHeader,
  ListCard,
  PageSurface,
  SearchField,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AttachmentFullscreenModal } from '../components/AttachmentFullscreenModal';
import {
  classifyAttachmentKind,
  formatAttachmentSize,
  type AttachmentVaultItem,
} from '../domain/AttachmentPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'ReceiptsVault'>;
type KindFilter = 'ALL' | 'IMAGE' | 'DOCUMENT';

const KIND_CHIPS: readonly { value: KindFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'IMAGE', label: 'Images' },
  { value: 'DOCUMENT', label: 'Documents' },
];

export function ReceiptsVaultScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('ALL');
  const [items, setItems] = useState<AttachmentVaultItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<AttachmentVaultItem | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadVault = useCallback(async () => {
    try {
      setErrorMessage(null);
      const list = await getAppContainer().ledger.attachmentUseCases.listVault({
        search,
        kind: kindFilter,
      });
      setItems(list);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load receipts vault.');
    }
  }, [kindFilter, search]);

  useEffect(() => {
    void loadVault();
  }, [loadVault, focusTick]);

  const handleCleanupOrphans = async () => {
    try {
      setErrorMessage(null);
      const removed = await getAppContainer().ledger.attachmentUseCases.cleanupOrphanFiles();
      setStatusMessage(
        removed === 0
          ? 'Storage vault checked — zero orphaned files found.'
          : `Cleaned up ${removed} orphaned receipt file(s) from disk.`
      );
      await loadVault();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Orphan cleanup failed.');
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    await getAppContainer().ledger.attachmentUseCases.removeAttachment(attachmentId, true);
    setStatusMessage('Receipt attachment deleted.');
    await loadVault();
  };

  const impairedCount = items.filter((i) => i.integrityStatus !== 'VERIFIED').length;

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="receipts-vault-header"
        title="Receipts & Documents"
        subtitle={`${items.length} file${items.length === 1 ? '' : 's'} · Offline SHA-256 vault`}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface contentContainerStyle={styles.scrollContent}>
        <SearchField
          testID="receipts-search-input"
          value={search}
          onChangeText={setSearch}
          placeholder="Search filename, transaction title, or account..."
        />

        <FilterChipGroup
          testID="receipts-kind-chips"
          options={KIND_CHIPS}
          value={kindFilter}
          onChange={setKindFilter}
        />

        {impairedCount > 0 ? (
          <StateBanner
            kind="warning"
            title={`${impairedCount} receipt file(s) missing or altered`}
            description="Open an affected receipt to inspect details or clean up orphaned references."
          />
        ) : null}

        {statusMessage ? <StateBanner kind="success" title={statusMessage} /> : null}
        {errorMessage ? (
          <StateBanner kind="error" title="Vault error" description={errorMessage} />
        ) : null}

        <AppButton
          testID="receipts-cleanup-orphans-btn"
          title="Scan & Clean Orphan Files"
          variant="secondary"
          onPress={() => {
            void handleCleanupOrphans();
          }}
        />

        {items.length === 0 ? (
          <EmptyState
            icon="fileText"
            title="No receipts yet"
            description="Attach camera photos, gallery images, or PDFs inside Add/Edit Transaction or Transaction Details."
          />
        ) : (
          <View style={styles.listCol}>
            {items.map((item) => {
              const kind = classifyAttachmentKind(item.mimeType);
              const tone =
                item.integrityStatus === 'VERIFIED'
                  ? 'success'
                  : item.integrityStatus === 'MISSING'
                    ? 'danger'
                    : 'warning';
              const integrityLabel =
                item.integrityStatus === 'VERIFIED'
                  ? 'Verified'
                  : 'File Missing or Altered';

              return (
                <Pressable
                  key={item.id}
                  testID={`receipt-vault-card-${item.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.fileName ?? 'Receipt'}, ${integrityLabel}`}
                  onPress={() => setSelectedItem(item)}
                >
                  <ListCard>
                    <View style={styles.cardRow}>
                      <View
                        style={[
                          styles.iconBadge,
                          {
                            backgroundColor: tokens.colors.surfaceTint,
                            borderRadius: tokens.radius.md,
                          },
                        ]}
                      >
                        <AppIcon
                          name={kind === 'IMAGE' ? 'eye' : 'fileText'}
                          size={20}
                          color={tokens.colors.primary}
                        />
                      </View>
                      <View style={styles.cardBody}>
                        <Text
                          numberOfLines={1}
                          style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 15 }}
                        >
                          {item.fileName ?? 'Receipt Document'}
                        </Text>
                        <Text style={{ color: tokens.colors.textSecondary, fontSize: 13 }}>
                          {(item.txTitle ?? item.txType)} · {LocalDateFormatter.formatDate(item.txDate, regional.dateFormat)}
                        </Text>
                        <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                          {formatAttachmentSize(item.fileSizeBytes)} · {item.accountName} ·{' '}
                          {isMasked
                            ? '••••••'
                            : MoneyFormatter.format(item.amountMinor, {
                                currencyCode: item.currencyCode,
                                grouping: regional.numberGrouping,
                                decimalSeparator: regional.decimalSeparator,
                                symbolPlacement: regional.currencySymbolPlacement,
                              })}
                        </Text>
                      </View>
                      <StatusPill label={integrityLabel} tone={tone} />
                    </View>
                  </ListCard>
                </Pressable>
              );
            })}
          </View>
        )}
      </PageSurface>

      <AttachmentFullscreenModal
        visible={selectedItem !== null}
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onOpenTransaction={(txId) =>
          navigation.navigate('TransactionDetails', { transactionId: txId })
        }
        onDeleteAttachment={handleDeleteAttachment}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { gap: 12, paddingBottom: 32 },
  listCol: { gap: 10 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, gap: 3 },
});
