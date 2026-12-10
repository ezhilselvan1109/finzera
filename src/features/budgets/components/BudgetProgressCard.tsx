import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppIcon, ProgressBar, StatusPill } from '@shared/components';
import type { UiStatusTone } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type {
  BudgetPeriodType,
  BudgetThresholdTone,
  BudgetUtilizationSummary,
} from '../domain/BudgetPolicy';

export interface BudgetProgressCardProps {
  readonly summary: BudgetUtilizationSummary;
  readonly formatAmount: (minor: number, currencyCode: string) => string;
  readonly isMasked?: boolean;
  readonly onPress?: () => void;
  readonly testID?: string;
}

const PERIOD_LABELS: Record<BudgetPeriodType, string> = {
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  YEARLY: 'Yearly',
  CUSTOM: 'Custom',
};

function mapToneToProgressBar(tone: BudgetThresholdTone): 'primary' | 'success' | 'warning' | 'danger' {
  switch (tone) {
    case 'danger':
      return 'danger';
    case 'warning':
    case 'caution':
      return 'warning';
    case 'safe':
    default:
      return 'primary';
  }
}

function mapToneToStatusPill(tone: BudgetThresholdTone): UiStatusTone {
  switch (tone) {
    case 'danger':
      return 'danger';
    case 'warning':
    case 'caution':
      return 'warning';
    case 'safe':
    default:
      return 'success';
  }
}

function formatScopeLabel(summary: BudgetUtilizationSummary): string {
  if (summary.scope === 'OVERALL') {
    return 'All Expense Categories';
  }
  if (summary.categoryNames.length <= 2) {
    return summary.categoryNames.join(', ');
  }
  return `${summary.categoryNames.slice(0, 2).join(', ')} +${summary.categoryNames.length - 2}`;
}

export function BudgetProgressCard({
  summary,
  formatAmount,
  isMasked = false,
  onPress,
  testID,
}: BudgetProgressCardProps) {
  const { tokens } = useAppTheme();
  const { budget } = summary;
  const pct = summary.utilizationPct ?? 0;

  const limitDisplay = isMasked
    ? '••••••'
    : formatAmount(summary.limitMinor, summary.reportingCurrencyCode);

  const spentDisplay = isMasked
    ? '••••••'
    : summary.fxUnavailable || summary.spentMinor === null
      ? 'FX Unavailable'
      : formatAmount(summary.spentMinor, summary.reportingCurrencyCode);

  const deltaText = isMasked
    ? '•••••• remaining'
    : summary.fxUnavailable || summary.spentMinor === null
      ? summary.nativeSubtotals.length > 0
        ? summary.nativeSubtotals
            .map((s) => formatAmount(s.spentMinor, s.currencyCode))
            .join(' · ')
        : 'Missing historical FX rate'
      : summary.overBudgetMinor > 0
        ? `Over by ${formatAmount(summary.overBudgetMinor, summary.reportingCurrencyCode)}`
        : `${formatAmount(summary.remainingMinor ?? 0, summary.reportingCurrencyCode)} left`;

  const statusLabel = summary.fxUnavailable
    ? 'FX Pending'
    : summary.overBudgetMinor > 0
      ? `${pct}% Over`
      : `${pct}% Used`;

  const content = (
    <View
      testID={testID}
      style={[
        styles.card,
        tokens.elevation.card,
        {
          backgroundColor: tokens.colors.card,
          borderColor:
            summary.overBudgetMinor > 0 && !summary.fxUnavailable
              ? tokens.colors.error
              : tokens.colors.border,
          borderRadius: tokens.radius.lg,
          padding: tokens.spacing.md,
          opacity: budget.isActive ? 1 : 0.72,
          gap: tokens.spacing.sm,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconBadge, { backgroundColor: tokens.colors.primarySoft, borderRadius: tokens.radius.md }]}>
          <AppIcon name="budget" size={18} color={tokens.colors.primary} />
        </View>
        <View style={styles.titleBlock}>
          <View style={styles.titleLine}>
            <Text
              numberOfLines={1}
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.bodyLg.fontSize,
                fontWeight: '700',
                flex: 1,
              }}
            >
              {budget.name}
            </Text>
            {!budget.isActive ? <StatusPill label="Archived" tone="neutral" /> : null}
            <StatusPill
              label={statusLabel}
              tone={summary.fxUnavailable ? 'warning' : mapToneToStatusPill(summary.tone)}
            />
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: tokens.colors.textMuted,
              fontSize: tokens.typography.captionSm.fontSize,
            }}
          >
            {PERIOD_LABELS[budget.periodType]} · {formatScopeLabel(summary)}
          </Text>
        </View>
      </View>

      <View style={styles.amountsRow}>
        <Text
          style={{
            color: tokens.colors.textPrimary,
            fontSize: tokens.typography.bodyMd.fontSize,
            fontWeight: '700',
          }}
        >
          {spentDisplay}{' '}
          <Text style={{ color: tokens.colors.textMuted, fontWeight: '500' }}>
            / {limitDisplay}
          </Text>
        </Text>
        <Text
          style={{
            color:
              summary.overBudgetMinor > 0 && !summary.fxUnavailable
                ? tokens.colors.error
                : tokens.colors.textSecondary,
            fontSize: tokens.typography.captionSm.fontSize,
            fontWeight: '600',
          }}
        >
          {deltaText}
        </Text>
      </View>

      <ProgressBar
        progressPercent={summary.fxUnavailable ? 0 : pct}
        tone={summary.fxUnavailable ? 'warning' : mapToneToProgressBar(summary.tone)}
        label={`${summary.periodWindow.startDate} to ${summary.periodWindow.endDate}`}
      />
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Budget ${budget.name}, ${statusLabel}`}
      onPress={onPress}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  amountsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
});
