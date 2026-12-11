import { StyleSheet, Text, View } from 'react-native';
import { ListCard, StatusPill } from '@shared/components';
import type { UiStatusTone } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type { DeterministicInsightCard, InsightSeverity } from '../domain/DeterministicInsightsEngine';

function severityToTone(severity: InsightSeverity): UiStatusTone {
  switch (severity) {
    case 'positive':
      return 'success';
    case 'warning':
      return 'warning';
    case 'danger':
      return 'danger';
    default:
      return 'info';
  }
}

export function DeterministicInsightsSection({
  insights,
  testID = 'deterministic-insights-section',
}: {
  readonly insights: readonly DeterministicInsightCard[];
  readonly testID?: string;
}) {
  const { tokens } = useAppTheme();

  if (insights.length === 0) {
    return null;
  }

  return (
    <View testID={testID} style={styles.container}>
      {insights.map((card) => (
        <ListCard key={card.id}>
          <View style={styles.headerRow}>
            <Text style={[tokens.typography.labelMd, { color: tokens.colors.textPrimary, flex: 1 }]}>
              {card.title}
            </Text>
            {card.metricBadge ? (
              <StatusPill label={card.metricBadge} tone={severityToTone(card.severity)} />
            ) : null}
          </View>
          <Text style={[tokens.typography.bodyMd, { color: tokens.colors.textSecondary }]}>
            {card.description}
          </Text>
        </ListCard>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
});
