import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { EmptyState, ReportChartCard, StatusPill } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { CategoryBreakdownSlice } from '../domain/AnalyticsPolicy';

export interface DonutChartCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly slices: readonly CategoryBreakdownSlice[];
  readonly totalMinor: number | null;
  readonly fxUnavailable?: boolean;
  readonly formatAmount: (minor: number) => string;
  readonly onPressSlice?: (slice: CategoryBreakdownSlice) => void;
  readonly testID?: string;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function buildArcPath(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToCartesian(cx, cy, radius, endDeg);
  const end = polarToCartesian(cx, cy, radius, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function DonutChartCard({
  title,
  subtitle,
  slices,
  totalMinor,
  fxUnavailable = false,
  formatAmount,
  onPressSlice,
  testID = 'donut-chart-card',
}: DonutChartCardProps) {
  const { tokens } = useAppTheme();

  if (fxUnavailable || totalMinor === null) {
    return (
      <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
        <EmptyState
          icon="chart"
          title="Consolidated chart paused"
          description="Missing FX rate for one or more foreign-currency entries. Review native currency subtotals above or add an FX rate."
        />
      </ReportChartCard>
    );
  }

  if (slices.length === 0 || totalMinor <= 0) {
    return (
      <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
        <EmptyState
          icon="chart"
          title="No Data Found"
          description="No category transactions recorded for this period."
        />
      </ReportChartCard>
    );
  }

  const size = 168;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 58;
  const strokeWidth = 22;

  let cumulativeMinor = 0;
  const arcs = slices.map((slice) => {
    const startDeg = (cumulativeMinor / totalMinor) * 360;
    cumulativeMinor += slice.amountMinor;
    const endDeg = (cumulativeMinor / totalMinor) * 360;
    return { slice, startDeg, endDeg };
  });

  return (
    <ReportChartCard
      title={title}
      subtitle={subtitle}
      rightSlot={<StatusPill label={`${slices.length} categories`} tone="info" />}
      testID={testID}
    >
      <View style={styles.contentRow}>
        <View style={styles.svgWrap}>
          <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            {arcs.length === 1 ? (
              <Circle
                cx={cx}
                cy={cy}
                r={radius}
                stroke={arcs[0]!.slice.colorHex}
                strokeWidth={strokeWidth}
                fill="none"
              />
            ) : (
              arcs.map(({ slice, startDeg, endDeg }) => {
                const sweep = endDeg - startDeg;
                if (sweep <= 0.5) return null;
                const cappedEnd = sweep >= 359.9 ? startDeg + 359.5 : endDeg;
                return (
                  <Path
                    key={slice.categoryId}
                    d={buildArcPath(cx, cy, radius, startDeg, cappedEnd)}
                    stroke={slice.colorHex}
                    strokeWidth={strokeWidth}
                    strokeLinecap="butt"
                    fill="none"
                  />
                );
              })
            )}
          </Svg>
          <View style={styles.centerOverlay} pointerEvents="none">
            <Text style={{ color: tokens.colors.textMuted, fontSize: 11, fontWeight: '600' }}>
              TOTAL
            </Text>
            <Text
              numberOfLines={1}
              style={{
                color: tokens.colors.textPrimary,
                fontSize: 13,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatAmount(totalMinor)}
            </Text>
          </View>
        </View>
      </View>

      {/* Accessible tabular breakdown legend (NFR-ACC) */}
      <View style={styles.legendCol} accessibilityLabel={`${title} category table`}>
        {slices.map((slice) => (
          <Pressable
            key={slice.categoryId}
            testID={`${testID}-slice-${slice.categoryId}`}
            accessibilityRole={onPressSlice ? 'button' : 'text'}
            accessibilityLabel={`${slice.categoryName}, ${slice.percentInt}%, ${formatAmount(slice.amountMinor)}`}
            onPress={() => onPressSlice?.(slice)}
            style={styles.legendRow}
          >
            <View style={[styles.swatch, { backgroundColor: slice.colorHex }]} />
            <Text
              numberOfLines={1}
              style={{ color: tokens.colors.textPrimary, fontSize: 13, fontWeight: '600', flex: 1 }}
            >
              {slice.categoryName}
            </Text>
            <Text
              style={{
                color: tokens.colors.textMuted,
                fontSize: 12,
                fontVariant: ['tabular-nums'],
                minWidth: 36,
                textAlign: 'right',
              }}
            >
              {slice.percentInt}%
            </Text>
            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: 13,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
                minWidth: 82,
                textAlign: 'right',
              }}
            >
              {formatAmount(slice.amountMinor)}
            </Text>
          </Pressable>
        ))}
      </View>
    </ReportChartCard>
  );
}

const styles = StyleSheet.create({
  contentRow: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  svgWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  centerOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 92,
  },
  legendCol: { gap: 8, marginTop: 4 },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 32,
  },
  swatch: { width: 10, height: 10, borderRadius: 5 },
});
