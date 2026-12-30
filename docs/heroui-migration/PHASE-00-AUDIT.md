# Finzera — Phase 00: HeroUI Native Integration Audit

> **Status:** Audit Complete — Awaiting User Approval (No source code or dependencies modified)  
> **Repository:** `https://github.com/ezhilselvan1109/finzera`  
> **Target Branch:** `dev` (`38c6713` — `feat: implement Phase 09 production readiness, OAuth, security hardening, and CI workflow`)  
> **Audit Date:** 2026-12-31  
> **Scope:** Read-only architecture, compatibility, design-system, component, and security audit prior to HeroUI Native integration.

---

## Tooling & Evidence Disclosure (Mandatory Instructions #1 & #2)

> [!WARNING]
> **Missing Local Skill & MCP Server in This Session**
> - **`/heroui-native` Agent Skill:** Not installed in this environment (checked workspace `.agents/skills`, user `~/.agents/skills`, `~/.claude/skills`, and active Antigravity skills).
> - **HeroUI Native MCP Server (`@heroui/native-mcp@latest`):** Not connected in this environment (active MCP servers are `hostinger-wordpress-sites` and `stitch_StitchMCP`; `search_marketplace` returned no HeroUI entry).
>
> **Mitigation Used:** Compatibility and API details in this report were verified directly against the **live npm registry** (`npm view`), Finzera's local **`node_modules/expo/bundledNativeModules.json`**, and official **`heroui.com` / `uniwind.dev` documentation**.
>
> **Recommended Before Phase 01 (optional, user-approved):**
> - Install Agent Skill (project scope): `curl -fsSL https://heroui.com/install | HEROUI_SKILL_SCOPE=project bash -s heroui-native`
> - Configure MCP server (`@heroui/native-mcp@latest`) in your editor's MCP config so Phase 01+ can invoke `list_components`, `get_component_docs`, `get_theme_variables`, and `get_docs` live.

---

## Executive Summary

- **Feasibility:** **Feasible without upgrading Expo SDK 55 or React Native 0.83.10**, provided HeroUI Native's peer dependencies are pinned to **Expo SDK 55 bundled versions** (`react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, `react-native-gesture-handler@~2.30.0`, `expo-blur@~55.0.18`) rather than the newer RN 0.87–0.89 versions cited in some HeroUI web quick-start snippets.
- **Architectural Fit:** Finzera is an exceptionally clean candidate for an **adapter-first incremental UI migration**. Feature screens import **36 reusable primitives** from `src/shared/components/` (71 importing files), and only **5 feature files** contain hardcoded hex literals (1 each). Financial logic, SQLCipher repositories, Zustand session state, and domain isolation rules (`eslint.config.mjs`) remain **100% untouched**.
- **Top 3 Risks to Manage:**
  1. **`BottomSheet` (`@lodev09/react-native-true-sheet`) vs. Security (`AppLockScreen` & `FLAG_SECURE`):** HeroUI Native `v1.1.1+` replaced `@gorhom/bottom-sheet` with native `@lodev09/react-native-true-sheet`. Native Android `BottomSheetDialog` / `Modal` windows can render **above** Finzera's JS `zIndex: 9999` `AppLockScreen` and do **not** automatically inherit Activity-level `FLAG_SECURE`. Finzera should **keep its custom portal-based `BottomSheetModal`** (or strictly gate/dismiss native sheets on `isLocked` and enforce dialog-level `FLAG_SECURE`).
  2. **Multi-Facet Theme Engine:** Finzera supports `Light | Dark | System` **plus** 5 `AccentPresetKey` values (`violet`, `indigo`, `royalPurple`, `teal`, `emerald`), 2 `LayoutDensity` modes (`comfortable`, `compact`), and 3 `FontScalePreset`s (`0.9x`, `1.0x`, `1.15x`). Static CSS light/dark variables alone cannot cover all combinations without bridging `ThemeProvider` ↔ `Uniwind`.
  3. **Jest Unit Test Suite (11 `.test.tsx` files):** Tests run under `ts-jest` with `testEnvironment: 'node'` and hand-rolled mocks for `react`, `react-native`, `react-native-svg`, `expo-linear-gradient`, and `react-native-safe-area-context`, calling components as plain functions. Wrapping HeroUI Native inside `src/shared/components/*` plus adding Jest mocks avoids rewriting domain and UI audit tests.

---

## 1. Current Architecture

### 1.1 Runtime & Build Baseline

| Property | Current Value | Source |
|---|---|---|
| Platform | Android-only (`"platforms": ["android"]`) | `app.json` |
| Expo SDK | `55.0.32` *(locked — do not upgrade)* | `package.json` |
| React | `19.2.0` | `package.json` |
| React Native | `0.83.10` *(locked — do not upgrade)* | `package.json` |
| New Architecture | `newArchEnabled: true` (Fabric + TurboModules) | `app.json`, `android/gradle.properties` |
| JS Engine | `hermesEnabled: true` | `android/gradle.properties` |
| Edge-to-Edge | `edgeToEdgeEnabled: true` | `android/gradle.properties` |
| Android Backup | `allowBackup: false` | `app.json` |
| TypeScript | `~5.9.2` (`strict: true`, `noImplicitAny: true`) | `package.json`, `tsconfig.json` |
| ESLint | `eslint@^9.39.0`, `typescript-eslint@^8.74.0` | `package.json`, `eslint.config.mjs` |
| Test Runner | `jest@29.7.0` + `ts-jest@^29.4.15` (`node` env) | `jest.config.js` |
| State Management | `zustand@^5.1.0` (`src/core/session/SessionStore.ts`) | `package.json` |
| Validation | `zod@^4.6.7` | `package.json` |
| Database & Crypto | `expo-sqlite@55.0.20` (SQLCipher), `react-native-quick-crypto@1.1.10`, `react-native-nitro-modules@0.37.2`, `react-native-quick-base64@3.0.3`, `expo-secure-store@55.0.18` | `package.json` |
| Navigation | `@react-navigation/native@^7.5.2`, `@react-navigation/native-stack@^7.21.1` (custom `BottomTabBar`, no `@react-navigation/bottom-tabs`) | `src/navigation/RootNavigator.tsx`, `WorkspaceShellScreen.tsx` |
| Styling Today | React Native `StyleSheet` + `useAppTheme()` token context (0 Tailwind/Uniwind/Reanimated/RNGH usage today) | `src/theme/*`, codebase scan |
| Metro / Babel / CSS | **None present** (`metro.config.js`, `babel.config.js`, `global.css` do not exist yet) | repo root |

### 1.2 Directory & Layer Structure

