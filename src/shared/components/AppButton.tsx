import { Button, Spinner, type ButtonVariant as HeroUIButtonVariant } from 'heroui-native';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme, type FinzeraDesignTokens, type HeroUIThemeAdapter } from '@theme/theme';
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

function mapHeroUIVariant(variant: AppButtonVariant): HeroUIButtonVariant {
  switch (variant) {
    case 'primary':
      return 'primary';
    case 'secondary':
      return 'secondary';
    case 'outline':
      return 'outline';
    case 'destructive':
      return 'danger';
    case 'tertiary':
      return 'tertiary';
    case 'ghost':
    default:
      return 'ghost';
  }
}

function resolveButtonPalette(
  tokens: FinzeraDesignTokens,
  herouiAdapter: HeroUIThemeAdapter,
  variant: AppButtonVariant
) {
  switch (variant) {
    case 'primary':
      return {
        bg: herouiAdapter.accent,
        border: herouiAdapter.accent,
        text: herouiAdapter.accentForeground,
        borderWidth: 1,
      };
    case 'secondary':
      return {
        bg: tokens.colors.secondary,
        border: tokens.colors.border,
        text: tokens.colors.secondaryText,
        borderWidth: 1,
      };
    case 'outline':
      return {
        bg: tokens.colors.surface,
        border: herouiAdapter.accentText,
        text: herouiAdapter.accentText,
        borderWidth: 1,
      };
    case 'destructive':
      return {
        bg: tokens.colors.error,
        border: tokens.colors.error,
        text: tokens.colors.primaryText,
        borderWidth: 1,
      };
    case 'tertiary':
    case 'ghost':
    default:
      return {
        bg: 'transparent',
        border: 'transparent',
        text: herouiAdapter.accentText,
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
  const { tokens, herouiAdapter } = useAppTheme();
  const palette = resolveButtonPalette(tokens, herouiAdapter, variant);
  const isDisabled = disabled || loading;
  const minHeight = size === 'lg' ? 54 : tokens.minTouchTargetDp;
  const fgColor = isDisabled ? tokens.colors.textDisabled : palette.text;

  return (
    <Button
      testID={testID}
      variant={mapHeroUIVariant(variant)}
      size={size}
      feedbackVariant="scale"
      isDisabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      onPress={onPress}
      style={[
        styles.button,
        {
          minHeight,
          width: fullWidth ? '100%' : undefined,
          backgroundColor: isDisabled ? tokens.colors.disabledBg : palette.bg,
          borderColor: isDisabled ? tokens.colors.border : palette.border,
          borderWidth: palette.borderWidth,
          borderRadius: tokens.radius.md,
          paddingHorizontal: tokens.spacing.mdPlus,
        },
      ]}
    >
      {loading ? (
        <Spinner size="sm" color={fgColor} isLoading />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <AppIcon name={leftIcon} size={18} color={fgColor} /> : null}
          {!leftIcon && leftGlyph ? <Text style={{ color: fgColor }}>{leftGlyph}</Text> : null}
          <Button.Label
            numberOfLines={1}
            style={{
              color: fgColor,
              fontSize: tokens.typography.button.fontSize,
              fontWeight: tokens.typography.button.fontWeight,
              letterSpacing: tokens.typography.button.letterSpacing,
            }}
          >
            {title}
          </Button.Label>
          {rightIcon ? <AppIcon name={rightIcon} size={18} color={fgColor} /> : null}
        </View>
      )}
    </Button>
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
