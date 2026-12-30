import type { AccentPresetKey, FinzeraDesignTokens, ResolvedThemeMode } from './tokens';

/**
 * Centralized semantic adapter mapping authoritative Finzera design tokens
 * (`src/theme/tokens.ts`) onto HeroUI Native / Uniwind visual roles.
 *
 * Key invariant (Phase 02 Decision 01):
 * Solid primary action fill (`accent`) and accent-colored text on dark surfaces
 * (`accentText`) are kept distinct so default dark-mode Violet achieves WCAG AA
 * contrast in both roles:
 *   - `#7C3AED` button fill with `#FFFFFF` label  -> 5.70:1
 *   - `#8B5CF6` text/icon on `#0B0F1A` background -> 4.52:1
 *
 * Non-violet accent presets preserve their exact values from `tokens.ts`
 * (Phase 02 Decision 02). Known dark-mode white-text contrast limitations for
 * indigo/teal/emerald are documented in PHASE-02-IMPLEMENTATION-REPORT.md.
 */
export interface HeroUIThemeAdapter {
  readonly mode: ResolvedThemeMode;
  readonly accentPreset: AccentPresetKey;
  readonly accent: string;
  readonly accentPressed: string;
  readonly accentForeground: string;
  readonly accentText: string;
  readonly accentSoft: string;
  readonly background: string;
  readonly foreground: string;
  readonly foregroundSecondary: string;
  readonly surface: string;
  readonly surfaceSecondary: string;
  readonly surfaceTertiary: string;
  readonly surfacePressed: string;
  readonly surfaceTint: string;
  readonly fieldBackground: string;
  readonly fieldForeground: string;
  readonly fieldPlaceholder: string;
  readonly fieldBorder: string;
  readonly border: string;
  readonly separator: string;
  readonly focus: string;
  readonly muted: string;
  readonly disabled: string;
  readonly disabledForeground: string;
  readonly income: string;
  readonly incomeSoft: string;
  readonly expense: string;
  readonly expenseSoft: string;
  readonly transfer: string;
  readonly transferSoft: string;
  readonly success: string;
  readonly warning: string;
  readonly danger: string;
  readonly info: string;
  readonly radius: FinzeraDesignTokens['radius'];
  readonly spacing: FinzeraDesignTokens['spacing'];
  readonly typography: FinzeraDesignTokens['typography'];
  readonly numericTextStyle: { readonly fontVariant: ['tabular-nums'] };
}

export function buildHeroUIThemeAdapter(tokens: FinzeraDesignTokens): HeroUIThemeAdapter {
  const isDarkViolet = tokens.mode === 'dark' && tokens.accentPreset === 'violet';

  // Separate solid button fill from dark-surface accent text for default Violet.
  // Existing FinzeraDarkTokens.colors.primary ('#8B5CF6') stays intact in tokens.ts
  // so existing token consumers and assertions remain 100% unchanged.
  const accentFill = isDarkViolet ? '#7C3AED' : tokens.colors.primary;
  const accentFillPressed = isDarkViolet ? '#6D28D9' : tokens.colors.primaryPressed;

  return {
    mode: tokens.mode,
    accentPreset: tokens.accentPreset,
    accent: accentFill,
    accentPressed: accentFillPressed,
    accentForeground: tokens.colors.primaryText,
    accentText: tokens.colors.primary,
    accentSoft: tokens.colors.primarySoft,
    background: tokens.colors.background,
    foreground: tokens.colors.textPrimary,
    foregroundSecondary: tokens.colors.textSecondary,
    surface: tokens.colors.surface,
    surfaceSecondary: tokens.colors.surfaceElevated,
    surfaceTertiary: tokens.colors.surfaceAlt,
    surfacePressed: tokens.colors.surfacePressed,
    surfaceTint: tokens.colors.surfaceTint,
    fieldBackground: tokens.colors.inputBackground,
    fieldForeground: tokens.colors.textPrimary,
    fieldPlaceholder: tokens.colors.textDisabled,
    fieldBorder: tokens.colors.border,
    border: tokens.colors.border,
    separator: tokens.colors.divider,
    focus: tokens.colors.borderFocus,
    muted: tokens.colors.textMuted,
    disabled: tokens.colors.disabledBg,
    disabledForeground: tokens.colors.textDisabled,
    income: tokens.colors.income,
    incomeSoft: tokens.colors.incomeBg,
    expense: tokens.colors.expense,
    expenseSoft: tokens.colors.expenseBg,
    transfer: tokens.colors.transfer,
    transferSoft: tokens.colors.transferBg,
    success: tokens.colors.success,
    warning: tokens.colors.warning,
    danger: tokens.colors.error,
    info: tokens.colors.info,
    radius: tokens.radius,
    spacing: tokens.spacing,
    typography: tokens.typography,
    numericTextStyle: { fontVariant: ['tabular-nums'] },
  };
}
