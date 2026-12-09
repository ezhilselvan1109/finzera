import { Pressable, StyleSheet, View } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export type IconButtonVariant = 'surface' | 'tinted' | 'transparent' | 'destructive';

export interface IconButtonProps {
  icon: AppIconName;
  accessibilityLabel: string;
  onPress: () => void;
  variant?: IconButtonVariant;
  size?: number;
  badgeDot?: boolean;
  disabled?: boolean;
  testID?: string;
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'surface',
  size = 22,
  badgeDot = false,
  disabled = false,
  testID,
}: IconButtonProps) {
  const { tokens } = useAppTheme();

  const palette =
    variant === 'destructive'
      ? { bg: tokens.colors.errorBg, fg: tokens.colors.error, border: tokens.colors.error }
      : variant === 'tinted'
        ? { bg: tokens.colors.primarySoft, fg: tokens.colors.primary, border: 'transparent' }
        : variant === 'transparent'
          ? { bg: 'transparent', fg: tokens.colors.textPrimary, border: 'transparent' }
          : { bg: tokens.colors.surface, fg: tokens.colors.textPrimary, border: tokens.colors.border };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.target,
        {
          minWidth: tokens.minTouchTargetDp,
          minHeight: tokens.minTouchTargetDp,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.circle,
            {
              backgroundColor: pressed ? tokens.colors.surfacePressed : palette.bg,
              borderColor: palette.border,
              borderWidth: palette.border === 'transparent' ? 0 : 1,
              borderRadius: tokens.radius.pill,
            },
          ]}
        >
          <AppIcon name={icon} size={size} color={palette.fg} />
          {badgeDot ? (
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: tokens.colors.error,
                  borderColor: tokens.colors.surface,
                },
              ]}
            />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
});
