import { Button } from 'heroui-native';
import { useContext } from 'react';
import { StyleSheet } from 'react-native';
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
  const { tokens, herouiAdapter } = useAppTheme();
  const safeInsets = useContext(SafeAreaInsetsContext);
  const bottomInset = safeInsets?.bottom ?? 0;

  return (
    <Button
      testID={testID}
      isIconOnly
      variant="primary"
      feedbackVariant="scale"
      isDisabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={[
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
          backgroundColor: disabled ? tokens.colors.disabledBg : herouiAdapter.accent,
          borderWidth: 0,
          paddingHorizontal: 0,
        },
      ]}
    >
      <AppIcon
        name={icon}
        size={24}
        color={disabled ? tokens.colors.textDisabled : herouiAdapter.accentForeground}
      />
    </Button>
  );
}

const styles = StyleSheet.create({
  fab: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
