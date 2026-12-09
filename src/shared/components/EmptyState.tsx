import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppButton } from './AppButton';
import { AppIcon, type AppIconName } from './AppIcon';

export interface EmptyStateProps {
  icon?: AppIconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}

export function EmptyState({
  icon = 'info',
  title,
  description,
  actionLabel,
  onAction,
  testID,
}: EmptyStateProps) {
  const { tokens } = useAppTheme();

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          backgroundColor: tokens.colors.surface,
          borderColor: tokens.colors.border,
          borderRadius: tokens.radius.lg,
          padding: tokens.spacing.xl,
          gap: tokens.spacing.sm,
        },
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: tokens.colors.primarySoft,
            borderRadius: tokens.radius.pill,
          },
        ]}
      >
        <AppIcon name={icon} size={28} color={tokens.colors.primary} />
      </View>

      <Text
        style={{
          color: tokens.colors.textPrimary,
          fontSize: tokens.typography.headingMd.fontSize,
          fontWeight: '700',
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          color: tokens.colors.textMuted,
          fontSize: tokens.typography.bodyMd.fontSize,
          textAlign: 'center',
          lineHeight: 20,
        }}
      >
        {description}
      </Text>

      {actionLabel && onAction ? (
        <View style={{ width: '100%', marginTop: tokens.spacing.sm }}>
          <AppButton title={actionLabel} onPress={onAction} variant="primary" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