```text
finzera/
├── index.js                          # registerRootComponent(App)
├── app.json                          # Expo Android config + 3 local native plugins
├── plugins/
│   ├── withSqlCipherOpenSsl.js       # Extracts Prefab libcrypto.so into jniLibs
│   ├── withFlagSecure.js             # Native module FinzeraFlagSecure (FLAG_SECURE)
│   └── withGoogleDriveAuth.js        # Native module FinzeraGoogleAuth (drive.appdata)
├── src/
│   ├── app/
│   │   ├── App.tsx                   # SafeAreaProvider > ThemeProvider > ErrorBoundary > DatabaseProvider > RootNavigator
│   │   ├── container.ts              # DI container wiring repos, crypto, FX, security, use-cases
│   │   ├── providers/DatabaseProvider.tsx
│   │   └── tasks/autoBackupBackgroundTask.ts
│   ├── core/
│   │   ├── config/env.ts
│   │   ├── domain/                   # LocalDate.ts, MoneyMinorUnits.ts (pure TS)
│   │   ├── errors/AppError.ts
│   │   ├── logging/Logger.ts
│   │   └── session/                  # SessionStore.ts (Zustand), usePrivacyMask.ts
│   ├── database/                     # ExpoSQLiteClient, KeyManager, MigrationRunner, TransactionManager, migrations/0001..0003
│   ├── infrastructure/               # crypto/, fx/, notifications/, security/, storage/
│   ├── navigation/                   # RootNavigator.tsx, WorkspaceShellScreen.tsx, types.ts
│   ├── theme/                        # tokens.ts, theme.ts, gradients.ts
│   ├── shared/
│   │   ├── components/               # 36 exported UI primitives (37 files incl. index.ts)
│   │   ├── constants/currencies.ts
│   │   ├── hooks/                    # useControlledForm.ts, useKeyboardOverlap.ts
│   │   └── utils/                    # uiFormatters.ts, uuid.ts
│   └── features/                     # 20 feature modules, 42 screen files, 26 feature components
│       ├── accounts/                 # (3 screens, 3 components)
│       ├── analytics/                # (2 screens, 5 components — SVG Donut/Bar/Line charts)
│       ├── attachments/              # (1 screen, 2 components)
│       ├── backup/                   # (4 screens, 0 components)
│       ├── budgets/                  # (3 screens, 1 component)
│       ├── calendar/                 # (2 screens, 1 component)
│       ├── categories/               # (2 screens, 1 component)
│       ├── contacts/                 # (1 screen, 1 component)
│       ├── debts/                    # (2 screens, 2 components)
│       ├── fx/                       # (0 screens, 2 components)
│       ├── goals/                    # (1 screen, 2 components)
│       ├── home/                     # (1 screen, 0 components)
│       ├── notifications/            # (1 screen, 0 components)
│       ├── onboarding/               # (4 screens, 0 components)
│       ├── scheduled/                # (2 screens, 0 components)
│       ├── security/                 # (3 screens, 0 components — AppLockScreen)
│       ├── settings/                 # (3 screens, 0 components)
│       ├── subscriptions/            # (1 screen, 2 components)
│       ├── tags/                     # (1 screen, 1 component)
│       ├── transactions/             # (4 screens, 3 components)
│       └── wealth/                   # (1 screen, 0 components)
└── tests/                            # unit/ (incl. 11 .test.tsx UI/audit tests) + integration/
```

### 1.3 Enforced Architecture Boundaries (`eslint.config.mjs`)

- **Pure Domain Isolation:** `src/**/domain/**/*.ts` cannot import `react`, `react-native`, `zustand`, `expo-*`, `@database/*`, `@infra/*`, `@app/*`, `@navigation/*`, or repositories.
- **Presentation Isolation:** `src/features/**/screens/**/*.{ts,tsx}` cannot import repositories or `@database/*`.
- **Strict Typing:** `@typescript-eslint/no-explicit-any` is an error across `src/` and `tests/`.

### 1.4 Navigation & Layout Architecture

- **Root Provider Stack (`src/app/App.tsx`):**
  `SafeAreaProvider` → `ThemeProvider (initialMode="system")` → `ErrorBoundary` → `DatabaseProvider` → `RootNavigator`.
- **Root Stack (`src/navigation/RootNavigator.tsx`):**
  `NavigationContainer` → `StatusBar` → `BottomSheetPortalProvider (disabled={isLocked})` → `NativeStackNavigator` (38 routes) → sibling `<AppLockScreen visible={isLocked} />` overlay (`zIndex: 9999`, `elevation: 9999`).
- **5-Tab Shell (`src/navigation/WorkspaceShellScreen.tsx`):**
  Single stack route hosting a state-switched view (`Home | Transactions | Calendar | Analysis | More`) with custom `BottomTabBar`, inline `More` hub (14 module links), schedule catch-up confirmation modal, and Android `BackHandler` precedence (Tab → Home → Exit).
- **Spec vs. Source Alignment:** All `45` design spec IDs (`SCR-001`–`SCR-045`) are accounted for across `42` screen files plus inline `More` hub (`SCR-033`), `FilterTransactionsSheet` (`SCR-012`), and boot `LoadingScreen` (`SCR-001`). *(Minor copy observation: `WorkspaceShellScreen.tsx:235` says `"Drive sync"` in the `More` hub subtitle — should say `"Drive backup & restore"` per `OD-010`, to be cleaned up during UI migration.)*

### 1.5 Reviewed Specification Documents

- [UI_UX_MASTER_SPECIFICATION.md](../02-product-design/UI_UX_MASTER_SPECIFICATION.md)
- [SCREEN_SPECIFICATIONS.md](../02-product-design/SCREEN_SPECIFICATIONS.md)
- [UI_COMPONENT_CATALOG.md](../02-product-design/UI_COMPONENT_CATALOG.md)
- [DESIGN_TOKENS.md](../02-product-design/DESIGN_TOKENS.md)
- [THEME_SPECIFICATION.md](../02-product-design/THEME_SPECIFICATION.md)
- [NAVIGATION_INTERACTION_FLOWS.md](../02-product-design/NAVIGATION_INTERACTION_FLOWS.md)

---

## 2. Existing UI Component Inventory

### 2.1 Shared Components (`src/shared/components/` — 36 Exported Primitives)

| Component | Lines | Consumer Files | Category |
|---|---:|---:|---|
| `AppButton.tsx` | 172 | 53 | Action Control |
| `IconButton.tsx` | 107 | 15 | Action Control |
| `FloatingActionButton.tsx` | 69 | 12 | Action Control |
| `AppIcon.tsx` | 504 | 46 | Iconography (custom SVG map) |
| `AppInput.tsx` | 172 | 26 | Form Input |
| `AmountInput.tsx` | 137 | 13 | Financial Form Input |
| `SearchField.tsx` | 96 | 3 | Form Input |
| `DatePickerField.tsx` | 99 | 14 | Picker |
| `TimePickerField.tsx` | 248 | 4 | Picker |
| `SelectDropdown.tsx` | 132 | 5 | Picker |
| `CurrencyPickerSheet.tsx` | 164 | 3 | Financial Picker Sheet |
| `AppSwitch.tsx` | 113 | 15 | Toggle Control |
| `SegmentedControl.tsx` | 84 | 23 | Navigation / Tabs |
| `FilterChipGroup.tsx` | 70 | 12 | Filtering / Chips |
| `BottomSheetModal.tsx` | 366 | 24 | Overlay / Portal |
| `ConfirmationModal.tsx` | 216 | 20 | Overlay / Dialog |
| `FxRateDetailSheet.tsx` | 184 | 3 | Financial Overlay Sheet |
| `FxConversionBanner.tsx` | 185 | 13 | Financial Feedback |
| `MetricCard.tsx` | 89 | 9 | Financial Display |
| `ListCard.tsx` | 40 | 44 | Container / Card |
| `TransactionRow.tsx` | 144 | 7 | Financial List Row |
| `ReportChartCard.tsx` | 65 | 3 | Chart Wrapper |
| `KeyValueRow.tsx` | 58 | 25 | Data Display |
| `SettingsRow.tsx` | 159 | 5 | List Row |
| `StatusPill.tsx` | 92 | 39 | Status Badge |
| `ProgressBar.tsx` | 82 | 9 | Feedback / Progress |
| `EmptyState.tsx` | 93 | 33 | Feedback / State |
| `StateBanner.tsx` | 135 | 56 | Feedback / Alert |
| `UndoSnackbar.tsx` | 102 | 4 | Feedback / Snackbar |
| `LoadingScreen.tsx` | 77 | 1 | Boot Feedback |
| `ErrorBoundary.tsx` | 59 | 1 | Resilience |
| `BottomTabBar.tsx` | 114 | 1 | Navigation Chrome |
| `PageSurface.tsx` | 126 | 40 | Layout Surface |
| `SectionHeader.tsx` | 95 | 29 | Layout Header |
| `GradientHeader.tsx` | 172 | 41 | Brand Chrome |
| `GradientSurface.tsx` | 39 | 8 | Brand Surface |

