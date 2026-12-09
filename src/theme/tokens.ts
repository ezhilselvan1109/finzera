export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedThemeMode = 'light' | 'dark';
export type AccentPresetKey = 'violet' | 'indigo' | 'royalPurple' | 'teal' | 'emerald';
export type LayoutDensity = 'comfortable' | 'compact';
export type FontScalePreset = 'small' | 'default' | 'large';

export interface TypographyToken {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontWeight: '400' | '500' | '600' | '700';
  readonly letterSpacing: number;
}

export interface ElevationToken {
  readonly shadowColor: string;
  readonly shadowOffset: { readonly width: number; readonly height: number };
  readonly shadowOpacity: number;
  readonly shadowRadius: number;
  readonly elevation: number;
}

export interface AccentPalette {
  readonly primary: string;
  readonly primaryPressed: string;
  readonly primaryGradient: readonly [string, string, ...string[]];
  readonly primarySoft: string;
  readonly borderFocus: string;
}

export interface FinzeraDesignTokens {
  readonly mode: ResolvedThemeMode;
  readonly accentPreset: AccentPresetKey;
  readonly density: LayoutDensity;
  readonly fontScale: FontScalePreset;
  readonly colors: {
    readonly background: string;
    readonly surface: string;
    readonly surfaceAlt: string;
    readonly surfaceElevated: string;
    readonly surfacePressed: string;
    readonly surfaceTint: string;
    readonly card: string;
    readonly inputBackground: string;
    readonly navigationBackground: string;
    readonly overlayScrim: string;
    readonly primary: string;
    readonly primaryPressed: string;
    readonly primaryGradient: readonly [string, string, ...string[]];
    readonly primaryText: string;
    readonly primarySoft: string;
    readonly secondary: string;
    readonly secondaryText: string;
    readonly textPrimary: string;
    readonly textSecondary: string;
    readonly textMuted: string;
    readonly textDisabled: string;
    readonly disabledBg: string;
    readonly headerText: string;
    readonly headerSubtext: string;
    readonly headerSurface: string;
    readonly headerBorder: string;
    readonly success: string;
    readonly successBg: string;
    readonly income: string;
    readonly incomeBg: string;
    readonly expense: string;
    readonly expenseBg: string;
    readonly transfer: string;
    readonly transferBg: string;
    readonly warning: string;
    readonly warningBg: string;
    readonly error: string;
    readonly errorBg: string;
    readonly info: string;
    readonly infoBg: string;
    readonly border: string;
    readonly divider: string;
    readonly borderFocus: string;
    readonly channels: {
      readonly bank: string;
      readonly bankBg: string;
      readonly wallet: string;
      readonly walletBg: string;
      readonly card: string;
      readonly cardBg: string;
      readonly cash: string;
      readonly cashBg: string;
    };
  };
  readonly typography: {
    readonly displayHero: TypographyToken;
    readonly headingXl: TypographyToken;
    readonly headingLg: TypographyToken;
    readonly headingMd: TypographyToken;
    readonly bodyLg: TypographyToken;
    readonly bodyMd: TypographyToken;
    readonly labelMd: TypographyToken;
    readonly captionSm: TypographyToken;
    readonly overlineXs: TypographyToken;
    readonly button: TypographyToken;
    readonly amountLg: TypographyToken;
    readonly amountMd: TypographyToken;
    readonly amountSm: TypographyToken;
  };
  readonly spacing: {
    readonly xxs: number;
    readonly xs: number;
    readonly sm: number;
    readonly mdCompact: number;
    readonly md: number;
    readonly mdPlus: number;
    readonly lg: number;
    readonly xl: number;
    readonly xxl: number;
  };
  readonly radius: {
    readonly xs: 4;
    readonly sm: 8;
    readonly md: 12;
    readonly lg: 16;
    readonly xl: 20;
    readonly modal: 24;
    readonly pill: 999;
  };
  readonly elevation: {
    readonly none: ElevationToken;
    readonly card: ElevationToken;
    readonly sheet: ElevationToken;
    readonly floating: ElevationToken;
  };
  readonly minTouchTargetDp: 48;
  readonly sizing: {
    readonly bottomTabBarHeightDp: 64;
    readonly headerHeightDp: 56;
    readonly fabSizeDp: 56;
    readonly iconBadgeMdDp: 40;
    readonly iconBadgeSmDp: 32;
    readonly maxContentWidthDp: 600;
  };
  readonly motion: {
    readonly fastMs: 120;
    readonly normalMs: 200;
    readonly sheetMs: 260;
    readonly reduceMotionFallback: true;
  };
}

