import { Switch } from 'heroui-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface AppSwitchProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

export function AppSwitch({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
  testID,
}: AppSwitchProps) {
  const { tokens, herouiAdapter } = useAppTheme();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: 56,
          paddingVertical: tokens.spacing.sm,
          paddingHorizontal: tokens.spacing.sm,
          borderRadius: tokens.radius.md,
          backgroundColor: pressed && !disabled ? tokens.colors.surfacePressed : 'transparent',
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <View style={styles.textCol}>
        <Text
          style={{
            color: tokens.colors.textPrimary,
            fontSize: tokens.typography.bodyMd.fontSize,
            fontWeight: '600',
          }}
        >
          {label}
        </Text>
        {description ? (
          <Text
            style={{
              color: tokens.colors.textMuted,
              fontSize: tokens.typography.captionSm.fontSize,
              marginTop: 2,
            }}
          >
            {description}
          </Text>
        ) : null}
      </View>

      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Switch
          isSelected={value}
          onSelectedChange={onValueChange}
          isDisabled={disabled}
          style={{
            backgroundColor: value ? herouiAdapter.accent : tokens.colors.surfaceAlt,
            borderColor: value ? herouiAdapter.accent : tokens.colors.border,
            borderWidth: 1,
          }}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  textCol: {
    flex: 1,
  },
});
