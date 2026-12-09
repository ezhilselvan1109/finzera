import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
    <View
      testID={testID}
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
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
});
