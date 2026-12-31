import { Surface } from 'heroui-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { FxFreshnessStatus } from '@features/fx/domain/FxConversionPolicy';
import { useAppTheme } from '@theme/theme';
import { AppButton } from './AppButton';
import { AppIcon } from './AppIcon';
import { StatusPill } from './StatusPill';

export interface FxConversionBannerProps {
  readonly mode: 'CONVERTED' | 'UNAVAILABLE';
  readonly title: string;
  readonly rateSummaryText?: string;
  readonly metaText?: string;
  readonly freshness?: FxFreshnessStatus;
  readonly onPressDetails?: () => void;
  readonly onPressManualRate?: () => void;
  readonly onPressRefresh?: () => void;
  readonly refreshing?: boolean;
  readonly testID?: string;
}

function getFreshnessBadge(freshness?: FxFreshnessStatus): {
  readonly label: string;
  readonly tone: 'success' | 'warning' | 'info' | 'danger' | 'neutral';
} | null {
  if (!freshness || freshness === 'IDENTITY') return null;
  if (freshness === 'MANUAL') return { label: 'Manual Rate', tone: 'info' };
  if (freshness === 'FRESH') return { label: 'Fresh (<=24h)', tone: 'success' };
  if (freshness === 'STALE') return { label: 'Stale (>24h)', tone: 'warning' };
  return { label: 'Expired (>7d)', tone: 'danger' };
}

export function FxConversionBanner({
  mode,
  title,
  rateSummaryText,
  metaText,
  freshness,
  onPressDetails,
  onPressManualRate,
  onPressRefresh,
  refreshing = false,
  testID,
}: FxConversionBannerProps) {
  const { tokens } = useAppTheme();
  const isWarn = mode === 'UNAVAILABLE' || freshness === 'STALE' || freshness === 'EXPIRED';
  const badge = getFreshnessBadge(freshness);

  const bg = isWarn ? tokens.colors.warningBg : tokens.colors.surfaceAlt;
  const border = isWarn ? tokens.colors.warning : tokens.colors.border;
  const iconColor = isWarn ? tokens.colors.warning : tokens.colors.primary;

  return (
    <Surface
      testID={testID}
      variant="default"
      background={null}
      style={[
        styles.container,
        {
          backgroundColor: bg,
          borderColor: border,
          borderRadius: tokens.radius.md,
          padding: tokens.spacing.sm + 4,
          gap: 8,
        },
      ]}
    >
      <Pressable
        accessibilityRole={onPressDetails ? 'button' : 'text'}
        disabled={!onPressDetails}
        onPress={onPressDetails}
        style={styles.topRow}
      >
        <View style={[styles.iconWrap, { backgroundColor: tokens.colors.surface }]}>
          <AppIcon name="globe" size={16} color={iconColor} />
        </View>

        <View style={styles.textCol}>
          <View style={styles.titleRow}>
            <Text
              numberOfLines={2}
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.bodyMd.fontSize,
                fontWeight: '700',
                flex: 1,
              }}
            >
              {title}
            </Text>
            {badge ? <StatusPill label={badge.label} tone={badge.tone} /> : null}
          </View>

          {rateSummaryText ? (
            <Text
              style={{
                color: tokens.colors.textSecondary,
                fontSize: tokens.typography.captionSm.fontSize,
                fontVariant: ['tabular-nums'],
                marginTop: 2,
              }}
            >
              {rateSummaryText}
            </Text>
          ) : null}

          {metaText ? (
            <Text
              style={{
                color: tokens.colors.textMuted,
                fontSize: 11,
                marginTop: 2,
              }}
            >
              {metaText}
            </Text>
          ) : null}
        </View>

        {onPressDetails ? (
          <AppIcon name="chevronRight" size={18} color={tokens.colors.textMuted} />
        ) : null}
      </Pressable>

      {onPressManualRate || onPressRefresh ? (
        <View style={styles.actionsRow}>
          {onPressManualRate ? (
            <View style={styles.actionBtnWrap}>
              <AppButton
                testID={testID ? `${testID}-manual-btn` : undefined}
                title="Enter Manual Rate"
                variant="secondary"
                onPress={onPressManualRate}
              />
            </View>
          ) : null}
          {onPressRefresh ? (
            <View style={styles.actionBtnWrap}>
              <AppButton
                testID={testID ? `${testID}-refresh-btn` : undefined}
                title={refreshing ? 'Refreshing...' : 'Refresh'}
                variant="primary"
                loading={refreshing}
                disabled={refreshing}
                onPress={onPressRefresh}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  actionBtnWrap: {
    flex: 1,
  },
});
