import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface FilterChipOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface FilterChipGroupProps<T extends string> {
  options: readonly FilterChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

export function FilterChipGroup<T extends string>({
  options,
  value,
  onChange,
  testID,
}: FilterChipGroupProps<T>) {
  const { tokens } = useAppTheme();

  return (
    <ScrollView
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(opt.value)}
            style={[
              styles.chip,
              {
                minHeight: tokens.minTouchTargetDp,
                paddingHorizontal: tokens.spacing.mdCompact,
                borderRadius: tokens.radius.pill,
                backgroundColor: active ? tokens.colors.primary : tokens.colors.surfaceAlt,
                borderColor: active ? tokens.colors.primary : tokens.colors.border,
              },
            ]}
          >
            <Text
              style={{
                color: active ? tokens.colors.primaryText : tokens.colors.textSecondary,
                fontSize: tokens.typography.labelMd.fontSize,
                fontWeight: '600',
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