### 2.2 Feature-Level Components (`src/features/*/components/` — 26 Files)

| Module | Components (Lines) |
|---|---|
| `accounts` | `AccountCard.tsx` (189), `AccountSelectorField.tsx` (200), `BalanceAdjustmentSheet.tsx` (285) |
| `analytics` | `DeterministicInsightsSection.tsx` (65), `DonutChartCard.tsx` (210), `ExportOptionsSheet.tsx` (150), `GroupedBarChartCard.tsx` (160), `TrendLineChartCard.tsx` (132) |
| `attachments` | `AttachmentFullscreenModal.tsx` (310), `TransactionAttachmentsCard.tsx` (200) |
| `budgets` | `BudgetProgressCard.tsx` (236) |
| `calendar` | `CalendarMonthGrid.tsx` (148) |
| `categories` | `CategorySelectorSheet.tsx` (252) |
| `contacts` | `AddContactSheet.tsx` (177) |
| `debts` | `AddDebtSheet.tsx` (335), `RecordRepaymentSheet.tsx` (272) |
| `fx` | `FxRatesManagerModal.tsx` (345), `ManualFxRateSheet.tsx` (242) |
| `goals` | `CreateGoalSheet.tsx` (293), `GoalDetailsSheet.tsx` (380) |
| `subscriptions` | `AddEditSubscriptionSheet.tsx` (373), `SubscriptionDetailSheet.tsx` (203) |
| `tags` | `TagSelectorSheet.tsx` (181) |
| `transactions` | `FilterTransactionsSheet.tsx` (413), `RecordRefundSheet.tsx` (341), `SplitExpenseEditor.tsx` (332) |

### 2.3 Hardcoded Color Hygiene

Scan across `src/features/**/*.tsx` found only **5 files** with a hex literal (1 occurrence each):
- `src/features/accounts/screens/AddEditAccountScreen.tsx`
- `src/features/categories/screens/AddEditCategoryScreen.tsx`
- `src/features/goals/components/CreateGoalSheet.tsx`
- `src/features/security/screens/AppLockScreen.tsx` (`#FFFFFF` emblem pill backdrop — intentional per `OD-004` dark-mode legibility)
- `src/features/tags/screens/TagsScreen.tsx`

---

## 3. Existing Design-System Inventory & Mapping to HeroUI Native

### 3.1 Token Engine (`src/theme/`)

- `src/theme/tokens.ts` (487 lines): Builds `FinzeraDesignTokens` dynamically from 4 user-controlled dimensions:
  1. `mode`: `'light' | 'dark' | 'system'`
  2. `accentPreset`: `'violet'` (default), `'indigo'`, `'royalPurple'`, `'teal'`, `'emerald'`
  3. `density`: `'comfortable'` | `'compact'`
  4. `fontScale`: `'small'` (`0.9x`) | `'default'` (`1.0x`) | `'large'` (`1.15x`)
- `src/theme/theme.ts` (173 lines): `ThemeProvider` + `useAppTheme()`, listening to `Appearance.addChangeListener`.
- `src/theme/gradients.ts` (42 lines): `getGradientConfig()` presets (`header`, `accent`, `subtleSurface`) consumed by `expo-linear-gradient`.

### 3.2 Light & Dark Theme Token Mapping (Finzera ↔ HeroUI Native / Uniwind)

HeroUI Native uses Tailwind CSS v4 CSS custom properties via Uniwind (`@layer theme { @variant light { ... } @variant dark { ... } }`), pairing base variables with `-foreground` text variables. Finzera's Violet/Purple identity (`OD-003`) and financial semantics must be mapped verbatim:

| Finzera Token | Light Value | Dark Value | HeroUI Native / Custom CSS Variable |
|---|---|---|---|
| `background` | `#F6F4FC` | `#0B0F1A` | `--background` |
| `textPrimary` | `#1E1B4B` | `#F8FAFC` | `--foreground` |
| `surface` / `card` | `#FFFFFF` | `#141926` | `--surface` |
| `surfaceElevated` | `#F8F7FC` | `#1A2133` | `--surface-secondary` (or custom `--surface-elevated`) |
| `surfaceAlt` | `#EFEBFB` | `#1E2538` | `--default` / `--surface-tertiary` |
| `surfacePressed` | `#EDE9FE` | `#28304A` | Custom `--surface-pressed` |
| `surfaceTint` | `#F3EFFD` | `#211B3A` | Custom `--surface-tint` |
| `inputBackground` | `#F8F7FC` | `#1B2234` | `--field-background` (custom alias if needed) |
| `navigationBackground` | `#FFFFFF` | `#121724` | Custom `--nav-background` |
| `overlayScrim` | `rgba(30,27,75,0.48)` | `rgba(2,6,23,0.76)` | `--overlay` / custom `--overlay-scrim` |
| `primary` (Violet default) | `#6D28D9` | `#8B5CF6` | `--accent` *(must override HeroUI default blue!)* |
| `primaryPressed` | `#5B21B6` | `#7C3AED` | Custom `--accent-pressed` |
| `primaryText` | `#FFFFFF` | `#FFFFFF` | `--accent-foreground` *(verify WCAG AA contrast for `#8B5CF6` vs `#FFFFFF` — note dark mode `#8B5CF6` on white is ~4.2:1; retain spec contrast check)* |
| `primarySoft` | `#EDE9FE` | `rgba(139,92,246,0.22)` | `--accent-soft` |
| `secondary` / `secondaryText` | `#EDE9FE` / `#5B21B6` | `#232B42` / `#DDD6FE` | Custom `--secondary` / `--secondary-foreground` |
| `textSecondary` | `#47456E` | `#CBD5E1` | Custom `--foreground-secondary` |
| `textMuted` | `#625E84` | `#94A3B8` | `--muted` |
| `textDisabled` / `disabledBg` | `#938FB0` / `#E5E0F6` | `#64748B` / `#1E293B` | Custom `--disabled-foreground` / `--disabled` |
| `border` | `#E5E0F6` | `#27314A` | `--border` |
| `divider` | `#ECE8F8` | `#20283D` | `--separator` |
| `borderFocus` | `#6D28D9` | `#A78BFA` | `--focus` |
| `success` / `successBg` | `#15803D` / `#DCFCE7` | `#4ADE80` / `rgba(20,83,45,0.45)` | `--success` / `--success-soft` *(custom)* |
| `warning` / `warningBg` | `#9A4E04` / `#FEF3C7` | `#FBBF24` / `rgba(120,53,15,0.45)` | `--warning` / `--warning-soft` *(custom)* |
| `error` / `errorBg` | `#B91C1C` / `#FEE2E2` | `#F87171` / `rgba(127,29,29,0.45)` | `--danger` / `--danger-soft` *(custom)* |
| `income` / `incomeBg` | `#15803D` / `#DCFCE7` | `#4ADE80` / `rgba(20,83,45,0.45)` | **Custom `@theme inline`:** `--color-income`, `--color-income-soft` |
| `expense` / `expenseBg` | `#B91C1C` / `#FEE2E2` | `#F87171` / `rgba(127,29,29,0.45)` | **Custom `@theme inline`:** `--color-expense`, `--color-expense-soft` |
| `transfer` / `transferBg` | `#2563EB` / `#E0E7FF` | `#60A5FA` / `rgba(30,58,138,0.45)` | **Custom `@theme inline`:** `--color-transfer`, `--color-transfer-soft` |
| `info` / `infoBg` | `#2563EB` / `#E0E7FF` | `#60A5FA` / `rgba(30,58,138,0.45)` | **Custom `@theme inline`:** `--color-info`, `--color-info-soft` |
| `channels.{bank,wallet,card,cash}` | See `tokens.ts` | See `tokens.ts` | **Custom `@theme inline`:** `--color-channel-*` |
| `primaryGradient` (3-stop) | `['#4C1D95','#6D28D9','#7C3AED']` | `['#3B1675','#5B21B6','#7C3AED']` | Keep in `src/theme/gradients.ts` (`expo-linear-gradient`) |

