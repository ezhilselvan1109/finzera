import { Card } from 'heroui-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface ReportChartCardProps {
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  testID?: string;
}

export function ReportChartCard({
  title,
  subtitle,
  rightSlot,
  children,
  testID,
}: ReportChartCardProps) {
  const { tokens } = useAppTheme();

  return (
    <Card
      testID={testID}
      variant="default"
      style={[
        styles.card,
        tokens.elevation.card,
        {
          backgroundColor: tokens.colors.card,
          borderColor: tokens.colors.border,
          borderRadius: tokens.radius.lg,
          padding: tokens.spacing.md,
          gap: tokens.spacing.sm,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.titleCol}>
          <Text
            style={{
              color: tokens.colors.textPrimary,
              fontSize: tokens.typography.headingMd.fontSize,
              fontWeight: '700',
            }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.captionSm.fontSize }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {rightSlot}
      </View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleCol: { flex: 1 },
});
