import { ListGroup } from 'heroui-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { UiStatusTone } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';
import { StatusPill } from './StatusPill';

export interface SettingsRowProps {
  icon: AppIconName;
  title: string;
  subtitle?: string;
  badgeText?: string;
  badgeTone?: UiStatusTone;
  danger?: boolean;
  rightSlot?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}

export function SettingsRow({
  icon,
  title,
  subtitle,
  badgeText,
  badgeTone = 'neutral',
  danger = false,
  rightSlot,
  onPress,
  disabled = false,
  testID,
}: SettingsRowProps) {
  const { tokens, herouiAdapter } = useAppTheme();
  const iconBg = danger ? tokens.colors.errorBg : tokens.colors.surfaceTint;
  const iconColor = danger ? tokens.colors.error : herouiAdapter.accentText;
  const cardBg = danger ? tokens.colors.errorBg : tokens.colors.card;
  const cardBorder = danger ? tokens.colors.error : tokens.colors.border;

  return (
    <ListGroup
      variant="default"
      style={[
        styles.group,
        tokens.elevation.card,
        {
          backgroundColor: cardBg,
          borderColor: cardBorder,
          borderRadius: tokens.radius.lg,
          opacity: disabled ? 0.55 : 1,
        },
      ]}
    >
      <ListGroup.Item
        testID={testID}
        disabled={disabled || !onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
        accessibilityState={{ disabled }}
        onPress={onPress}
        style={[
          styles.item,
          {
            minHeight: 58,
            paddingHorizontal: tokens.spacing.mdCompact,
            paddingVertical: tokens.spacing.sm,
            backgroundColor: 'transparent',
          },
        ]}
      >
        <ListGroup.ItemPrefix>
          <View
            style={[
              styles.iconTile,
              {
                backgroundColor: iconBg,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <AppIcon name={icon} size={20} color={iconColor} />
          </View>
        </ListGroup.ItemPrefix>

        <ListGroup.ItemContent style={styles.textCol}>
          <ListGroup.ItemTitle
            numberOfLines={1}
            style={{
              color: danger ? tokens.colors.error : tokens.colors.textPrimary,
              fontSize: tokens.typography.bodyLg.fontSize,
              fontWeight: '700',
            }}
          >
            {title}
          </ListGroup.ItemTitle>
          {subtitle ? (
            <ListGroup.ItemDescription
              numberOfLines={2}
              style={{
                color: tokens.colors.textMuted,
                fontSize: tokens.typography.captionSm.fontSize,
                lineHeight: 17,
                marginTop: 2,
              }}
            >
              {subtitle}
            </ListGroup.ItemDescription>
          ) : null}
        </ListGroup.ItemContent>

        <ListGroup.ItemSuffix style={styles.rightCol}>
          {badgeText ? <StatusPill label={badgeText} tone={badgeTone} /> : null}
          {rightSlot}
          {onPress && !rightSlot ? (
            <AppIcon
              name="chevronRight"
              size={18}
              color={danger ? tokens.colors.error : tokens.colors.textMuted}
            />
          ) : null}
        </ListGroup.ItemSuffix>
      </ListGroup.Item>
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconTile: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  rightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