### 3.3 Dynamic Accent Presets, Density & Typography Gaps

1. **Accent Presets (`5` presets):** HeroUI Native + Uniwind support `extraThemes` in `withUniwindConfig` (`light`, `dark`, plus custom theme variants like `violet-light`, `indigo-dark`, etc.) or dynamic inline token props. Recommend keeping `tokens.ts` as the single source of truth and generating/declaring the 5 × 2 = 10 theme variants (or using inline accent color overrides for active primary elements) in Phase 01 — **verify bundle impact and `Uniwind.setTheme()` support for 10 variants before locking in**.
2. **Typography & Tabular Numerals:**
   - HeroUI Native uses Tailwind text sizes (`12, 14, 16, 18, 20, 24, 30`). Finzera uses finer steps: `displayHero` (`30`), `headingXl` (`22`), `headingLg` (`18`), `headingMd` (`16`), `bodyLg` (`15`), `bodyMd` (`14`), `labelMd` (`13`), `captionSm` (`12`), `overlineXs` (`11`), `button` (`15`), `amountLg` (`20`), `amountMd` (`15`), `amountSm` (`12`).
   - Finzera applies a user-selectable font multiplier (`0.9x` / `1.0x` / `1.15x`) in `tokens.ts`, which static Tailwind classes (`text-sm`, `text-base`) do **not** automatically multiply. Keep `tokens.typography.*` for scaled text (especially monetary values).
   - **Mandatory Financial Rule:** Every currency amount must retain `fontVariant: ['tabular-nums']` (RN style or Tailwind `tabular-nums` verified on Android Hermes/Uniwind).
3. **Spacing & Density:**
   - Finzera defines `comfortable` (`md=16, sm=8, lg=24`) vs `compact` (`md=12, sm=6, lg=20`) dynamically. Standard Tailwind spacing classes (`p-4`, `gap-3`) are static — either map via custom CSS variables updated per density mode or keep `tokens.spacing.*` inside layout wrappers (`PageSurface`, `ListCard`, `SectionHeader`).
4. **Radius:**
   - Finzera: `xs=4, sm=8, md=12, lg=16, xl=20, modal=24, pill=999`. HeroUI Native defaults differ slightly — configure `--radius` / custom radius variables in `global.css` to match `DESIGN_TOKENS.md`.
5. **Contrast Note (Dark Mode):**
   - `FinzeraDarkTokens.colors.primary` is `#8B5CF6` with `primaryText: '#FFFFFF'` (contrast ratio ~4.2:1 on solid buttons). Phase 01 should verify contrast on HeroUI `Button` labels and consider `#7C3AED` (~5.7:1 with white) or dark text only if approved by user; do **not** change branding silently.

---

## 4. HeroUI Native Compatibility Report

### 4.1 Package & Peer Dependency Matrix

Verified against `npm view` (2026-12-31) and `node_modules/expo/bundledNativeModules.json` for **Expo SDK `55.0.32`**:

| Package | Finzera Current | Expo 55 Bundled | `heroui-native@1.1.2` Peer | npm Latest | Compatibility Verdict |
|---|---|---|---|---|---|
| `react` | `19.2.0` | — | `>=19.0.0` | — | **Compatible (keep)** |
| `react-native` | `0.83.10` | — | `>=0.81.0` | — | **Compatible (keep)** |
| `react-native-screens` | `~4.23.0` | `~4.23.0` | `>=4` *(optional)* | — | **Compatible (keep)** |
| `react-native-safe-area-context` | `~5.6.2` | `~5.6.2` | `^5.6.0` | — | **Compatible (keep)** |
| `react-native-svg` | `15.15.3` | `15.15.3` | `^15.12.1` | — | **Compatible (keep)** |
| `react-native-reanimated` | *Not installed* | **`4.2.1`** | `^4.1.1` | *(doc cites ~4.9.0)* | **Pin `4.2.1`** (requires `worklets >=0.7.0`) |
| `react-native-worklets` | *Not installed* | **`0.7.4`** | `>=0.5.1` | *(doc cites ~0.15.0)* | **Pin `0.7.4`** (Expo 55 matched) |
| `react-native-gesture-handler` | *Not installed* | **`~2.30.0`** | `^2.28.0 \|\| ^3.0.0` | — | **Pin `~2.30.0`** (Expo 55 matched) |
| `expo-blur` | *Not installed* | **`~55.0.18`** | `>=14.0.0` *(optional)* | — | **Optional — pin `~55.0.18` if installed** |
| `@lodev09/react-native-true-sheet` | *Not installed* | — | `^4.1.0` *(optional)* | `4.3.0` | **OPTIONAL — Recommend DEFER / DO NOT INSTALL** (see §4.3 & §6) |
| `heroui-native` | *Not installed* | — | — | `1.1.2` | **Install `heroui-native@1.1.2`** *(or `1.0.11` if avoiding TrueSheet API churn — verify changelog in Phase 01)* |
| `uniwind` | *Not installed* | — | Required runtime CSS engine | `1.14.1` | **Compatible** (`react >=19`, `rn >=0.81`, `>=1.13.0` required for `@layer components`) |
| `tailwindcss` | *Not installed* | — | `>=4` (peer of `uniwind`) | `4.3.5` | **Compatible** (devDependency or dependency as required by Uniwind) |
| `tailwind-variants` | *Not installed* | — | `^3.2.2 \|\| ^4.0.2` | `4.2.2` | **Compatible** |
| `tailwind-merge` | *Not installed* | — | `^3.4.0` | `3.7.3` | **Compatible** |

