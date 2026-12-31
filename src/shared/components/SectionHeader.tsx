import { LinkButton } from 'heroui-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  rightSlot?: ReactNode;
  testID?: string;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  rightSlot,
  testID,
}: SectionHeaderProps) {
  const { tokens, herouiAdapter } = useAppTheme();

  return (
    <View testID={testID} style={styles.row}>
      <View style={styles.titleCol}>
        <Text
          accessibilityRole="header"
          style={{
            color: tokens.colors.textPrimary,
            fontSize: tokens.typography.headingMd.fontSize,
            fontWeight: tokens.typography.headingMd.fontWeight,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: tokens.colors.textMuted,
              fontSize: tokens.typography.captionSm.fontSize,
              marginTop: 2,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {rightSlot}
      {actionLabel && onAction ? (
        <LinkButton
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          style={[
            styles.actionBtn,
            {
              minHeight: tokens.minTouchTargetDp,
              paddingHorizontal: tokens.spacing.sm,
              borderRadius: tokens.radius.sm,
            },
          ]}
        >
          <LinkButton.Label
            style={{
              color: herouiAdapter.accentText,
              fontSize: tokens.typography.labelMd.fontSize,
              fontWeight: '700',
            }}
          >
            {actionLabel}
          </LinkButton.Label>
        </LinkButton>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleCol: {
    flex: 1,
  },
  actionBtn: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
