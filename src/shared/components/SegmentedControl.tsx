import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  testID?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
  testID,
}: SegmentedControlProps<T>) {
  const { tokens } = useAppTheme();

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[
        styles.track,
        {
          backgroundColor: tokens.colors.surfaceAlt,
          borderRadius: tokens.radius.md,
          borderColor: tokens.colors.border,
          padding: 4,
        },
      ]}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected, disabled }}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              styles.segment,
              {
                minHeight: 40,
                borderRadius: tokens.radius.sm,
                opacity: disabled ? 0.6 : 1,
                backgroundColor: selected
                  ? tokens.colors.primary
                  : pressed && !disabled
                    ? tokens.colors.surfacePressed
                    : 'transparent',
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                color: selected ? tokens.colors.primaryText : tokens.colors.textSecondary,
                fontSize: tokens.typography.labelMd.fontSize,
                fontWeight: selected ? '700' : '600',
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderWidth: 1, gap: 4 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
