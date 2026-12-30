import { Tabs } from 'heroui-native';
import { StyleSheet } from 'react-native';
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
  const { tokens, herouiAdapter } = useAppTheme();

  return (
    <Tabs
      testID={testID}
      variant="primary"
      value={value}
      onValueChange={(nextValue) => {
        if (!disabled) {
          onChange(nextValue as T);
        }
      }}
    >
      <Tabs.List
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
            <Tabs.Trigger
              key={opt.value}
              value={opt.value}
              isDisabled={disabled}
              accessibilityRole="tab"
              accessibilityLabel={opt.label}
              accessibilityState={{ selected, disabled }}
              style={[
                styles.segment,
                {
                  minHeight: 40,
                  borderRadius: tokens.radius.sm,
                  opacity: disabled ? 0.6 : 1,
                  backgroundColor: selected ? herouiAdapter.accent : 'transparent',
                },
              ]}
            >
              <Tabs.Label
                numberOfLines={1}
                style={{
                  color: selected ? herouiAdapter.accentForeground : tokens.colors.textSecondary,
                  fontSize: tokens.typography.labelMd.fontSize,
                  fontWeight: selected ? '700' : '600',
                }}
              >
                {opt.label}
              </Tabs.Label>
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderWidth: 1, gap: 4 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
