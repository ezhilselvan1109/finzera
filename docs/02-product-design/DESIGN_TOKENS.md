# Design Tokens — Finzera

> **Document ID:** `DOC-DES-009`  
> **Step:** Step 02 — Design System  
> **Reference Baseline:** `D:\learning\RUVILO\src\theme\tokens.ts` + Approved `OD-003`, `OD-004`, `OD-005`  
> **Last Updated:** 2026-12-09  

---

## 1. Token Architecture Principles

1. **Zero Hardcoded Screen Values:** Screens and components consume semantic tokens via `useAppTheme()` (`tokens.*`); raw hex codes or magic pixel numbers inside feature screens are prohibited.
2. **Violet/Purple Primary Brand Identity (`OD-003`):** Both Light and Dark themes share the Violet/Purple primary accent family (`#6D28D9` / `#7C3AED` family), replacing RUVILO's `#3B82F6` dark-mode blue accent.
3. **Android DP / SP Discipline (`OD-005`):** Spacing/sizing tokens map to Android `dp`; typography tokens map to `sp` respecting system font scaling (`maxFontSizeMultiplier` guarded where needed) plus user-selectable `Compact` / `Comfortable` density & `Font Size` scale (`Small`, `Medium`, `Large`).

---

## 2. Primitive & Semantic Color Tokens

*(Full Light vs Dark concrete hex values are defined in [THEME_SPECIFICATION.md](./THEME_SPECIFICATION.md).)*

### 2.1 Color Token Keys
- **Surfaces:** `background`, `surface`, `surfaceAlt`, `surfaceElevated`, `surfacePressed`, `surfaceTint`, `card`, `inputBackground`, `navigationBackground`, `overlayScrim`
- **Brand & Accents:** `primary`, `primaryPressed`, `primaryGradient` (3-stop array), `primaryText`, `primarySoft`, `secondary`, `secondaryText`
- **Text Hierarchy:** `textPrimary`, `textSecondary`, `textMuted`, `textDisabled`, `headerText`, `headerSubtext`, `headerSurface`, `headerBorder`
- **Financial & Status Semantics:**
  - `income` / `success`, `incomeBg` / `successBg`
  - `expense` / `error`, `expenseBg` / `errorBg`
  - `transfer` / `info`, `transferBg` / `infoBg`
  - `warning`, `warningBg`
  - `disabled`, `disabledText`, `disabledBorder`
- **Borders:** `border`, `divider`, `borderFocus`
- **Channel / Account Type Badges:** `channels.bank`, `channels.wallet`, `channels.card`, `channels.cash`

---

## 3. Typography Tokens

Aligned with RUVILO `SHARED_TYPOGRAPHY` (`tokens.ts`) plus explicit financial display scale and user font-size multiplier (`0.90x` Small, `1.00x` Default, `1.15x` Large):

| Token Key | Base Size (`sp`) | Line Height (`sp`) | Weight | Letter Spacing | Usage |
|---|---:|---:|---|---:|---|
| `displayHero` | `30` | `36` | `700` | `-0.4` | Hero Net Cash/Card Balance (`SCR-007`, `SCR-015`), Transaction Amount Hero (`SCR-010`, `SCR-011`) |
| `headingXl` | `22` | `28` | `700` | `-0.2` | Top screen titles (`Transactions`, `Calendar`, `Analysis`, `More`) |
| `headingLg` | `18` | `24` | `700` | `-0.1` | Modal/Sheet titles, Card hero summaries |
| `headingMd` | `16` | `22` | `600` | `0` | Section headers (`Accounts`, `Budgets`, `Recent Transactions`), Group headings |
| `bodyLg` | `15` | `22` | `500` | `0` | Primary list row titles, form input text |
| `bodyMd` | `14` | `20` | `400` | `0` | Descriptions, notes, modal body copy |
| `labelMd` | `13` | `18` | `600` | `0.2` | Input labels, segmented tabs, filter pill labels |
| `captionSm` | `12` | `16` | `500` | `0.2` | Subtitles, account/time metadata, currency FX captions |
| `overlineXs` | `11` | `14` | `700` | `0.8` | Bottom tab labels, section micro-headers, status badges |
| `button` | `15` | `20` | `600` | `0.1` | Primary & secondary CTA button labels |
| `amountLg` | `20` | `26` | `700` | `-0.2` | KPI summary card totals, account card balances (`tabular-nums`) |
| `amountMd` | `15` | `20` | `700` | `0` | Transaction row signed amounts (`tabular-nums`) |
| `amountSm` | `12` | `16` | `600` | `0` | Converted reporting-currency subtitles, daily header net totals (`tabular-nums`) |

