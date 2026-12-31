import { Alert } from 'heroui-native';
import { StyleSheet, View } from 'react-native';
import type { UiStatusTone } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AppButton } from './AppButton';
import { AppIcon, type AppIconName } from './AppIcon';
import { resolveToneColors } from './StatusPill';

export type StateBannerKind =
  | 'offline'
  | 'readonly'
  | 'archived'
  | 'error'
  | 'success'
  | 'info'
  | 'warning'
  | 'disabled';

export interface StateBannerProps {
  kind: StateBannerKind;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}

const STATE_META: Record<StateBannerKind, { tone: UiStatusTone; icon: AppIconName }> = {
  offline: { tone: 'success', icon: 'shield' },
  readonly: { tone: 'warning', icon: 'lock' },
  archived: { tone: 'warning', icon: 'building' },
  error: { tone: 'danger', icon: 'warning' },
  success: { tone: 'success', icon: 'check' },
  info: { tone: 'info', icon: 'info' },
  warning: { tone: 'warning', icon: 'warning' },
  disabled: { tone: 'neutral', icon: 'lock' },
};

function mapHeroUIAlertStatus(
  tone: UiStatusTone
): 'default' | 'accent' | 'success' | 'warning' | 'danger' {
  switch (tone) {
    case 'success':
      return 'success';
    case 'warning':
      return 'warning';
    case 'danger':
      return 'danger';
    case 'info':
      return 'accent';
    default:
      return 'default';
  }
}

export function StateBanner({
  kind,
  title,
  description,
  actionLabel,
  onAction,
  testID,
}: StateBannerProps) {
  const { tokens } = useAppTheme();
  const meta = STATE_META[kind];
  const palette = resolveToneColors(tokens, meta.tone);

  return (
    <Alert
      testID={testID}
      status={mapHeroUIAlertStatus(meta.tone)}
      accessible
      accessibilityRole={kind === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={[
        styles.container,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderRadius: tokens.radius.lg,
          padding: tokens.spacing.mdCompact,
          gap: tokens.spacing.sm,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Alert.Indicator>
          <View
            style={[
              styles.iconWrap,
              {
                backgroundColor: tokens.colors.surface,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <AppIcon name={meta.icon} size={18} color={palette.text} />
          </View>
        </Alert.Indicator>

        <Alert.Content style={styles.textCol}>
          <Alert.Title
            style={{
              color: palette.text,
              fontSize: tokens.typography.labelMd.fontSize,
              fontWeight: '700',
            }}
          >
            {title}
          </Alert.Title>
          {description ? (
            <Alert.Description
              style={{
                color: tokens.colors.textSecondary,
                fontSize: tokens.typography.captionSm.fontSize,
                lineHeight: 17,
                marginTop: 2,
              }}
            >
              {description}
            </Alert.Description>
          ) : null}
        </Alert.Content>
      </View>

      {actionLabel && onAction ? (
        <AppButton
          title={actionLabel}
          onPress={onAction}
          variant="outline"
          size="md"
        />
      ) : null}
    </Alert>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconWrap: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
});
