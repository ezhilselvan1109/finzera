import { ListGroup } from 'heroui-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppIcon } from './AppIcon';
import { BottomSheetModal } from './BottomSheetModal';

export interface DropdownOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly description?: string;
}

export interface SelectDropdownProps<T extends string> {
  label: string;
  value: T;
  options: readonly DropdownOption<T>[];
  onSelect: (value: T) => void;
  disabled?: boolean;
  testID?: string;
}

export function SelectDropdown<T extends string>({
  label,
  value,
  options,
  onSelect,
  disabled = false,
  testID,
}: SelectDropdownProps<T>) {
  const { tokens, herouiAdapter } = useAppTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <View style={styles.wrapper}>
      <Text
        style={{
          color: tokens.colors.textSecondary,
          fontSize: tokens.typography.labelMd.fontSize,
          fontWeight: tokens.typography.labelMd.fontWeight,
          marginBottom: tokens.spacing.xs,
        }}
      >
        {label}
      </Text>

      <Pressable
        testID={testID}
        accessibilityRole="combobox"
        accessibilityLabel={`${label}: ${selected?.label ?? value}`}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          {
            minHeight: 48,
            borderRadius: tokens.radius.md,
            borderColor: tokens.colors.border,
            backgroundColor: pressed ? tokens.colors.surfacePressed : tokens.colors.inputBackground,
            opacity: disabled ? 0.5 : 1,
            paddingHorizontal: tokens.spacing.mdCompact,
          },
        ]}
      >
        <Text style={{ color: tokens.colors.textPrimary, fontSize: tokens.typography.bodyLg.fontSize, flex: 1 }}>
          {selected?.label ?? value}
        </Text>
        <AppIcon name="chevronDown" size={18} color={tokens.colors.textMuted} />
      </Pressable>

      <BottomSheetModal visible={open} title={label} onClose={() => setOpen(false)}>
        <ListGroup variant="transparent" style={{ gap: tokens.spacing.xs }}>
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <ListGroup.Item
                key={opt.value}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  onSelect(opt.value);
                  setOpen(false);
                }}
                style={[
                  styles.optionRow,
                  {
                    minHeight: 52,
                    borderRadius: tokens.radius.md,
                    borderColor: active ? herouiAdapter.accentText : tokens.colors.border,
                    backgroundColor: active ? tokens.colors.primarySoft : tokens.colors.surface,
                    paddingHorizontal: tokens.spacing.md,
                  },
                ]}
              >
                <ListGroup.ItemContent style={styles.optCol}>
                  <ListGroup.ItemTitle
                    style={{
                      color: active ? herouiAdapter.accentText : tokens.colors.textPrimary,
                      fontWeight: active ? '700' : '600',
                      fontSize: tokens.typography.bodyLg.fontSize,
                    }}
                  >
                    {opt.label}
                  </ListGroup.ItemTitle>
                  {opt.description ? (
                    <ListGroup.ItemDescription
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.typography.captionSm.fontSize,
                      }}
                    >
                      {opt.description}
                    </ListGroup.ItemDescription>
                  ) : null}
                </ListGroup.ItemContent>
                {active ? (
                  <ListGroup.ItemSuffix>
                    <AppIcon name="check" size={18} color={herouiAdapter.accentText} />
                  </ListGroup.ItemSuffix>
                ) : null}
              </ListGroup.Item>
            );
          })}
        </ListGroup>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  trigger: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, gap: 8 },
  optionRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingVertical: 8 },
  optCol: { flex: 1, gap: 2 },
});