> [!IMPORTANT]
> **Do NOT follow the HeroUI web quick-start verbatim for Reanimated/Worklets.** Online docs show `react-native-reanimated@~4.9.0` and `react-native-worklets@~0.15.0` targeting React Native `0.87–0.89`. Installing those on Finzera (`react-native@0.83.10`, Expo `55.0.32`) will cause native C++/JSI compilation failures. Always use `npx expo install` / Expo 55 bundled versions (`4.2.1` / `0.7.4` / `~2.30.0`).

### 4.2 Babel, Metro & CSS Configuration Requirements

Currently Finzera has **none** of these files. Phase 01 would need to add:
1. **`babel.config.js`:** Uses `babel-preset-expo` and `react-native-worklets/plugin` (**NOT** legacy `react-native-reanimated/plugin`, which was split out in Reanimated 4).
2. **`metro.config.js`:** Wraps `getDefaultConfig(__dirname)` with `withUniwindConfig(config, { cssEntryFile: './src/global.css' })` from `uniwind/metro`.
3. **`src/global.css`:** Imports:
   ```css
   @import 'tailwindcss';
   @import 'uniwind';
   @import 'heroui-native/styles';
   ```
   plus Finzera `@layer theme` and `@theme inline` custom variable mappings.
4. **Root Entry (`src/app/App.tsx`):**
   - Import `'../global.css'` at the top of the root entry.
   - Wrap the tree in `<GestureHandlerRootView style={{ flex: 1 }}>` (outside `SafeAreaProvider` or right inside it).
   - Wrap in `<HeroUINativeProvider>` inside `ThemeProvider` (check z-index / portal interaction with `AppLockScreen` — `AppLockScreen` must remain outside or above all HeroUI portals!).

### 4.3 `@lodev09/react-native-true-sheet` Analysis

- `heroui-native@1.1.2` declares `@lodev09/react-native-true-sheet@^4.1.0` as an **optional** peer dependency (`peerDependenciesMeta.optional: true`).
- `TrueSheet@4.3.0` peers include `react-native >=0.82.0`, `react-native-worklets >=0.5.0`, `react-native-reanimated >=4.1.0`, `@react-navigation/native >=7.3.0` (Finzera has `7.5.2`), and optional `expo-router >=57.0.0` (Finzera does not use Expo Router).
- **Why Deferring `TrueSheet` Is Safer:**
  - It adds an extra native Android library requiring a full native rebuild and risking New Architecture / Fabric conflicts with existing SQLCipher, `react-native-quick-crypto`, and `react-native-nitro-modules` builds.
  - Its Android native `BottomSheetDialog` renders in a separate Android `Window` layer — which can appear **over** `AppLockScreen` and bypass Activity `FLAG_SECURE`.
  - Finzera's existing `BottomSheetModal` (366 lines, 24 consumers) already integrates with `BottomSheetPortalProvider disabled={isLocked}`, `useKeyboardOverlap`, Android `BackHandler`, and all 11 `.test.tsx` suites.

### 4.4 Native Build & Expo Config Plugin Implications