const FONT_MULTIPLIERS: Record<FontScalePreset, number> = {
  small: 0.9,
  default: 1.0,
  large: 1.15,
};

function scaleType(base: TypographyToken, factor: number): TypographyToken {
  if (factor === 1) {
    return base;
  }
  return {
    fontSize: Math.round(base.fontSize * factor),
    lineHeight: Math.round(base.lineHeight * factor),
    fontWeight: base.fontWeight,
    letterSpacing: base.letterSpacing,
  };
}

function buildTypography(preset: FontScalePreset): FinzeraDesignTokens['typography'] {
  const f = FONT_MULTIPLIERS[preset];
  return {
    displayHero: scaleType({ fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.4 }, f),
    headingXl: scaleType({ fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.2 }, f),
    headingLg: scaleType({ fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.1 }, f),
    headingMd: scaleType({ fontSize: 16, lineHeight: 22, fontWeight: '600', letterSpacing: 0 }, f),
    bodyLg: scaleType({ fontSize: 15, lineHeight: 22, fontWeight: '500', letterSpacing: 0 }, f),
    bodyMd: scaleType({ fontSize: 14, lineHeight: 20, fontWeight: '400', letterSpacing: 0 }, f),
    labelMd: scaleType({ fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.2 }, f),
    captionSm: scaleType({ fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0.2 }, f),
    overlineXs: scaleType({ fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.8 }, f),
    button: scaleType({ fontSize: 15, lineHeight: 20, fontWeight: '600', letterSpacing: 0.1 }, f),
    amountLg: scaleType({ fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 }, f),
    amountMd: scaleType({ fontSize: 15, lineHeight: 20, fontWeight: '700', letterSpacing: 0 }, f),
    amountSm: scaleType({ fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0 }, f),
  };
}

const COMFORTABLE_SPACING: FinzeraDesignTokens['spacing'] = {
  xxs: 2,
  xs: 4,
  sm: 8,
  mdCompact: 12,
  md: 16,
  mdPlus: 20,
  lg: 24,
  xl: 32,
  xxl: 48,
};

const COMPACT_SPACING: FinzeraDesignTokens['spacing'] = {
  xxs: 2,
  xs: 4,
  sm: 6,
  mdCompact: 10,
  md: 12,
  mdPlus: 16,
  lg: 20,
  xl: 24,
  xxl: 40,
};

const ACCENT_PRESETS: Record<
  AccentPresetKey,
  { readonly light: AccentPalette; readonly dark: AccentPalette }
