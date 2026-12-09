import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface KeyValueRowProps {
  label: string;
  value: string;
  valueColor?: string;
  numeric?: boolean;
  testID?: string;
}

export function KeyValueRow({
  label,
  value,
  valueColor,
  numeric = false,
  testID,
}: KeyValueRowProps) {
  const { tokens } = useAppTheme();

  return (
    <View testID={testID} style={[styles.row, { paddingVertical: tokens.spacing.xs }]}>
      <Text
        style={{
          color: tokens.colors.textSecondary,
          fontSize: tokens.typography.bodyMd.fontSize,
          flex: 1,
        }}
      >
        {label}
      </Text>
      <Text
        style={[
          {
            color: valueColor ?? tokens.colors.textPrimary,
            fontSize: tokens.typography.bodyMd.fontSize,
            fontWeight: '600',
          },
          numeric ? styles.tabular : undefined,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