> **Mandatory Numeric Rule:** Every monetary text token applies `fontVariant: ['tabular-nums']` so vertically stacked currency columns never jitter.

---

## 4. Spacing, Density & Layout Sizing Tokens

| Token Key | Comfortable (`dp`) | Compact (`dp`) | Usage |
|---|---:|---:|---|
| `xxs` | `2` | `2` | Tight badge gap |
| `xs` | `4` | `4` | Label-to-input gap, grid micro gap |
| `sm` | `8` | `6` | Chip gaps, inner row padding |
| `mdCompact` | `12` | `10` | Card-to-card vertical gap, form field spacing |
| `md` | `16` | `12` | Standard screen horizontal margin & card padding |
| `mdPlus` | `20` | `16` | Sheet horizontal padding, hero card padding |
| `lg` | `24` | `20` | Major section separation |
| `xl` | `32` | `24` | Empty-state vertical breathing room |
| `xxl` | `48` | `40` | Bottom scroll clearance |

### Fixed Layout & Sizing Constants (`dp`)
| Constant | Value | Purpose |
|---|---|---|
| `minTouchTargetDp` | `48` | Minimum accessible tap target (`NFR-ACC-001`) |
| `bottomTabBarHeightDp` | `64` (+ `insets.bottom`) | 5-tab `WorkspaceShell` bottom navigation bar |
| `headerHeightDp` | `56` (+ `insets.top`) | Standard stack & tab header bar |
| `fabSizeDp` | `56` | Circular primary `+` Floating Action Button (`16dp` right, `16dp` above tab bar/bottom inset) |
| `iconBadgeMdDp` | `40` | Category/account rounded-square icon container |
| `iconBadgeSmDp` | `32` | Compact list/settings row icon container |
| `maxContentWidthDp` | `600` | Centered readable container ceiling on large Android tablets/foldables |

---

## 5. Border Radius, Elevation & Motion Tokens

| Radius Token | `dp` | Usage |
|---|---:|---|
| `xs` | `4` | Small progress tracks, micro tags |
| `sm` | `8` | Currency prefix pills, small inline chips |
| `md` | `12` | Buttons, text inputs, icon badges, KPI triplet cards |
| `lg` | `16` | Standard content cards, grouped list containers |
| `xl` | `20` | Hero gradient Balance & Budget cards |
| `modal` | `24` | Bottom sheet top corners, centered confirmation dialogs |
| `pill` | `999` | Filter pills, status badges, segmented tabs, FAB |

| Elevation Token | Light (`elevation` / `shadowOpacity`) | Dark (`elevation` / `border`) | Usage |
|---|---|---|---|
| `none` | `0` / `0` | `0` / 1px `border` | Flat list items |
| `card` | `2` / `0.06` (`#4C1D95`) | `1` / 1px `#2A334D` | Cards, summary widgets |
| `sheet` | `6` / `0.12` (`#1E1B4B`) | `6` / `0.30` | Bottom sheets, BottomTabBar |
| `floating` | `8` / `0.16` (`#4C1D95`) | `8` / `0.35` | `+` FAB, Optional `UndoSnackbar` |

| Motion Token | Duration (`ms`) | Usage |
|---|---:|---|
| `fastMs` | `120` | Button press scale/opacity, switch toggle |
| `normalMs` | `200` | Tab indicator, filter chip reveal |
| `sheetMs` | `260` | Bottom sheet slide, modal fade |
| `reduceMotionFallback` | `true` | Respects Android `AccessibilityInfo.isReduceMotionEnabled()` |
