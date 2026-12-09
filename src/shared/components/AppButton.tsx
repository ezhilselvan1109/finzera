import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme, type FinzeraDesignTokens } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export type AppButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'outline'
  | 'destructive'
  | 'ghost';
export type AppButtonSize = 'md' | 'lg';

export interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  size?: AppButtonSize;
  loading?: boolean;
  disabled?: boolean;
  leftGlyph?: string;
  leftIcon?: AppIconName;
  rightIcon?: AppIconName;
  fullWidth?: boolean;
  testID?: string;
  accessibilityHint?: string;
}

function resolveButtonPalette(tokens: FinzeraDesignTokens, variant: AppButtonVariant) {
  switch (variant) {
    case 'primary':
      return {
        bg: tokens.colors.primary,
        bgPressed: tokens.colors.primaryPressed,
        border: tokens.colors.primary,
        text: tokens.colors.primaryText,
        borderWidth: 1,
      };
    case 'secondary':
      return {
        bg: tokens.colors.secondary,
        bgPressed: tokens.colors.surfacePressed,
        border: tokens.colors.border,
        text: tokens.colors.secondaryText,
        borderWidth: 1,
      };
    case 'outline':
      return {
        bg: tokens.colors.surface,
        bgPressed: tokens.colors.surfaceTint,
        border: tokens.colors.primary,
        text: tokens.colors.primary,
        borderWidth: 1,
      };
    case 'destructive':
      return {
        bg: tokens.colors.error,
        bgPressed: tokens.colors.error,
        border: tokens.colors.error,
        text: tokens.colors.primaryText,
        borderWidth: 1,
      };
    case 'tertiary':
    case 'ghost':
    default:
      return {
        bg: 'transparent',
        bgPressed: tokens.colors.surfaceTint,
        border: 'transparent',
        text: tokens.colors.primary,
        borderWidth: 0,
      };
  }
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftGlyph,
  leftIcon,
  rightIcon,
  fullWidth = true,
  testID,
  accessibilityHint,
}: AppButtonProps) {
  const { tokens } = useAppTheme();
  const palette = resolveButtonPalette(tokens, variant);
  const isDisabled = disabled || loading;
  const minHeight = size === 'lg' ? 54 : tokens.minTouchTargetDp;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight,
          width: fullWidth ? '100%' : undefined,
          backgroundColor: isDisabled
            ? tokens.colors.disabledBg
            : pressed
              ? palette.bgPressed
              : palette.bg,
          borderColor: isDisabled ? tokens.colors.border : palette.border,
          borderWidth: palette.borderWidth,
          borderRadius: tokens.radius.md,
          paddingHorizontal: tokens.spacing.mdPlus,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={isDisabled ? tokens.colors.textDisabled : palette.text} />
      ) : (
        <View style={styles.content}>
          {leftIcon ? (
            <AppIcon
              name={leftIcon}
              size={18}
              color={isDisabled ? tokens.colors.textDisabled : palette.text}
            />
          ) : leftGlyph ? (
            <Text style={{ color: isDisabled ? tokens.colors.textDisabled : palette.text }}>
              {leftGlyph}
            </Text>
          ) : null}
          <Text
            numberOfLines={1}
            style={{
              color: isDisabled ? tokens.colors.textDisabled : palette.text,
              fontSize: tokens.typography.button.fontSize,
              fontWeight: tokens.typography.button.fontWeight,
              letterSpacing: tokens.typography.button.letterSpacing,
            }}
          >
            {title}
          </Text>
          {rightIcon ? (
            <AppIcon
              name={rightIcon}
              size={18}
              color={isDisabled ? tokens.colors.textDisabled : palette.text}
            />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
