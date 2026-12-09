# Theme Specification (Light & Dark Themes) — Finzera

> **Document ID:** `DOC-DES-010`  
> **Step:** Step 02 — Design System  
> **Approved Decisions:** `OD-003` (Violet/Purple primary accent in Light & Dark), `OD-004` (Finzera pin-`F` brand)  
> **Last Updated:** 2026-12-09  

---

## 1. Theme Modes & Switching Behavior

- **Supported Modes (`SCR-041`):** `Light` | `Dark` | `System` (follows Android `Appearance.getColorScheme()`).
- **Accent Customization (`UI-094`):** Default primary accent is **Finzera Violet (`#6D28D9` Light / `#8B5CF6` Dark)**; optional curated high-contrast accent presets (Indigo, Royal Purple, Teal, Emerald) swap `primary`, `primaryPressed`, `primaryGradient`, `primarySoft`, and `borderFocus` while preserving all financial semantic colors (`Income` green, `Expense` red, `Transfer` blue).
- **RUVILO Migration Delta (`OD-003`):** RUVILO `DarkLedgerTokens` used blue (`#3B82F6`) for `primary` and slate-gray (`['#0F172A', '#1E293B']`) for `primaryGradient`. Finzera **replaces** those with Violet/Purple tokens below while keeping RUVILO's high-contrast dark slate surfaces.

---

## 2. Complete Light & Dark Color Token Matrix

| Token | Light Theme (`FinzeraLightTokens`) | Dark Theme (`FinzeraDarkTokens`) | Contrast / Usage Notes |
|---|---|---|---|
| `background` | `#F6F4FC` | `#0B0F1A` | Soft lavender-white vs deep charcoal-navy |
| `surface` | `#FFFFFF` | `#141926` | Primary cards, grouped containers |
| `surfaceAlt` | `#EFEBFB` | `#1E2538` | Inactive pill backgrounds, track fills |
| `surfaceElevated` | `#F8F7FC` | `#1A2133` | Nested cards, grouped rows, sheets |
| `surfacePressed` | `#EDE9FE` | `#28304A` | Ripple / press feedback |
| `surfaceTint` | `#F3EFFD` | `#211B3A` | Subtle purple-tinted info surfaces |
| `card` | `#FFFFFF` | `#141926` | Default card background |
| `inputBackground` | `#F8F7FC` | `#1B2234` | Form text & amount inputs |
| `navigationBackground` | `#FFFFFF` | `#121724` | BottomTabBar & top bar surface |
| `primary` | `#6D28D9` | `#8B5CF6` | Primary CTAs, active tab tint, active pills, switches (`>= 4.5:1` with white/dark text) |
| `primaryPressed` | `#5B21B6` | `#7C3AED` | Pressed state of primary buttons |
| `primaryGradient` | `['#4C1D95', '#6D28D9', '#7C3AED']` | `['#3B1675', '#5B21B6', '#7C3AED']` | Hero Balance card, Overall Budget card, Splash |
| `primaryText` | `#FFFFFF` | `#FFFFFF` | Text/icons over `primary` & `primaryGradient` (`4.7:1+` contrast) |
| `primarySoft` | `#EDE9FE` | `rgba(139, 92, 246, 0.22)` | Active bottom tab pill, selected chip fill |
| `secondary` | `#EDE9FE` | `#232B42` | Secondary buttons |
| `secondaryText` | `#5B21B6` | `#DDD6FE` | Text on secondary buttons |
| `textPrimary` | `#1E1B4B` | `#F8FAFC` | Headings, row titles, neutral balances |
| `textSecondary` | `#47456E` | `#CBD5E1` | Subtitles, form labels |
| `textMuted` | `#625E84` | `#94A3B8` | Timestamps, inactive tabs, captions |
| `textDisabled` | `#938FB0` | `#64748B` | Disabled button/input text |
| `disabledBg` | `#E5E0F6` | `#1E293B` | Disabled CTA / input fill |
| `border` | `#E5E0F6` | `#27314A` | Card & input 1dp outlines |
| `divider` | `#ECE8F8` | `#20283D` | Row hairline separators |
| `borderFocus` | `#6D28D9` | `#A78BFA` | Focused input border |
| `overlayScrim` | `rgba(30, 27, 75, 0.48)` | `rgba(2, 6, 23, 0.76)` | Modal / BottomSheet backdrop |

---

## 3. Financial Semantic Color Mapping (Light & Dark)

| Semantic State | Light Color (`fg` / `bg`) | Dark Color (`fg` / `bg`) | Non-Color Pair (`NFR-ACC`) |
|---|---|---|---|
| **Income / Positive / Success** | `#15803D` / `#DCFCE7` | `#4ADE80` / `rgba(20, 83, 45, 0.45)` | `+` prefix + upward arrow icon |
| **Expense / Negative / Error** | `#B91C1C` / `#FEE2E2` | `#F87171` / `rgba(127, 29, 29, 0.45)` | `-` prefix + downward arrow/cart icon |
| **Transfer / Info / Net** | `#2563EB` / `#E0E7FF` | `#60A5FA` / `rgba(30, 58, 138, 0.45)` | `⇄` opposing arrows icon |
| **Warning / Caution (75–89% Budget, Dup)** | `#9A4E04` / `#FEF3C7` | `#FBBF24` / `rgba(120, 53, 15, 0.45)` | Alert triangle icon + text badge |
| **Bank Channel** | `#1D4ED8` / `#DBEAFE` | `#60A5FA` / `rgba(30, 58, 138, 0.38)` | Bank building icon |
| **Wallet / Cash Channel** | `#047857` / `#D1FAE5` | `#34D399` / `rgba(6, 78, 59, 0.38)` | Wallet icon |
| **Credit Card Channel** | `#6D28D9` / `#EDE9FE` | `#A78BFA` / `rgba(91, 33, 182, 0.38)` | Card icon + `Outstanding` label |
| **Lending (Receivable)** | `#15803D` / `#DCFCE7` | `#4ADE80` / `rgba(20, 83, 45, 0.45)` | Outbound arrow + `Lent` pill |
| **Borrowing (Liability)** | `#B91C1C` / `#FEE2E2` | `#F87171` / `rgba(127, 29, 29, 0.45)` | Inbound arrow + `Borrowed` pill |

---

## 4. Android System Bars & Brand Surfaces

- **StatusBar (`Light`):** `barStyle="dark-content"`, `backgroundColor={tokens.colors.background}` (or `light-content` over full-bleed `primaryGradient` splash).
- **StatusBar (`Dark`):** `barStyle="light-content"`, `backgroundColor={tokens.colors.background}`.
- **NavigationBar (Android Gesture/3-Button Bar):** Matches `tokens.colors.navigationBackground` on `WorkspaceShell` and `tokens.colors.background` on stack screens, with edge-to-edge safe-area padding.
- **Official Brand Asset Usage (`OD-004`):**
  - `Black Finzera Logo on White.png` -> Light Splash / About / PDF Report header (dark-mode About uses inverted white-on-dark lockup or white pill badge around the black-on-white mark so legibility never drops).
  - `Finzera-Inspired Pin Emblem.png` -> Android adaptive launcher icon & compact app emblem.