> = {
  violet: {
    light: {
      primary: '#6D28D9',
      primaryPressed: '#5B21B6',
      primaryGradient: ['#4C1D95', '#6D28D9', '#7C3AED'],
      primarySoft: '#EDE9FE',
      borderFocus: '#6D28D9',
    },
    dark: {
      primary: '#8B5CF6',
      primaryPressed: '#7C3AED',
      primaryGradient: ['#3B1675', '#5B21B6', '#7C3AED'],
      primarySoft: 'rgba(139, 92, 246, 0.22)',
      borderFocus: '#A78BFA',
    },
  },
  indigo: {
    light: {
      primary: '#4338CA',
      primaryPressed: '#3730A3',
      primaryGradient: ['#312E81', '#4338CA', '#4F46E5'],
      primarySoft: '#E0E7FF',
      borderFocus: '#4338CA',
    },
    dark: {
      primary: '#818CF8',
      primaryPressed: '#6366F1',
      primaryGradient: ['#1E1B4B', '#3730A3', '#4F46E5'],
      primarySoft: 'rgba(129, 140, 248, 0.22)',
      borderFocus: '#A5B4FC',
    },
  },
  royalPurple: {
    light: {
      primary: '#7E22CE',
      primaryPressed: '#6B21A8',
      primaryGradient: ['#581C87', '#7E22CE', '#9333EA'],
      primarySoft: '#F3E8FF',
      borderFocus: '#7E22CE',
    },
    dark: {
      primary: '#A855F7',
      primaryPressed: '#9333EA',
      primaryGradient: ['#3B0764', '#6B21A8', '#9333EA'],
      primarySoft: 'rgba(168, 85, 247, 0.22)',
      borderFocus: '#C084FC',
    },
  },
  teal: {
    light: {
      primary: '#0F766E',
      primaryPressed: '#115E59',
      primaryGradient: ['#134E4A', '#0F766E', '#0D9488'],
      primarySoft: '#CCFBF1',
      borderFocus: '#0F766E',
    },
    dark: {
      primary: '#2DD4BF',
      primaryPressed: '#14B8A6',
      primaryGradient: ['#042F2E', '#115E59', '#0D9488'],
      primarySoft: 'rgba(45, 212, 191, 0.22)',
      borderFocus: '#5EEAD4',
    },
  },
  emerald: {
    light: {
      primary: '#047857',
      primaryPressed: '#065F46',
      primaryGradient: ['#064E3B', '#047857', '#059669'],
      primarySoft: '#D1FAE5',
      borderFocus: '#047857',
    },
    dark: {
      primary: '#34D399',
      primaryPressed: '#10B981',
      primaryGradient: ['#022C22', '#065F46', '#059669'],
      primarySoft: 'rgba(52, 211, 153, 0.22)',
      borderFocus: '#6EE7B7',
    },
  },
};