- **Clean Prebuild Mandatory:** Adding `react-native-reanimated`, `react-native-worklets`, `react-native-gesture-handler` (and optionally `expo-blur`) requires running `npx expo prebuild --platform android --clean` + full Gradle rebuild (NOT compatible with Expo Go, which Finzera already doesn't use due to SQLCipher / QuickCrypto / custom plugins).
- **Config Plugin Safety:**
  - `plugins/withSqlCipherOpenSsl.js` — appends Gradle `finzeraOpensslPackage` block; unaffected by UI libs.
  - `plugins/withFlagSecure.js` — hooks `PackageList(this).packages.apply {` in Kotlin `MainApplication.kt`; unaffected, **but must re-verify `npx expo prebuild --platform android --clean` keeps both `withFlagSecure` and `withGoogleDriveAuth` markers intact**.
  - `plugins/withGoogleDriveAuth.js` — adds `play-services-auth:21.3.0` and registers `GoogleDriveAuthPackage()`; unaffected.
  - Existing `tests/unit/plugins/ConfigPlugins.test.ts` must continue to pass.
- **APK Size & Build Time:** Reanimated 4 + Worklets + RNGH add C++ native libraries across all ABIs (`armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64`), increasing clean Gradle build time and APK size. Hermes remains enabled.

---

## 5. Component Mapping Matrix

> **Adapter Strategy:** Preserve the existing TypeScript prop interfaces of `src/shared/components/*` so all 42 screens and 26 feature components keep compiling cleanly during phased rollout, migrating internals to HeroUI Native behind those stable facades.

### 5.1 Shared Components (`src/shared/components/`)

| Finzera Component | HeroUI Native Target | Strategy | Risk | Notes |
|---|---|---|---|---|
| `AppButton` | `Button` (`Button.Label`) | **Adopt (wrapped)** | Low | Map `primary`, `secondary`, `outline`, `destructive`, `ghost`, `tertiary`, `loading`, `leftIcon`/`rightIcon`, `48dp` min touch target, `accessibilityState`. |
| `IconButton` | `Button isIconOnly` | **Adopt (wrapped)** | Low | Enforce `48x48dp` hit target + mandatory `accessibilityLabel` + unread dot badge support. |
| `AppInput` | `TextField` / `Input` / `TextArea` | **Adopt (wrapped)** | Medium | Preserve label, required `*`, inline error alert, `helperText`, password eye toggle, `editable`, adornments. Test keyboard behavior on Android edge-to-edge. |
| `AppSwitch` | `Switch` | **Adopt (wrapped)** | Low | Keep row wrapper with label + description (`56dp` min height, `accessibilityRole="switch"`). |
| `StatusPill` | `Chip` | **Adopt (wrapped)** | Low | Preserve `success/warning/danger/info/neutral` soft fills, borders, `prefixSymbol`, and `iconName` (`NFR-ACC` non-color pairing). |
| `FilterChipGroup` | `Chip` | **Adopt (wrapped)** | Low | Preserve multi-select & removable `×` chip states and `48dp` touch wrapper. |
| `SegmentedControl` | `Tabs` | **Adopt (wrapped)** | Medium | Verify `Tabs` works cleanly in controlled mode (`value`/`onChange`) with 2–4 equal-width segments and `tab` accessibility role. |
| `SelectDropdown` | `Select` *(or custom sheet)* | **Partial / Evaluate** | Medium | Check whether HeroUI `Select` bottom-sheet mode requires `TrueSheet`; if so, keep `BottomSheetModal` list backed by HeroUI `ListGroup` items. |
| `ListCard` | `Card` / `Surface` | **Adopt (wrapped)** | Low | Preserve Finzera elevation, 1dp border, dark-mode contrast, and radius tokens (`16dp`). |
| `SettingsRow` | `ListGroup.Item` | **Adopt (wrapped)** | Low | Use `ListGroup.Item` prefix/content/suffix layout with leading icon badge & chevron. |
| `KeyValueRow` | `ListGroup.Item` (or custom) | **Keep Custom / Light Adopt** | Low | Simple 58-line row; optional visual alignment with `ListGroup` tokens. |
| `ConfirmationModal` | `Dialog` *(with caution)* | **Evaluate / Keep Custom Portal** | **High** | Preserve checkbox guard, `bulletWarnings`, `BackHandler` priority, and verify `FLAG_SECURE` + `AppLockScreen` interaction! |
| `BottomSheetModal` | `BottomSheet` *(requires `TrueSheet`)* | **Keep Custom** | **High** | Keep `BottomSheetPortalProvider disabled={isLocked}` + `useKeyboardOverlap` + `BackHandler`. Restyle shell with Finzera/HeroUI tokens. Do **not** switch to `TrueSheet` until security/window behavior is verified. |
| `ProgressBar` | Custom *(or HeroUI if added)* | **Keep Custom** | Low | Determinate `0–100%` bar for Backup/Restore/Import/Export with `accessibilityValue`. |
| `StateBanner` | `Alert` *(if present)* or Custom | **Keep Custom (restyle)** | Low | 56 consumer files; keep Finzera `accessibilityLiveRegion="polite"` and `info/success/warning/error` tone contract. |
| `UndoSnackbar` | `Toast` *(optional)* or Custom | **Keep Custom** | Low | Policy restricts toasts to reversible undo actions only (`UI_COMPONENT_CATALOG.md`). Do not introduce routine button/tab toasts. |
| `LoadingScreen` | `Spinner` (inside custom screen) | **Partial Adopt** | Low | Reserved strictly for DB boot/unlock (`SCR-001`). Do **not** add `Skeleton` loaders on local SQLite reads (violates Finzera local-first UX policy). |
| `SearchField` | `Input` (inside custom wrapper) | **Partial Adopt** | Low | Built on HeroUI `Input` with clear `×` button and `accessibilityRole="search"`. |
| `AmountInput` | Custom | **Keep Custom** | Low | Domain-critical: minor-unit parsing, currency symbol pill, `tabular-nums`, decimal validation. |
| `DatePickerField` | Custom | **Keep Custom** | Low | Date formatting preferences & range constraints. |
| `TimePickerField` | Custom | **Keep Custom** | Low | `12h` / `24h` adaptive picker storing `HH:mm:ss`. |
| `AppIcon` | Custom (`react-native-svg`) | **Keep Custom** | Low | 504-line self-contained SVG icon map; zero external icon font dependency. |
| `BottomTabBar` | Custom | **Keep Custom** | Low | 5-tab `WorkspaceShell` (`64dp + insets.bottom`), active Violet pill. |
| `FloatingActionButton` | Custom (or `Button isIconOnly`) | **Keep Custom (restyle)** | Low | `56dp` circular FAB positioned above tab bar with keyboard avoidance. |
| `TransactionRow` | Custom | **Keep Custom (restyle)** | Low | Financial semantics (`+`/`-`/`⇄` non-color pairs), dual original + reporting currency, `tabular-nums`. |
| `MetricCard` | Custom (on HeroUI `Card`/`Surface`) | **Partial Adopt** | Low | KPI cards with `tabular-nums`, privacy masking, and semantic tint. |
| `ReportChartCard` | Custom | **Keep Custom** | Low | Header/legend wrapper for SVG charts. |
| `EmptyState` | Custom | **Keep Custom (restyle)** | Low | Uses `AppIcon` + `AppButton`. |
| `ErrorBoundary` | Custom | **Keep Custom** | Low | Class error boundary; must never depend on theme/animation runtime that might itself fail. |
| `PageSurface` | Custom | **Keep Custom** | Low | Handles `overlapHeader`, `safeBottom`, `stickyFooter`, and `useKeyboardOverlap`. |
| `SectionHeader` | Custom | **Keep Custom** | Low | Simple layout header with optional action CTA. |
| `GradientHeader` | Custom (`expo-linear-gradient`) | **Keep Custom** | Low | Finzera brand gradient chrome (`OD-003`). |
| `GradientSurface` | Custom (`expo-linear-gradient`) | **Keep Custom** | Low | Hero Balance / Overall Budget / Splash gradient surfaces. |
| `CurrencyPickerSheet` | Custom (over `BottomSheetModal`) | **Keep Custom** | Low | Searchable ISO-4217 currency selector with minor-unit decimals. |
| `FxConversionBanner` | Custom | **Keep Custom** | Low | Exact/cached/manual/unavailable FX state (`OD-016`). |
| `FxRateDetailSheet` | Custom (over `BottomSheetModal`) | **Keep Custom** | Low | Rate provenance, timestamp, and rounding audit detail. |

### 5.2 Feature Components Requiring Custom Preservation

All **26 feature components** should remain custom domain compositions, automatically inheriting HeroUI Native styling indirectly through `src/shared/components/*`:
- **Charts (`react-native-svg`):** `DonutChartCard`, `GroupedBarChartCard`, `TrendLineChartCard`, `DeterministicInsightsSection`
- **Calendar:** `CalendarMonthGrid` (custom 7-col grid, `week_starts_on`, 4 activity dots)
- **Financial Cards & Editors:** `AccountCard`, `BudgetProgressCard`, `SplitExpenseEditor`, `TransactionAttachmentsCard`
- **Security / Media Overlays:** `AttachmentFullscreenModal`
- **Domain Sheets (all built on `BottomSheetModal`):** `AccountSelectorField`, `BalanceAdjustmentSheet`, `ExportOptionsSheet`, `CategorySelectorSheet`, `AddContactSheet`, `AddDebtSheet`, `RecordRepaymentSheet`, `FxRatesManagerModal`, `ManualFxRateSheet`, `CreateGoalSheet`, `GoalDetailsSheet`, `AddEditSubscriptionSheet`, `SubscriptionDetailSheet`, `TagSelectorSheet`, `FilterTransactionsSheet`, `RecordRefundSheet`.

### 5.3 Missing HeroUI Native Components Requiring Custom Implementations

Finzera needs the following UI patterns not provided as turnkey primitives by HeroUI Native:
- Financial minor-unit `AmountInput` with currency pill & decimal-place guard
- Monthly `CalendarMonthGrid` with multi-dot activity indicators
- Accessible SVG financial charts (`Donut`, `GroupedBar`, `TrendLine`)
- `TransactionRow` (signed amounts, non-color prefixes, dual currency)
- `GradientHeader` / `GradientSurface` (`expo-linear-gradient`)
- `FxConversionBanner` & `FxRateDetailSheet`
- `SplitExpenseEditor` (exact-sum validation against parent transaction)
- Determinate `ProgressBar` (for Backup/Restore/Import/Export)
- Custom PIN numeric keypad (`AppLockScreen` & `OnboardingPinSetupScreen`)
- `BottomSheetModal` with App-Lock-safe portal suppression

---

## 6. Security & Financial Integrity Audit

### 6.1 Sensitive Screens & Components

- **App Lock & Biometrics:**
  - `src/features/security/screens/AppLockScreen.tsx` (`SCR-006`) — `useFlagSecureScreen('app-lock', visible)`, custom numeric keypad, `BiometricAuthService`, PBKDF2 unlock, `"Forgot PIN?"` sheet + `"Erase Local Data"` confirmation (`DELETE` input overlay).
  - `src/features/security/screens/SecurityAndPrivacyScreen.tsx` (`SCR-042`) — toggles `flagSecureEnabled`, `biometricEnabled`, `hideBalances`, `autoLockSeconds`.
  - `src/features/security/screens/SecurityActivityLogScreen.tsx` (`SCR-045`) — audit log.
  - `src/features/onboarding/screens/OnboardingPinSetupScreen.tsx` (`SCR-004`) & `OnboardingBiometricScreen.tsx` (`SCR-005`).
- **Balance Masking (`usePrivacyMask` / `MASKED_AMOUNT_PLACEHOLDER`):**
  - Enforced across **31 feature `.tsx` files** (including `HomeScreen`, `TransactionsListScreen`, `AccountsOverviewScreen`, `AccountDetailsScreen`, `AccountSelectorField`, `BalanceAdjustmentSheet`, `BudgetsOverviewScreen`, `BudgetDetailsScreen`, `BudgetProgressCard`, `CalendarScreen`, `DayViewScreen`, `DebtsAndContactsScreen`, `DebtDetailsScreen`, `RecordRepaymentSheet`, `ContactDetailsScreen`, `SavingsGoalsScreen`, `GoalDetailsSheet`, `SubscriptionsScreen`, `AnalysisScreen`, `DetailedReportsScreen`, `NetWorthScreen`, `ScheduledTransactionsScreen`, `RecordRefundSheet`, `CustomDateViewScreen`, `TransactionDetailsScreen`, `ImportExportScreen`, `ReceiptsVaultScreen`, `NotificationsScreen`, `ExportOptionsSheet`, `SettingsScreen`, `SecurityAndPrivacyScreen`).
  - Temporary in-session unhide override (`hideBalancesSessionOverride`) is **automatically cleared on `setLocked(true)`** in `SessionStore.ts`.
  - OS lockscreen notification bodies remain masked whenever persisted `hideBalances === true`.
- **Android `FLAG_SECURE` (`withFlagSecure.js` & `FlagSecureService.ts`):**
  - Controlled by `syncFlagSecurePreference()` in `DatabaseProvider.tsx`, `RootNavigator.tsx`, `container.ts`, `AppLockScreen.tsx`, and `SecurityAndSettingsUseCases.ts`.
  - **Window Inheritance Risk:** Native `Modal`, HeroUI `Dialog`, and `@lodev09/react-native-true-sheet` `BottomSheetDialog` open separate Android `Window` instances that do **not** automatically inherit `currentActivity.window`'s `FLAG_SECURE` flag. Any replacement of `BottomSheetModal` or `ConfirmationModal` with a native window component **must** be tested on a real Android device/emulator with screenshot & Recents-preview capture enabled to verify protection is not weakened.
- **Native Overlay Layering Risk (`AppLockScreen`):**
  - Currently `<AppLockScreen visible={isLocked} />` sits as a sibling `View` (`zIndex: 9999`) next to `<BottomSheetPortalProvider disabled={isLocked}>`. When the app locks, all portal sheets disappear instantly.
  - Any HeroUI Native portal (`HeroUINativeProvider` / `Dialog` / `Popover` / `Toast`) placed **above** `AppLockScreen` in the tree could visually obscure the lock screen or leak sensitive UI state while locked. **Fix:** Mount `AppLockScreen` **outside / after** `HeroUINativeProvider`'s portal root (or wrap `HeroUINativeProvider`'s overlays with `disabled={isLocked}` gating / explicit dismiss on lock).

