import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { EmptyState, ReportChartCard } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { AnalyticsSeriesPoint } from '../domain/AnalyticsPolicy';

export interface GroupedBarChartCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly series: readonly AnalyticsSeriesPoint[];
  readonly fxUnavailable?: boolean;
  readonly formatAmount: (minor: number) => string;
  readonly testID?: string;
}

export function GroupedBarChartCard({
  title,
  subtitle,
  series,
  fxUnavailable = false,
  formatAmount,
  testID = 'grouped-bar-chart-card',
}: GroupedBarChartCardProps) {
  const { tokens } = useAppTheme();

  if (fxUnavailable) {
    return (
      <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
        <EmptyState
          icon="chart"
          title="Multi-currency series paused"
          description="Add missing FX rates to render consolidated Income vs Expense bars."
        />
      </ReportChartCard>
    );
  }

  const maxAbs = series.reduce(
    (m, pt) => Math.max(m, pt.incomeMinor, Math.max(0, pt.expenseMinor)),
    0
  );

  if (series.length === 0 || maxAbs === 0) {
    return (
      <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
        <EmptyState
          icon="chart"
          title="No Data Found"
          description="Income and expense bars appear once transactions exist across this series."
        />
      </ReportChartCard>
    );
  }

  const width = 300;
  const height = 140;
  const padBottom = 10;
  const chartHeight = height - padBottom - 10;
  const groupWidth = width / Math.max(1, series.length);
  const barWidth = Math.max(4, Math.min(12, Math.floor((groupWidth - 8) / 2)));

  return (
    <ReportChartCard title={title} subtitle={subtitle} testID={testID}>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: tokens.colors.income }]} />
          <Text style={{ color: tokens.colors.textSecondary, fontSize: 12 }}>Income</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: tokens.colors.expense }]} />
          <Text style={{ color: tokens.colors.textSecondary, fontSize: 12 }}>Expense</Text>
        </View>
      </View>

      <View style={styles.svgCenter}>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Line
            x1={0}
            y1={height - padBottom}
            x2={width}
            y2={height - padBottom}
            stroke={tokens.colors.border}
            strokeWidth={1}
          />
          {series.map((pt, idx) => {
            const xCenter = idx * groupWidth + groupWidth / 2;
            const incH = Math.max(2, Math.round((Math.max(0, pt.incomeMinor) / maxAbs) * chartHeight));
            const expH = Math.max(2, Math.round((Math.max(0, pt.expenseMinor) / maxAbs) * chartHeight));
            return (
              <View key={pt.key}>
                <Rect
                  x={xCenter - barWidth - 1}
                  y={height - padBottom - incH}
                  width={barWidth}
                  height={incH}
                  rx={2}
                  fill={tokens.colors.income}
                />
                <Rect
                  x={xCenter + 1}
                  y={height - padBottom - expH}
                  width={barWidth}
                  height={expH}
                  rx={2}
                  fill={tokens.colors.expense}
                />
              </View>
            );
          })}
        </Svg>
      </View>

      {/* Accessible tabular breakdown */}
      <View style={styles.table}>
        {series.map((pt) => (
          <View
            key={pt.key}
            style={styles.tableRow}
            accessibilityLabel={`${pt.label}: Income ${formatAmount(pt.incomeMinor)}, Expense ${formatAmount(pt.expenseMinor)}`}
          >
            <Text style={{ color: tokens.colors.textPrimary, fontSize: 12, fontWeight: '600', flex: 1 }}>
              {pt.label}
            </Text>
            <Text
              style={{
                color: tokens.colors.income,
                fontSize: 12,
                fontVariant: ['tabular-nums'],
                minWidth: 82,
                textAlign: 'right',
              }}
            >
              +{formatAmount(pt.incomeMinor)}
            </Text>
            <Text
              style={{
                color: tokens.colors.expense,
                fontSize: 12,
                fontVariant: ['tabular-nums'],
                minWidth: 82,
                textAlign: 'right',
              }}
            >
              -{formatAmount(Math.max(0, pt.expenseMinor))}
            </Text>
          </View>
        ))}
      </View>
    </ReportChartCard>
  );
}

const styles = StyleSheet.create({
  legendRow: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  svgCenter: { alignItems: 'center', paddingVertical: 4 },
  table: { gap: 4, marginTop: 4 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
});
