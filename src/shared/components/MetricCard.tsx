import { Card } from 'heroui-native';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export type MetricCardTone = 'neutral' | 'income' | 'expense' | 'transfer';

export interface MetricCardProps {
  label: string;
  value: string;
  subtitle?: string;
  tone?: MetricCardTone;
  icon?: AppIconName;
  testID?: string;
}

export function MetricCard({
  label,
  value,
  subtitle,
  tone = 'neutral',
  icon,
  testID,
}: MetricCardProps) {
  const { tokens, herouiAdapter } = useAppTheme();
  const palette =
    tone === 'income'
      ? { bg: tokens.colors.incomeBg, fg: tokens.colors.income }
      : tone === 'expense'
        ? { bg: tokens.colors.expenseBg, fg: tokens.colors.expense }
        : tone === 'transfer'
          ? { bg: tokens.colors.transferBg, fg: tokens.colors.transfer }
          : { bg: tokens.colors.surface, fg: tokens.colors.textPrimary };

  return (
    <Card
      testID={testID}
      variant="default"
      style={[
        styles.card,
        tokens.elevation.card,
        {
          backgroundColor: palette.bg,
          borderColor: tokens.colors.border,
          borderRadius: tokens.radius.md,
          padding: tokens.spacing.mdCompact,
          gap: 4,
        },
      ]}
    >
      <View style={styles.topRow}>
        {icon ? <AppIcon name={icon} size={16} color={palette.fg} /> : null}
        <Text
          numberOfLines={1}
          style={{
            color: tokens.colors.textSecondary,
            fontSize: tokens.typography.captionSm.fontSize,
            fontWeight: '600',
            flex: 1,
          }}
        >
          {label}
        </Text>
      </View>
      <Text
        numberOfLines={1}
        style={[
          herouiAdapter.numericTextStyle,
          {
            color: palette.fg,
            fontSize: tokens.typography.amountLg.fontSize,
            fontWeight: '700',
          },
        ]}
      >
        {value}
      </Text>
      {subtitle ? (
        <Text numberOfLines={1} style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.captionSm.fontSize }}>
          {subtitle}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