### 6.2 Confirmation of Financial & Database Isolation

UI migration to HeroUI Native **does NOT require any changes** to:
- `src/core/domain/` (`MoneyMinorUnits.ts`, `LocalDate.ts`)
- `src/database/` (SQLCipher schema, migrations `0001`–`0003`, `TransactionManager`, `KeyManager`)
- `src/features/*/domain/` (`AccountPolicy`, `TransactionPolicy`, `BudgetPolicy`, `DebtPolicy`, `FxConversionPolicy`, `NetWorthPolicy`, etc.)
- `src/features/*/repositories/` and `src/features/*/use-cases/`
- `src/infrastructure/` (`QuickCryptoProvider`, `FrankfurterV2Provider`, `BackupSnapshotPort`, `FlagSecureService`, `BiometricAuthService`, `SecureStorageService`)
- `src/core/session/SessionStore.ts` and `usePrivacyMask.ts`

---

## 7. Migration Risks

| # | Risk | Severity | Impact | Mitigation |
|---|---|---|---|---|
| R1 | **Native `BottomSheet`/`Dialog` bypassing `AppLockScreen` & `FLAG_SECURE`** | **Critical** | Sensitive data leaked over lock screen or in Android Recents/screenshots | Keep custom `BottomSheetPortalProvider` gated by `isLocked`; mount `AppLockScreen` above HeroUI portals; verify `FLAG_SECURE` on real Android device before adopting `Dialog`/`TrueSheet`. |
| R2 | **Expo 55 / RN 0.83 vs. HeroUI doc dependency skew** | **High** | Installing `reanimated@~4.9.0` / `worklets@~0.15.0` breaks Android C++ compilation | Pin to Expo 55 bundled versions (`reanimated@4.2.1`, `worklets@0.7.4`, `gesture-handler@~2.30.0`, `expo-blur@~55.0.18`). |
| R3 | **Jest `.test.tsx` suite breakage (11 files)** | **High** | `ts-jest` `node` env cannot parse `heroui-native`, `uniwind`, `reanimated`, or `gesture-handler` | Add Jest module mocks in `jest.config.js` / `tests/helpers/`; keep shared component APIs stable so feature tests keep passing. |
| R4 | **Multi-accent (5), density (2), and fontScale (3) loss** | **Medium** | Regression of existing `Settings` personalization features (`SCR-041`) | Keep `tokens.ts` authoritative for scaled typography, density spacing, gradients, and runtime accent presets; sync `Uniwind.setTheme(resolvedMode)`. |
| R5 | **Dark-mode Violet contrast (`#8B5CF6` + `#FFFFFF`)** | **Medium** | Borderline WCAG contrast (~4.2:1) on primary buttons | Audit contrast in Phase 01 with user approval before adjusting dark primary button fill. |
| R6 | **Native build conflict with SQLCipher / QuickCrypto / Nitro** | **Medium** | Prebuild or Gradle failure on Android | Run clean prebuild (`npx expo prebuild --platform android --clean`) + release/debug assemble early in Phase 01 and verify all 3 custom plugins. |
| R7 | **Reintroducing unwanted Toasts or Skeleton loaders** | **Low** | Violates Finzera's local-first UI policy (`UI_COMPONENT_CATALOG.md`) | Do not adopt HeroUI `Toast` for routine saves or `Skeleton` for local SQLite reads. |
| R8 | **No local `/heroui-native` skill or MCP in this session** | **Low** | Risk of minor API prop drift during implementation | Connect `@heroui/native-mcp@latest` and install skill prior to Phase 01. |

