import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getGradientConfig, useAppTheme, type FinzeraGradientPreset } from '@theme/theme';

export interface GradientSurfaceProps {
  preset?: FinzeraGradientPreset;
  colors?: readonly [string, string, ...string[]];
  start?: { readonly x: number; readonly y: number };
  end?: { readonly x: number; readonly y: number };
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  testID?: string;
}

export function GradientSurface({
  preset = 'header',
  colors,
  start,
  end,
  style,
  children,
  testID,
}: GradientSurfaceProps) {
  const { tokens } = useAppTheme();
  const config = getGradientConfig(tokens, preset);

  return (
    <LinearGradient
      testID={testID}
      colors={(colors ?? config.colors) as [string, string, ...string[]]}
      start={start ?? config.start}
      end={end ?? config.end}
      style={style}
    >
      {children}
    </LinearGradient>
  );
}
