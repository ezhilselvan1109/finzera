# Design System Requirements — Finzera

> **Document ID:** `DOC-DES-005`  
> **Status:** Draft (Step 01 — Requirements Only; No UI Implementation)  
> **Last Updated:** 2026-12-09  

---

## 1. Brand Identity & Logo Assets

Inspected directly from `d:\learning\finzera\application logo\`:

| Asset File | Composition | Intended Usage |
|---|---|---|
| `Black Finzera Logo on White.png` | Teardrop map-pin mark with negative-space `F` + bold geometric sans-serif wordmark `Finzera` (black on white) | Splash headers, About screen, PDF report headers, light marketing/brand headers |
| `Finzera Map Pin Icon.png` | Rounded-square app icon container (white) containing centered pin-`F` mark + `Finzera` wordmark below | Launcher/store icon variant (with text) |
| `Finzera-Inspired Pin Emblem.png` | Rounded-square app icon container (white) containing large centered pin-`F` emblem (no text) | Primary mobile adaptive launcher icon & compact app emblem |

> **Conflict Note (`OD-004`):** `Personal Finance App UI Showcase.png` (`SRC-IMG-01`) shows a purple wallet app icon and generic title `Personal Finance Manager`. Official Finzera branding MUST use the `Finzera` pin-`F` mark and name.

---

## 2. Color System Requirements (Light & Dark Parity)

Derived from the 20 unique reference mockups (`SRC-IMG-01..20`) and RUVILO's `VioletLightTokens` (`src/theme/tokens.ts`):

### 2.1 Light Theme Palette (`VioletLightTokens` Alignment)
| Token Role | Reference Hex / Observed Value | Usage |
|---|---|---|
| Canvas Background | `#F6F4FC` (soft lavender-tinted off-white) | Root screen background |
| Card / Elevated Surface | `#FFFFFF` | Cards, grouped rows, tab bar, sheets |
| Surface Subtle / Tint | `#F8F7FC` / `#F3EFFD` / `#EDE9FE` | Input fields, icon badges, secondary pills |
| Primary Brand Accent | `#6D28D9` (pressed `#5B21B6`) | Primary CTA buttons, active tabs, selected chips, switches |
| Primary Hero Gradient | `['#4C1D95', '#6D28D9', '#7C3AED']` | Balance card (`Home`, `Accounts`), Monthly Budget card, Onboarding splash |
| Primary Text | `#1E1B4B` / `#111827` | Headings, monetary totals, row titles |
| Secondary / Muted Text | `#47456E` / `#625E84` | Subtitles, metadata, timestamps, inactive tab labels |
| Border / Divider | `#E5E0F6` / `#ECE8F8` | Hairline 1px card strokes and row separators |

### 2.2 Dark Theme Palette (Conflict `OD-003` Highlighted)
- **Observed in Finzera Mockups (`SRC-IMG-02..19`):** Deep charcoal-navy canvas (`#0B0E17` / `#0F172A`), elevated dark cards (`#151B2B` / `#1E293B`), subtle dark borders (`#262F45` / `#334155`), crisp white primary text (`#F8FAFC`), **violet/purple primary accent & gradient (`#6D28D9` / `#7C3AED`)**, and muted semantic tint cards (dark green income tint, dark crimson expense tint, dark slate-blue net/transfer tint).
- **RUVILO Gap (`OD-003`):** RUVILO's `DarkLedgerTokens` currently sets `primary: '#3B82F6'` (blue) and `primaryGradient: ['#0F172A', '#1E293B']`. Finzera requires updating Dark Theme primary/accent tokens to **violet/purple** so brand consistency matches the Finzera UI mockups.

### 2.3 Semantic & Financial Status Colors
| Semantic Meaning | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| **Income / Positive / Success** | `#15803D` / `#16A34A` on `#DCFCE7` | `#22C55E` on `rgba(20, 83, 45, 0.48)` | Income totals, `+₹` amounts, green dots, healthy budget bars |
| **Expense / Negative / Error** | `#B91C1C` / `#DC2626` on `#FEE2E2` | `#EF4444` on `rgba(127, 29, 29, 0.45)` | Expense totals, `-₹` amounts, red dots, >=90% / exceeded budget alerts |
| **Transfer / Info / Neutral** | `#2563EB` / `#4338CA` on `#E0E7FF` | `#38BDF8` / `#60A5FA` on `rgba(12, 74, 110, 0.45)` | Transfer amounts, Net cards, blue calendar dots |
| **Warning / Alert** | `#D97706` / `#9A4E04` on `#FEF3C7` | `#F59E0B` on `rgba(120, 53, 15, 0.45)` | 75–89% budget caution, duplicate import warning |

---

## 3. Typography & Numeric Requirements

- **Type Scale (Aligned with RUVILO `tokens.ts`):**
  - Hero Balance Display: `28–32sp`, Bold (`700`), tight tracking (`-0.4`), strictly `fontVariant: ['tabular-nums']`.
  - Screen Header Title (`Transactions`, `Calendar`, `Analysis`): `20–22sp`, Bold (`700`), paired with `12–13sp` muted subtitle.
  - Section Title (`Accounts`, `Budgets`, `Recent Transactions`): `16–18sp`, SemiBold/Bold (`600–700`).
  - Body / Row Title: `14–15sp`, Medium/Regular (`400–500`).
  - Metadata / Timestamps / Tab Labels: `11–12sp`, Medium (`500`).
- **Numeric Discipline:** All ledger amounts, summary KPIs, and chart figures MUST use `tabular-nums` so columns of currency figures align vertically.

---

## 4. Layout, Spacing, Shape & Component Standards

- **Spacing Grid:** 4dp base unit (`xs: 4`, `sm: 8`, `mdCompact: 12`, `md: 16`, `lg: 24`, `xl: 32`) matching RUVILO `SHARED_SPACING`.
- **Corner Radii:** Soft fintech geometry—cards `16dp`, buttons & inputs `12dp`, icon badges `10–12dp`, chips & progress bars `999dp` (pill), bottom sheets `24dp` top radius.
- **Tinted KPI Triplet Pattern:** Repeated consistently across `Home`, `Transactions`, `Day View`, `Calendar`, `Custom Date View`, `Analysis`, and `Reports`: 3 equal-width rounded cards side-by-side (`Income` green tint, `Expense` red tint, `Net/Savings` soft blue/lavender tint).
- **Transaction List Row Pattern:** Rounded square category icon badge (`36–40dp` tinted background) on left + Category/Title & Account/Time metadata in center + Right-aligned bold signed currency amount (`-₹2,450`, `+₹35,000`, `₹2,000`).
- **Floating Action Button (FAB):** Circular `52–56dp` purple `+` button anchored bottom-right above the tab bar on `Home`, `Transactions`, `Calendar`, `Day View`, `Custom Date View`, `Scheduled`, `Budgets`, and `Accounts`.
- **Accessibility:** Minimum `48dp` touch target (`minTouchTargetDp: 48`), explicit `accessibilityRole` / `accessibilityLabel`, and dynamic font scaling tolerance (`numberOfLines` + flexible wrapping without clipping).
