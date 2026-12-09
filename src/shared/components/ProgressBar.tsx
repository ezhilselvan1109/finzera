import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface ProgressBarProps {
  progressPercent: number;
  label?: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  testID?: string;
}

export function ProgressBar({
  progressPercent,
  label,
  tone = 'primary',
  testID,
}: ProgressBarProps) {
  const { tokens } = useAppTheme();
  const clamped = Math.max(0, Math.min(100, Math.round(progressPercent)));

  const fillColor =
    tone === 'success'
      ? tokens.colors.success
      : tone === 'warning'
        ? tokens.colors.warning
        : tone === 'danger'
          ? tokens.colors.error
          : tokens.colors.primary;

  return (
    <View testID={testID} style={styles.wrapper}>
      {label ? (
        <View style={styles.headerRow}>
          <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.captionSm.fontSize, flex: 1 }}>
            {label}
          </Text>
          <Text
            style={{
              color: tokens.colors.textPrimary,
              fontSize: tokens.typography.captionSm.fontSize,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {clamped}%
          </Text>
        </View>
      ) : null}

      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label ?? 'Progress'}
        accessibilityValue={{ min: 0, max: 100, now: clamped }}
        style={[
          styles.track,
          {
            backgroundColor: tokens.colors.surfaceAlt,
            borderRadius: tokens.radius.pill,
          },
        ]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${clamped}%`,
              backgroundColor: fillColor,
              borderRadius: tokens.radius.pill,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%', gap: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  track: { height: 8, width: '100%', overflow: 'hidden' },
  fill: { height: '100%' },
});
