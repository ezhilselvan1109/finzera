import { PressableFeedback } from 'heroui-native';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export interface TransactionRowProps {
  title: string;
  subtitle: string;
  formattedAmount: string;
  convertedSubtitle?: string;
  txKind: 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT';
  adjustmentTone?: 'INCOME' | 'EXPENSE' | 'NEUTRAL';
  icon?: AppIconName;
  onPress?: () => void;
  testID?: string;
}

export function TransactionRow({
  title,
  subtitle,
  formattedAmount,
  convertedSubtitle,
  txKind,
  adjustmentTone = 'NEUTRAL',
  icon,
  onPress,
  testID,
}: TransactionRowProps) {
  const { tokens } = useAppTheme();

  const semantic =
    txKind === 'INCOME'
      ? { color: tokens.colors.income, bg: tokens.colors.incomeBg, icon: icon ?? ('wallet' as AppIconName) }
      : txKind === 'TRANSFER'
        ? { color: tokens.colors.transfer, bg: tokens.colors.transferBg, icon: icon ?? ('transactions' as AppIconName) }
        : txKind === 'ADJUSTMENT'
          ? {
              color:
                adjustmentTone === 'INCOME'
                  ? tokens.colors.income
                  : adjustmentTone === 'EXPENSE'
                    ? tokens.colors.expense
                    : tokens.colors.primary,
              bg: tokens.colors.surfaceAlt,
              icon: icon ?? ('sliders' as AppIconName),
            }
          : { color: tokens.colors.expense, bg: tokens.colors.expenseBg, icon: icon ?? ('tag' as AppIconName) };

  const body = (
    <View style={styles.row}>
      <View
        style={[
          styles.badge,
          { backgroundColor: semantic.bg, borderRadius: tokens.radius.md },
        ]}
      >
        <AppIcon name={semantic.icon} size={20} color={semantic.color} />
      </View>

      <View style={styles.center}>
        <Text
          numberOfLines={1}
          style={{
            color: tokens.colors.textPrimary,
            fontSize: tokens.typography.bodyLg.fontSize,
            fontWeight: '600',
          }}
        >
          {title}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            color: tokens.colors.textMuted,
            fontSize: tokens.typography.captionSm.fontSize,
            marginTop: 2,
          }}
        >
          {subtitle}
        </Text>
      </View>

      <View style={styles.right}>
        <Text
          style={[
            styles.amount,
            {
              color: semantic.color,
              fontSize: tokens.typography.amountMd.fontSize,
              fontWeight: '700',
            },
          ]}
        >
          {formattedAmount}
        </Text>
        {convertedSubtitle ? (
          <Text
            style={[
              styles.amount,
              {
                color: tokens.colors.textMuted,
                fontSize: tokens.typography.amountSm.fontSize,
                marginTop: 2,
              },
            ]}
          >
            {convertedSubtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );

  if (!onPress) {
    return <View testID={testID}>{body}</View>;
  }

  return (
    <PressableFeedback
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${formattedAmount}`}
      animation={{ scale: { value: 0.99 } }}
      onPress={onPress}
      style={{
        minHeight: 56,
        justifyContent: 'center',
        borderRadius: tokens.radius.md,
        paddingHorizontal: tokens.spacing.xs,
        overflow: 'hidden',
      }}
    >
      <PressableFeedback.Highlight />
      {body}
    </PressableFeedback>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1 },
  right: { alignItems: 'flex-end' },
  amount: { fontVariant: ['tabular-nums'] },
});
