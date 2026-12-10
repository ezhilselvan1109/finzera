import { useContext } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useAppTheme } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export interface FloatingActionButtonProps {
  onPress: () => void;
  icon?: AppIconName;
  accessibilityLabel?: string;
  disabled?: boolean;
  bottomOffsetDp?: number;
  testID?: string;
}

export function FloatingActionButton({
  onPress,
  icon = 'plus',
  accessibilityLabel = 'Add transaction',
  disabled = false,
  bottomOffsetDp = 20,
  testID,
}: FloatingActionButtonProps) {
  const { tokens } = useAppTheme();
  const safeInsets = useContext(SafeAreaInsetsContext);
  const bottomInset = safeInsets?.bottom ?? 0;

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
          position: 'absolute',
          right: tokens.spacing.lg,
          bottom: bottomOffsetDp + bottomInset,
          zIndex: 20,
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
