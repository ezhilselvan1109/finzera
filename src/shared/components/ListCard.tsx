import { Card } from 'heroui-native';
import type { ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface ListCardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  testID?: string;
}

export function ListCard({ children, style, padded = true, testID }: ListCardProps) {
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
          padding: padded ? tokens.spacing.md : 0,
        },
        style,
      ]}
    >
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
});