---

## 8. Proposed Dependency Changes (NOT Executed)

### Runtime Dependencies to Add (Phase 01)

```bash
# Pinned to Expo SDK 55 bundled native modules (DO NOT upgrade Expo/RN)
npx expo install react-native-reanimated@4.2.1 react-native-worklets@0.7.4 react-native-gesture-handler@~2.30.0

# Optional blur dependency (only if glass/blur surfaces are used)
npx expo install expo-blur@~55.0.18

# HeroUI Native + Uniwind + Tailwind v4 utilities
npm install heroui-native@1.1.2 uniwind@1.14.1 tailwindcss@4.3.5 tailwind-variants@4.2.2 tailwind-merge@3.7.3
```

### Dependencies Explicitly NOT Recommended Right Now

- `@lodev09/react-native-true-sheet` — **Defer** (optional peer; security/windowing & native build risk; see §4.3 & §6.1).
- `expo` / `react-native` / `react` upgrades — **Prohibited**.
- `@react-navigation/bottom-tabs` — **Not needed** (custom `BottomTabBar` works cleanly).

### New Configuration Files Proposed (Phase 01)

- `babel.config.js` (`babel-preset-expo` + `react-native-worklets/plugin`)
- `metro.config.js` (`withUniwindConfig` pointing to `./src/global.css`)
- `src/global.css` (`@import 'tailwindcss'; @import 'uniwind'; @import 'heroui-native/styles';` + Finzera `@layer theme` / `@theme inline` tokens)

---

## 9. Recommended Migration Sequence & Expected Files Per Phase

| Phase | Goal | Expected Files to Create / Modify |
|---|---|---|
| **Phase 00** *(Current)* | Integration audit & plan approval | `docs/heroui-migration/PHASE-00-AUDIT.md` |
| **Phase 01** | **Infrastructure, Build & Theme Bridge** (no screen edits) | `package.json`, `package-lock.json`, `babel.config.js`, `metro.config.js`, `src/global.css`, `src/app/App.tsx` (add `GestureHandlerRootView` + `HeroUINativeProvider` + CSS import), `src/theme/theme.ts` (sync `Uniwind.setTheme`), `jest.config.js` + `tests/helpers/*` mocks; verify `expo prebuild --clean` + `ConfigPlugins.test.ts` + Android build |
| **Phase 02** | **Core Action, Input & Feedback Primitives** | `src/shared/components/{AppButton,IconButton,AppInput,SearchField,AppSwitch,StatusPill,FilterChipGroup,ListCard,SettingsRow,LoadingScreen}.tsx` + `tests/unit/navigation/workspaceShellAndComponents.test.tsx` |
| **Phase 03** | **Navigation Controls & Overlays Safety Check** | `src/shared/components/{SegmentedControl,SelectDropdown,ConfirmationModal,BottomSheetModal}.tsx` (keep portal safety; test `AppLockScreen` + `FLAG_SECURE` on Android device/emulator) |
| **Phase 04** | **High-Traffic Core Workspace Polish** | `src/navigation/WorkspaceShellScreen.tsx` (fix `"Drive backup & restore"` subtitle), `HomeScreen.tsx`, `TransactionsListScreen.tsx`, `AddEditTransactionScreen.tsx`, `TransactionDetailsScreen.tsx`, `CalendarScreen.tsx`, `AnalysisScreen.tsx` |
| **Phase 05** | **Secondary Modules & Security Screens Audit** | Remaining screens (`accounts`, `budgets`, `categories`, `tags`, `scheduled`, `debts`, `contacts`, `goals`, `subscriptions`, `attachments`, `notifications`, `backup`, `settings`, `onboarding`, `security`, `wealth`) — targeted visual consistency pass & `AppLockScreen` verification |
| **Phase 06** | **Cleanup, Regression & Release Verification** | Full `typecheck`, `lint`, `jest`, Android debug/release build, dark/light/accent/density/font-scale screenshots, `FLAG_SECURE` + `hideBalances` + App Lock device test |

---

## 10. Acceptance Criteria

### Phase 00 Exit Criteria
- [x] Complete Finzera architecture, dependency, plugin, navigation, theme, component, and security inventory documented.
- [x] All 6 required Step 02 design specifications reviewed and mapped.
- [x] HeroUI Native peer compatibility verified against Expo SDK `55.0.32` & RN `0.83.10` without upgrading Expo/RN.
- [x] No source code, configs, or dependencies modified.
- [ ] User approves Phase 00 audit and confirms answers to open decisions below before Phase 01 starts.

### Overall Migration Acceptance Criteria (Phases 01–06)
- [ ] `npm run typecheck`, `npm run lint`, and `npm test` pass with zero regressions (incl. `ConfigPlugins.test.ts`, `privacyMaskingAudit.test.tsx`, `phase09FinancialAndMigrationAudit.test.ts`).
- [ ] `npx expo prebuild --platform android --clean` succeeds and preserves `withSqlCipherOpenSsl`, `withFlagSecure`, and `withGoogleDriveAuth`.
- [ ] Android APK builds and runs with SQLCipher, QuickCrypto, Google Drive Auth, Reanimated 4, Worklets, and RNGH active.
- [ ] Light, Dark, System modes, all 5 Accent Presets, both Layout Densities, and all 3 Font Scale presets work without regression.
- [ ] Violet/Purple brand identity (`OD-003`) and financial semantic colors (`+` green, `-` red, `⇄` blue, `tabular-nums`) preserved identically.
- [ ] `AppLockScreen`, Biometrics, `hideBalances` (incl. lockscreen notification masking & lock-time override clear), and `FLAG_SECURE` verified on Android hardware/emulator — **no modal or sheet can appear above the lock screen or leak into Recents**.
- [ ] Zero changes to financial calculations, SQLite schema/migrations, or domain layer rules.

---

## Open Decisions Needed From You Before Phase 01

1. **Bottom Sheets (`BottomSheetModal`):** Confirm keeping Finzera's custom portal-based `BottomSheetModal` (deferring `@lodev09/react-native-true-sheet`) for Phase 01–03 to protect `AppLockScreen` & `FLAG_SECURE` integrity?
2. **Dialogs (`ConfirmationModal`):** Should we keep the custom `ConfirmationModal` initially, or evaluate HeroUI `Dialog` once Android `FLAG_SECURE` inheritance is verified?
3. **`heroui-native` Version & `expo-blur`:** Install `heroui-native@1.1.2` with Expo 55 pinned peers (and skip `expo-blur` unless blur effects are desired), or include `expo-blur@~55.0.18`?
4. **Dark-mode Primary Button Contrast:** Keep `#8B5CF6` with `#FFFFFF` text verbatim, or adjust dark primary button fill to `#7C3AED` (still Finzera Violet, >= 5.7:1 contrast)?
5. **Skill & MCP Setup:** Do you want to install the `/heroui-native` skill and connect `@heroui/native-mcp@latest` before starting Phase 01?

---

*End of Phase 00 Audit. Waiting for your review and approval before making any changes.*