export function buildThemeTokens(
  mode: ResolvedThemeMode,
  accentPreset: AccentPresetKey = 'violet',
  density: LayoutDensity = 'comfortable',
  fontScale: FontScalePreset = 'default'
): FinzeraDesignTokens {
  const accent = ACCENT_PRESETS[accentPreset][mode];
  const spacing = density === 'compact' ? COMPACT_SPACING : COMFORTABLE_SPACING;
  const typography = buildTypography(fontScale);

  const sharedLayout = {
    radius: {
      xs: 4 as const,
      sm: 8 as const,
      md: 12 as const,
      lg: 16 as const,
      xl: 20 as const,
      modal: 24 as const,
      pill: 999 as const,
    },
    minTouchTargetDp: 48 as const,
    sizing: {
      bottomTabBarHeightDp: 64 as const,
      headerHeightDp: 56 as const,
      fabSizeDp: 56 as const,
      iconBadgeMdDp: 40 as const,
      iconBadgeSmDp: 32 as const,
      maxContentWidthDp: 600 as const,
    },
    motion: {
      fastMs: 120 as const,
      normalMs: 200 as const,
      sheetMs: 260 as const,
      reduceMotionFallback: true as const,
    },
  };

  if (mode === 'dark') {
    return {
      mode: 'dark',
      accentPreset,
      density,
      fontScale,
      colors: {
        background: '#0B0F1A',
        surface: '#141926',
        surfaceAlt: '#1E2538',
        surfaceElevated: '#1A2133',
        surfacePressed: '#28304A',
        surfaceTint: '#211B3A',
        card: '#141926',
        inputBackground: '#1B2234',
        navigationBackground: '#121724',
        overlayScrim: 'rgba(2, 6, 23, 0.76)',
        primary: accent.primary,
        primaryPressed: accent.primaryPressed,
        primaryGradient: accent.primaryGradient,
        primaryText: '#FFFFFF',
        primarySoft: accent.primarySoft,
        secondary: '#232B42',
        secondaryText: '#DDD6FE',
        textPrimary: '#F8FAFC',
        textSecondary: '#CBD5E1',
        textMuted: '#94A3B8',
        textDisabled: '#64748B',
        disabledBg: '#1E293B',
        headerText: '#FFFFFF',
        headerSubtext: '#E2E8F0',
        headerSurface: 'rgba(255, 255, 255, 0.14)',
        headerBorder: 'rgba(255, 255, 255, 0.22)',
        success: '#4ADE80',
        successBg: 'rgba(20, 83, 45, 0.45)',
        income: '#4ADE80',
        incomeBg: 'rgba(20, 83, 45, 0.45)',
        expense: '#F87171',
        expenseBg: 'rgba(127, 29, 29, 0.45)',
        transfer: '#60A5FA',
        transferBg: 'rgba(30, 58, 138, 0.45)',
        warning: '#FBBF24',
        warningBg: 'rgba(120, 53, 15, 0.45)',
        error: '#F87171',
        errorBg: 'rgba(127, 29, 29, 0.45)',
        info: '#60A5FA',
        infoBg: 'rgba(30, 58, 138, 0.45)',
        border: '#27314A',
        divider: '#20283D',
        borderFocus: accent.borderFocus,
        channels: {
          bank: '#60A5FA',
          bankBg: 'rgba(30, 58, 138, 0.38)',
          wallet: '#34D399',
          walletBg: 'rgba(6, 78, 59, 0.38)',
          card: '#A78BFA',
          cardBg: 'rgba(91, 33, 182, 0.38)',
          cash: '#34D399',
          cashBg: 'rgba(6, 78, 59, 0.38)',
        },
      },
      typography,
      spacing,
      elevation: {
        none: { shadowColor: '#000000', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
        card: { shadowColor: '#000000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 6, elevation: 1 },
        sheet: { shadowColor: '#000000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
        floating: { shadowColor: '#000000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 8 },
      },
      ...sharedLayout,
    };
  }

  return {
    mode: 'light',
    accentPreset,
    density,
    fontScale,
    colors: {
      background: '#F6F4FC',
      surface: '#FFFFFF',
      surfaceAlt: '#EFEBFB',
      surfaceElevated: '#F8F7FC',
      surfacePressed: '#EDE9FE',
      surfaceTint: '#F3EFFD',
      card: '#FFFFFF',
      inputBackground: '#F8F7FC',
      navigationBackground: '#FFFFFF',
      overlayScrim: 'rgba(30, 27, 75, 0.48)',
      primary: accent.primary,
      primaryPressed: accent.primaryPressed,
      primaryGradient: accent.primaryGradient,
      primaryText: '#FFFFFF',
      primarySoft: accent.primarySoft,
      secondary: '#EDE9FE',
      secondaryText: '#5B21B6',
      textPrimary: '#1E1B4B',
      textSecondary: '#47456E',
      textMuted: '#625E84',
      textDisabled: '#938FB0',
      disabledBg: '#E5E0F6',
      headerText: '#FFFFFF',
      headerSubtext: '#EDE9FE',
      headerSurface: 'rgba(255, 255, 255, 0.16)',
      headerBorder: 'rgba(255, 255, 255, 0.24)',
      success: '#15803D',
      successBg: '#DCFCE7',
      income: '#15803D',
      incomeBg: '#DCFCE7',
      expense: '#B91C1C',
      expenseBg: '#FEE2E2',
      transfer: '#2563EB',
      transferBg: '#E0E7FF',
      warning: '#9A4E04',
      warningBg: '#FEF3C7',
      error: '#B91C1C',
      errorBg: '#FEE2E2',
      info: '#2563EB',
      infoBg: '#E0E7FF',
      border: '#E5E0F6',
      divider: '#ECE8F8',
      borderFocus: accent.borderFocus,
      channels: {
        bank: '#1D4ED8',
        bankBg: '#DBEAFE',
        wallet: '#047857',
        walletBg: '#D1FAE5',
        card: '#6D28D9',
        cardBg: '#EDE9FE',
        cash: '#047857',
        cashBg: '#D1FAE5',
      },
    },
    typography,
    spacing,
    elevation: {
      none: { shadowColor: '#4C1D95', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
      card: { shadowColor: '#4C1D95', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
      sheet: { shadowColor: '#1E1B4B', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 6 },
      floating: { shadowColor: '#4C1D95', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.16, shadowRadius: 12, elevation: 8 },
    },
    ...sharedLayout,
  };
}

export const FinzeraLightTokens: FinzeraDesignTokens = buildThemeTokens('light');
export const FinzeraDarkTokens: FinzeraDesignTokens = buildThemeTokens('dark');

export function getThemeTokens(
  resolvedMode: ResolvedThemeMode,
  accentPreset: AccentPresetKey = 'violet',
  density: LayoutDensity = 'comfortable',
  fontScale: FontScalePreset = 'default'
): FinzeraDesignTokens {
  return buildThemeTokens(resolvedMode, accentPreset, density, fontScale);
}
