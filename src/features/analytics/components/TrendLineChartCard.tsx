import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { EmptyState, ReportChartCard } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { AnalyticsSeriesPoint } from '../domain/AnalyticsPolicy';

export interface TrendLineChartCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly series: readonly AnalyticsSeriesPoint[];
  readonly fxUnavailable?: boolean;
  readonly formatAmount: (minor: number) => string;
  readonly testID?: string;
}

export function TrendLineChartCard({
  title,
  subtitle,
  series,
  fxUnavailable = false,
  formatAmount,
  testID = 'trend-line-chart-card',
}: TrendLineChartCardProps) {
  const { tokens } = useAppTheme();

  if (fxUnavailable) {
    return (
      <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
        <EmptyState
          icon="chart"
          title="Trend line paused"
          description="Missing FX conversion prevents consolidated Net trend plotting."
        />
      </ReportChartCard>
    );
  }

  const hasNonZero = series.some((pt) => pt.netSavingsMinor !== 0 || pt.expenseMinor !== 0);
  if (series.length === 0 || !hasNonZero) {
    return (
      <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
        <EmptyState
          icon="chart"
          title="No Data Found"
          description="Net savings trend renders once transactions span this period."
        />
      </ReportChartCard>
    );
  }

  const width = 300;
  const height = 128;
  const padX = 14;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const vals = series.map((s) => s.netSavingsMinor);
  const minVal = Math.min(0, ...vals);
  const maxVal = Math.max(0, ...vals);
  const span = Math.max(1, maxVal - minVal);

  const mapY = (v: number) => padY + plotH - ((v - minVal) / span) * plotH;
  const zeroY = mapY(0);
  const points = series.map((pt, idx) => {
    const x = series.length === 1 ? width / 2 : padX + (idx * plotW) / (series.length - 1);
    const y = mapY(pt.netSavingsMinor);
    return { x, y, pt };
  });

  const dPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
      <View style={styles.svgCenter}>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Line
            x1={padX}
            y1={zeroY}
            x2={width - padX}
            y2={zeroY}
            stroke={tokens.colors.border}
            strokeDasharray="4,4"
            strokeWidth={1}
          />
          <Path d={dPath} stroke={tokens.colors.primary} strokeWidth={2.5} fill="none" />
          {points.map(({ x, y, pt }) => (
            <Circle
              key={pt.key}
              cx={x}
              cy={y}
              r={3.5}
              fill={pt.netSavingsMinor >= 0 ? tokens.colors.income : tokens.colors.expense}
            />
          ))}
        </Svg>
      </View>

      <View style={styles.table}>
        {series.map((pt) => (
          <View
            key={pt.key}
            style={styles.row}
            accessibilityLabel={`${pt.label}: Net ${formatAmount(pt.netSavingsMinor)}`}
          >
            <Text style={{ color: tokens.colors.textSecondary, fontSize: 12, flex: 1 }}>
              {pt.label}
            </Text>
            <Text
              style={{
                color: pt.netSavingsMinor >= 0 ? tokens.colors.income : tokens.colors.expense,
                fontSize: 12,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
              }}
            >
              {pt.netSavingsMinor > 0 ? `+${formatAmount(pt.netSavingsMinor)}` : formatAmount(pt.netSavingsMinor)}
            </Text>
          </View>
        ))}
      </View>
    </ReportChartCard>
  );
}

const styles = StyleSheet.create({
  svgCenter: { alignItems: 'center', paddingVertical: 4 },
  table: { gap: 4, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 22 },
});
