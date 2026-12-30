import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import { Uniwind } from 'uniwind';
import { getGradientConfig, type FinzeraGradientPreset, type GradientConfig } from './gradients';
import { buildHeroUIThemeAdapter, type HeroUIThemeAdapter } from './herouiAdapter';
import {
  FinzeraDarkTokens,
  FinzeraLightTokens,
  getThemeTokens,
  type AccentPresetKey,
  type ElevationToken,
  type FinzeraDesignTokens,
  type FontScalePreset,
  type LayoutDensity,
  type ResolvedThemeMode,
  type ThemeMode,
} from './tokens';

export const AppTheme = FinzeraLightTokens;

export function resolveThemeMode(
  mode: ThemeMode,
  systemScheme: ColorSchemeName
): ResolvedThemeMode {
  if (mode === 'system') {
    return systemScheme === 'dark' ? 'dark' : 'light';
  }
  return mode;
}

export interface ThemeContextValue {
  mode: ThemeMode;
  resolvedMode: ResolvedThemeMode;
  accentPreset: AccentPresetKey;
  density: LayoutDensity;
  fontScale: FontScalePreset;
  tokens: FinzeraDesignTokens;
  herouiAdapter: HeroUIThemeAdapter;
  setThemeMode: (nextMode: ThemeMode) => void;
  setAccentPreset: (nextAccent: AccentPresetKey) => void;
  setDensity: (nextDensity: LayoutDensity) => void;
  setFontScale: (nextScale: FontScalePreset) => void;
  applyAppearancePreferences: (prefs: {
    themeMode?: ThemeMode;
    accentPreset?: AccentPresetKey;
    density?: LayoutDensity;
    fontScale?: FontScalePreset;
  }) => void;
  toggleThemeMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  resolvedMode: 'light',
  accentPreset: 'violet',
  density: 'comfortable',
  fontScale: 'default',
  tokens: FinzeraLightTokens,
  herouiAdapter: buildHeroUIThemeAdapter(FinzeraLightTokens),
  setThemeMode: () => undefined,
  setAccentPreset: () => undefined,
  setDensity: () => undefined,
  setFontScale: () => undefined,
  applyAppearancePreferences: () => undefined,
  toggleThemeMode: () => undefined,
});

export function ThemeProvider({
  initialMode = 'system',
  initialAccent = 'violet',
  initialDensity = 'comfortable',
  initialFontScale = 'default',
  children,
}: {
  initialMode?: ThemeMode;
  initialAccent?: AccentPresetKey;
  initialDensity?: LayoutDensity;
  initialFontScale?: FontScalePreset;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<ThemeMode>(initialMode);
  const [accentPreset, setAccentPreset] = useState<AccentPresetKey>(initialAccent);
  const [density, setDensity] = useState<LayoutDensity>(initialDensity);
  const [fontScale, setFontScale] = useState<FontScalePreset>(initialFontScale);
  const [systemScheme, setSystemScheme] = useState<ColorSchemeName>(() =>
    typeof Appearance?.getColorScheme === 'function' ? Appearance.getColorScheme() ?? 'light' : 'light'
  );

  useEffect(() => {
    if (typeof Appearance?.addChangeListener !== 'function') {
      return;
    }
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme);
    });
    return () => {
      sub?.remove?.();
    };
  }, []);

  const resolvedMode = resolveThemeMode(mode, systemScheme);

  const applyAppearancePreferences = useCallback(
    (prefs: {
      themeMode?: ThemeMode;
      accentPreset?: AccentPresetKey;
      density?: LayoutDensity;
      fontScale?: FontScalePreset;
    }) => {
      if (prefs.themeMode !== undefined) setMode(prefs.themeMode);
      if (prefs.accentPreset !== undefined) setAccentPreset(prefs.accentPreset);
      if (prefs.density !== undefined) setDensity(prefs.density);
      if (prefs.fontScale !== undefined) setFontScale(prefs.fontScale);
    },
    []
  );

  const toggleThemeMode = useCallback(() => {
    setMode((prev) => (resolveThemeMode(prev, systemScheme) === 'dark' ? 'light' : 'dark'));
  }, [systemScheme]);

  const tokens = useMemo(
    () => getThemeTokens(resolvedMode, accentPreset, density, fontScale),
    [resolvedMode, accentPreset, density, fontScale]
  );

  const herouiAdapter = useMemo(
    () => buildHeroUIThemeAdapter(tokens),
    [tokens]
  );

  useEffect(() => {
    if (typeof Uniwind?.setTheme === 'function') {
      Uniwind.setTheme(resolvedMode);
    }
  }, [resolvedMode]);

  const value: ThemeContextValue = useMemo(
    () => ({
      mode,
      resolvedMode,
      accentPreset,
      density,
      fontScale,
      tokens,
      herouiAdapter,
      setThemeMode: setMode,
      setAccentPreset,
      setDensity,
      setFontScale,
      applyAppearancePreferences,
      toggleThemeMode,
    }),
    [
      mode,
      resolvedMode,
      accentPreset,
      density,
      fontScale,
      tokens,
      herouiAdapter,
      applyAppearancePreferences,
      toggleThemeMode,
    ]
  );

  return createElement(ThemeContext.Provider, { value }, children);
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export {
  FinzeraDarkTokens,
  FinzeraLightTokens,
  buildHeroUIThemeAdapter,
  getGradientConfig,
  getThemeTokens,
};
export type {
  AccentPresetKey,
  ElevationToken,
  FinzeraDesignTokens,
  FinzeraGradientPreset,
  FontScalePreset,
  GradientConfig,
  HeroUIThemeAdapter,
  LayoutDensity,
  ResolvedThemeMode,
  ThemeMode,
};
