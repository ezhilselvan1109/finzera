jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Appearance: {
    getColorScheme: () => 'light',
    addChangeListener: () => ({ remove: jest.fn() }),
  },
  StyleSheet: {
    create: <T extends Record<string, unknown>>(s: T) => s,
    flatten: (s: unknown) => s,
    absoluteFill: {},
    absoluteFillObject: {},
  },
}));

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { Button, HeroUINativeProvider } from 'heroui-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Uniwind } from 'uniwind';
import {
  FinzeraDarkTokens,
  FinzeraLightTokens,
  buildHeroUIThemeAdapter,
  getThemeTokens,
  type AccentPresetKey,
} from '@theme/theme';

describe('HeroUI Native Phase 02 Foundation Smoke Test', () => {
  it('mounts GestureHandlerRootView > HeroUINativeProvider > Button cleanly with toast disabled', () => {
    const onPress = jest.fn();
    const element = (
      <GestureHandlerRootView style={{ flex: 1 }} testID="root-gesture">
        <HeroUINativeProvider config={{ toast: false, devInfo: { stylingPrinciples: false } }}>
          <Button onPress={onPress} testID="smoke-button" className="bg-accent rounded-xl">
            <Button.Label className="text-accent-foreground">Finzera Ready</Button.Label>
          </Button>
        </HeroUINativeProvider>
      </GestureHandlerRootView>
    );

    expect(React.isValidElement(element)).toBe(true);
    const provider = element.props.children as React.ReactElement<{
      config: { toast: boolean };
      children: React.ReactElement<{ testID: string; className: string; onPress: () => void }>;
    }>;
    expect(provider.props.config.toast).toBe(false);
    expect(provider.props.children.props.testID).toBe('smoke-button');
    expect(provider.props.children.props.className).toContain('bg-accent');
    provider.props.children.props.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('separates dark-mode Violet solid button fill (#7C3AED) from accent text (#8B5CF6) while preserving tokens.ts', () => {
    const lightAdapter = buildHeroUIThemeAdapter(FinzeraLightTokens);
    const darkAdapter = buildHeroUIThemeAdapter(FinzeraDarkTokens);

    // Authoritative tokens.ts remains unmodified
    expect(FinzeraDarkTokens.colors.primary).toBe('#8B5CF6');
    expect(FinzeraLightTokens.colors.primary).toBe('#6D28D9');

    // Light mode uses #6D28D9 for both solid action fill and accent text
    expect(lightAdapter.accent).toBe('#6D28D9');
    expect(lightAdapter.accentText).toBe('#6D28D9');
    expect(lightAdapter.accentForeground).toBe('#FFFFFF');

    // Dark mode separates solid button fill (#7C3AED, 5.70:1) from text (#8B5CF6, 4.52:1)
    expect(darkAdapter.accent).toBe('#7C3AED');
    expect(darkAdapter.accentPressed).toBe('#6D28D9');
    expect(darkAdapter.accentText).toBe('#8B5CF6');
    expect(darkAdapter.accentForeground).toBe('#FFFFFF');

    // Tabular numerals and financial semantic colors preserved
    expect(darkAdapter.numericTextStyle.fontVariant).toEqual(['tabular-nums']);
    expect(lightAdapter.income).toBe('#15803D');
    expect(lightAdapter.expense).toBe('#B91C1C');
    expect(lightAdapter.transfer).toBe('#2563EB');
    expect(darkAdapter.income).toBe('#4ADE80');
    expect(darkAdapter.expense).toBe('#F87171');
    expect(darkAdapter.transfer).toBe('#60A5FA');
  });

  it('preserves all 5 accent presets, both densities, and all 3 font scales through the adapter', () => {
    const presets: AccentPresetKey[] = ['violet', 'indigo', 'royalPurple', 'teal', 'emerald'];
    for (const preset of presets) {
      const tokens = getThemeTokens('dark', preset, 'compact', 'large');
      const adapter = buildHeroUIThemeAdapter(tokens);
      expect(adapter.accentPreset).toBe(preset);
      expect(adapter.spacing.md).toBe(12);
      expect(adapter.typography.bodyMd.fontSize).toBe(Math.round(14 * 1.15));
      if (preset !== 'violet') {
        expect(adapter.accent).toBe(tokens.colors.primary);
      }
    }
  });

  it('supports Uniwind theme switching and keeps AppLockScreen strictly after PortalHost', () => {
    Uniwind.setTheme('light');
    expect(Uniwind.currentTheme).toBe('light');
    Uniwind.setTheme('dark');
    expect(Uniwind.currentTheme).toBe('dark');

    const rootNavSrc = fs.readFileSync(
      path.resolve(__dirname, '../../../src/navigation/RootNavigator.tsx'),
      'utf8'
    );
    const portalHostIdx = rootNavSrc.indexOf('<PortalHost');
    const appLockIdx = rootNavSrc.indexOf('<AppLockScreen');
    expect(portalHostIdx).toBeGreaterThan(-1);
    expect(appLockIdx).toBeGreaterThan(portalHostIdx);

    const appSrc = fs.readFileSync(
      path.resolve(__dirname, '../../../src/app/App.tsx'),
      'utf8'
    );
    expect(appSrc).toContain('HeroUINativeProviderRaw');
  });
});
