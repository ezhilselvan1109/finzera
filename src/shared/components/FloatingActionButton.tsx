import { Pressable, StyleSheet } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export interface FloatingActionButtonProps {
  onPress: () => void;
  icon?: AppIconName;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}

export function FloatingActionButton({
  onPress,
  icon = 'plus',
  accessibilityLabel = 'Add transaction',
  disabled = false,
  testID,
}: FloatingActionButtonProps) {
  const { tokens } = useAppTheme();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.fab,
        tokens.elevation.floating,
        {
          width: tokens.sizing.fabSizeDp,
          height: tokens.sizing.fabSizeDp,
          borderRadius: tokens.radius.pill,
          backgroundColor: disabled
            ? tokens.colors.disabledBg
            : pressed
              ? tokens.colors.primaryPressed
              : tokens.colors.primary,
        },
      ]}
    >
      <AppIcon
        name={icon}
        size={24}
        color={disabled ? tokens.colors.textDisabled : tokens.colors.primaryText}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
