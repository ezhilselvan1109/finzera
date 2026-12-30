import { Chip, type ChipColor } from 'heroui-native';
import { StyleSheet } from 'react-native';
import type { UiStatusTone } from '@shared/utils/uiFormatters';
import { useAppTheme, type FinzeraDesignTokens } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export function resolveToneColors(
  tokens: FinzeraDesignTokens,
  tone: UiStatusTone
): { text: string; bg: string; border: string } {
  switch (tone) {
    case 'success':
      return { text: tokens.colors.success, bg: tokens.colors.successBg, border: tokens.colors.success };
    case 'warning':
      return { text: tokens.colors.warning, bg: tokens.colors.warningBg, border: tokens.colors.warning };
    case 'danger':
      return { text: tokens.colors.error, bg: tokens.colors.errorBg, border: tokens.colors.error };
    case 'info':
      return { text: tokens.colors.info, bg: tokens.colors.infoBg, border: tokens.colors.info };
    case 'neutral':
    default:
      return {
        text: tokens.colors.textSecondary,
        bg: tokens.colors.surfaceElevated,
        border: tokens.colors.border,
      };
  }
}

function mapHeroUIChipColor(tone: UiStatusTone): ChipColor {
  switch (tone) {
    case 'success':
      return 'success';
    case 'warning':
      return 'warning';
    case 'danger':
      return 'danger';
    case 'info':
      return 'accent';
    case 'neutral':
    default:
      return 'default';
  }
}

export interface StatusPillProps {
  label: string;
  tone?: UiStatusTone;
  prefixSymbol?: string;
  iconName?: AppIconName;
  testID?: string;
}

export function StatusPill({
  label,
  tone = 'neutral',
  prefixSymbol,
  iconName,
  testID,
}: StatusPillProps) {
  const { tokens } = useAppTheme();
  const palette = resolveToneColors(tokens, tone);

  return (
    <Chip
      testID={testID}
      variant="soft"
      size="sm"
      color={mapHeroUIChipColor(tone)}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.pill,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderRadius: tokens.radius.pill,
          paddingHorizontal: tokens.spacing.sm,
          paddingVertical: 4,
        },
      ]}
    >
      {iconName ? <AppIcon name={iconName} size={12} color={palette.text} /> : null}
      <Chip.Label
        style={[
          styles.label,
          {
            color: palette.text,
            fontSize: tokens.typography.captionSm.fontSize,
            fontWeight: tokens.typography.labelMd.fontWeight,
          },
        ]}
      >
        {prefixSymbol ? `${prefixSymbol} ${label}` : label}
      </Chip.Label>
    </Chip>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    gap: 4,
  },
  label: {
    letterSpacing: 0.1,
  },
});
