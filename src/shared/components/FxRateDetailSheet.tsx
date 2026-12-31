import { Surface } from 'heroui-native';
import { StyleSheet, Text, View } from 'react-native';
import type { FxFreshnessStatus } from '@features/fx/domain/FxConversionPolicy';
import { useAppTheme } from '@theme/theme';
import { AppButton } from './AppButton';
import { BottomSheetModal } from './BottomSheetModal';
import { KeyValueRow } from './KeyValueRow';
import { StatusPill } from './StatusPill';

export interface FxRateDetailItem {
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCode: string;
  readonly rateDisplayText: string;
  readonly effectiveDate: string;
  readonly retrievedAtUtc: string | null;
  readonly classificationLabel: string;
  readonly sourceLabel: string;
  readonly freshness: FxFreshnessStatus;
  readonly isReadOnlySnapshot?: boolean;
  readonly manualRateId?: string | null;
}

export interface FxRateDetailSheetProps {
  readonly visible: boolean;
  readonly item: FxRateDetailItem | null;
  readonly onClose: () => void;
  readonly onOverrideManual?: () => void;
  readonly onClearManual?: (rateId: string) => void;
  readonly onRefreshRates?: () => void;
  readonly refreshing?: boolean;
  readonly testID?: string;
}

function mapFreshnessTone(
  freshness: FxFreshnessStatus
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (freshness) {
    case 'FRESH':
      return 'success';
    case 'STALE':
      return 'warning';
    case 'EXPIRED':
      return 'danger';
    case 'MANUAL':
      return 'info';
    default:
      return 'neutral';
  }
}

function mapFreshnessLabel(freshness: FxFreshnessStatus): string {
  switch (freshness) {
    case 'FRESH':
      return 'Fresh (0-24h)';
    case 'STALE':
      return 'Stale (24h-7d)';
    case 'EXPIRED':
      return 'Expired (>7d)';
    case 'MANUAL':
      return 'Manual (Pinned)';
    case 'IDENTITY':
      return 'Same Currency (1:1)';
  }
}

export function FxRateDetailSheet({
  visible,
  item,
  onClose,
  onOverrideManual,
  onClearManual,
  onRefreshRates,
  refreshing = false,
  testID,
}: FxRateDetailSheetProps) {
  const { tokens } = useAppTheme();

  return (
    <BottomSheetModal
      visible={visible}
      title={item ? `FX Rate · ${item.baseCurrencyCode} -> ${item.quoteCurrencyCode}` : 'FX Rate Details'}
      subtitle={
        item?.isReadOnlySnapshot
          ? 'Immutable transaction-date snapshot (BR-FIN-019)'
          : 'Current valuation & precedence metadata'
      }
      onClose={onClose}
      testID={testID ?? 'fx-rate-detail-sheet'}
      footer={
        item && !item.isReadOnlySnapshot && (onOverrideManual || onRefreshRates || (item.manualRateId && onClearManual)) ? (
          <View style={styles.footerCol}>
            <View style={styles.footerRow}>
              {onOverrideManual ? (
                <View style={styles.half}>
                  <AppButton
                    testID="fx-detail-override-btn"
                    title="Override Rate"
                    variant="secondary"
                    onPress={onOverrideManual}
                  />
                </View>
              ) : null}
              {onRefreshRates ? (
                <View style={styles.half}>
                  <AppButton
                    testID="fx-detail-refresh-btn"
                    title={refreshing ? 'Refreshing...' : 'Refresh Now'}
                    loading={refreshing}
                    disabled={refreshing}
                    onPress={onRefreshRates}
                  />
                </View>
              ) : null}
            </View>
            {item.manualRateId && onClearManual ? (
              <AppButton
                testID="fx-detail-clear-manual-btn"
                title="Clear Manual Override"
                variant="destructive"
                onPress={() => onClearManual(item.manualRateId!)}
              />
            ) : null}
          </View>
        ) : undefined
      }
    >
      {item ? (
        <View style={styles.body}>
          <View style={styles.pillRow}>
            <StatusPill label={mapFreshnessLabel(item.freshness)} tone={mapFreshnessTone(item.freshness)} />
            <StatusPill label={item.classificationLabel} tone="neutral" />
          </View>

          <Surface
            variant="tertiary"
            background={null}
            style={[
              styles.card,
              {
                backgroundColor: tokens.colors.surfaceAlt,
                borderColor: tokens.colors.border,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <KeyValueRow label="Base Currency" value={item.baseCurrencyCode} />
            <KeyValueRow label="Quote Currency" value={item.quoteCurrencyCode} />
            <KeyValueRow
              label="Applied Rate"
              value={
                item.rateDisplayText.includes('=')
                  ? item.rateDisplayText
                  : `1 ${item.baseCurrencyCode} = ${item.rateDisplayText} ${item.quoteCurrencyCode}`
              }
              numeric
            />
            <KeyValueRow label="Effective Date" value={item.effectiveDate} />
            <KeyValueRow label="Source" value={item.sourceLabel} />
            <KeyValueRow
              label="Retrieved At (UTC)"
              value={item.retrievedAtUtc ? item.retrievedAtUtc.slice(0, 19).replace('T', ' ') : '—'}
            />
          </Surface>

          {item.isReadOnlySnapshot ? (
            <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.captionSm.fontSize }}>
              Historical transaction snapshots never recalculate when current market rates change.
            </Text>
          ) : null}
        </View>
      ) : null}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  footerCol: { gap: 8 },
  footerRow: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
