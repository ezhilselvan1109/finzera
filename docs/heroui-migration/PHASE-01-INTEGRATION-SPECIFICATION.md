# Finzera — Phase 01: HeroUI Native Compatibility & Integration Specification

> **Status:** Specification Complete — Awaiting User Approval (Zero code, config, or dependency changes made)  
> **Repository:** `https://github.com/ezhilselvan1109/finzera`  
> **Target Branch:** `dev` (`38c6713`)  
> **Prerequisite:** [PHASE-00-AUDIT.md](./PHASE-00-AUDIT.md)  
> **Verification Date:** 2026-12-31  
> **Phase Scope:** Technical compatibility verification, adapter architecture, security analysis, test/build/rollback plans, and Phase 02 readiness specification.

### Evidence Classification Legend
- **`[VERIFIED]`** — Confirmed directly via local repository files, `node_modules`, live `npm view` metadata, or deterministic calculation.
- **`[DOC]`** — Derived from official `heroui.com`, `uniwind.dev`, Expo, or React Native documentation.
- **`[REPO]`** — Specific to Finzera's existing codebase, plugins, tests, or lint boundaries.
- **`[REC]`** — Architectural recommendation or proposed change (not executed).
- **`[UNVERIFIED]`** — Requires Phase 02+ installation, Android native build, or physical-device/emulator verification.

### Tooling Availability Disclosure
- **`/heroui-native` Agent Skill:** Not installed in this session.
- **HeroUI Native MCP Server (`@heroui/native-mcp@latest`):** Not connected in this session.
- No claim is made that either tool was invoked. All HeroUI Native and Uniwind API/dependency checks rely on official docs and live npm registry metadata.

---

## 1. Executive Summary

- **Compatibility Verdict:** **Compatible with constraints** on **Expo `55.0.32` / React Native `0.83.10` / React `19.2.0`** without upgrading Expo or React Native (`[VERIFIED]`).
- **Key Discovery #1 — Babel Plugin Auto-Injection:** Finzera's installed `babel-preset-expo@55.0.25` (lines 315–320) **automatically injects `react-native-worklets/plugin`** whenever `react-native-worklets` is installed (`[VERIFIED]`). Manually adding `'react-native-worklets/plugin'` to `babel.config.js` would **duplicate the worklets transform** and must be avoided.
- **Key Discovery #2 — Contrast Separation for Dark Mode:** `#7C3AED` with `#FFFFFF` button text scores **5.70:1** (passes WCAG AA 4.5:1; beats old `#8B5CF6` at **4.23:1**). However, `#7C3AED` as *text/icon on `#0B0F1A` dark background* scores only **3.36:1**, whereas `#8B5CF6` scores **4.52:1** (`[VERIFIED]`). Therefore, solid primary button fill (`--accent`) and dark-mode accent text/focus should remain distinct tokens.
- **Key Discovery #3 — `HeroUINativeProvider` Portal Layering:** `HeroUINativeProvider` mounts an internal `<PortalHost />` automatically and wraps safe-area listeners (`[DOC]`). Finzera must mount `<AppLockScreen visible={isLocked} />` **outside and after** `<HeroUINativeProvider>` (or pass explicit isolation) and keep custom `BottomSheetModal` and `ConfirmationModal` so no native dialog/portal can bypass App Lock or `FLAG_SECURE`.
- **Key Discovery #4 — `expo-blur` Excluded Cleanly:** `expo-blur` is optional in `heroui-native@1.1.2` (`peerDependenciesMeta.optional: true`). Moreover, HeroUI Native `Dialog.Overlay variant="blur"` is documented as **iOS-only** with fallback to `'default'` on Android (`[DOC]`). Since Finzera is Android-only (`app.json`), excluding `expo-blur` in Phase 02 carries **zero functional loss**.
- **Phase 02 Readiness:** **Ready**, pending user approval of this specification, exact dependency install command, and confirmation of contrast handling for the other 4 non-violet dark accent presets (non-blocking).

---

## 2. Phase 00 Findings Reference & Corrections

Reviewed [PHASE-00-AUDIT.md](./PHASE-00-AUDIT.md) in full. Two minor factual refinements discovered during Phase 01 independent verification:

1. **Feature directory count:** Finzera has **21** directories under `src/features/` (20 directories with screens + `fx/` with 0 screens and 2 components), not 20 (`[VERIFIED]`). Exact `@shared/components` consumer count remains confirmed at **71 files** (`app`: 2, `navigation`: 2, `features/*`: 67) (`[VERIFIED]`).
2. **Babel plugin guidance:** Phase 00 listed adding `react-native-worklets/plugin` inside `babel.config.js`. Phase 01 inspection of `node_modules/babel-preset-expo` proved `babel-preset-expo@55.0.25` auto-injects it (`[VERIFIED]`). Phase 01 supersedes that snippet (§7.1).

All other Phase 00 findings (Expo/RN versions, 36 shared primitives, 26 feature components, 42 screen files, 3 CNG plugins, 11 `.test.tsx` suites, custom `BottomSheetPortalProvider` lock gating, `FLAG_SECURE` window caveat) remain independently confirmed.

---

## 3. Approved Architectural Decisions (Locked)

| Area | Locked Decision |
|---|---|
| **Runtime** | Keep Expo `55.0.32`, React Native `0.83.10`, React `19.2.0`. No Expo/RN upgrades. No RN `0.87–0.89` packages. |
| **Core UI Libs** | Target `heroui-native@1.1.2`, `uniwind@1.14.1`, `tailwindcss@4.3.5`, `tailwind-variants@4.2.2`, `tailwind-merge@3.7.3`. |
| **Native Pins** | `react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, `react-native-gesture-handler@~2.30.0`, keep existing `react-native-safe-area-context@~5.6.2` and `react-native-svg@15.15.3`. |
| **Excluded Optionals** | Exclude `expo-blur@~55.0.18` (optional, iOS-only dialog blur) and `@lodev09/react-native-true-sheet` (optional, Android window/security risk). |
| **Modals & Overlays** | Keep Finzera's custom `BottomSheetModal` and `ConfirmationModal` for Phase 02 & Phase 03. Do not replace with HeroUI `Dialog` or `BottomSheet`. |
| **Theme Source of Truth** | `src/theme/tokens.ts` stays authoritative. Uniwind/HeroUI variables are presentation adapters. Preserve all 5 accent presets, 2 densities, 3 font scales, gradients, typography scaling, `tabular-nums`, Violet/Purple brand (`OD-003`), and financial semantic colors (`Income` green, `Expense` red, `Transfer` blue). |
| **Dark Primary Button** | Target `#7C3AED` background with `#FFFFFF` text (**5.70:1** WCAG AA verified). |
| **Domain & Security** | Zero changes to financial math, SQLCipher, migrations, repositories, business rules, backup/restore crypto, Biometrics, SecureStore, App Lock, `FLAG_SECURE`, privacy masking, or ESLint boundaries. |

---

## 4. Dependency Compatibility Matrix (Task 01)

All metadata verified directly via `npm view <pkg>@<ver>` on **2026-12-31** and cross-checked against `node_modules/expo/bundledNativeModules.json` and Finzera's `package.json`:

| Package | Target Version | Req / Opt | Exists (Last Modified) | Peer Dependencies | React / RN / Expo Fit | Native Module / Conflicts | Risk | Evidence |
|---|---|---|---|---|---|---|---|---|
| `heroui-native` | `1.1.2` | **Required** | Yes (`2026-12-07`) | `react >=19.0.0`, `rn >=0.81.0`, `reanimated ^4.1.1`, `worklets >=0.5.1`, `gesture-handler ^2.28.0 \|\| ^3.0.0`, `safe-area-context ^5.6.0`, `svg ^15.12.1`, `tailwind-merge ^3.4.0`, `tailwind-variants ^3.2.2 \|\| ^4.0.2`; optional: `expo-blur >=14.0.0`, `rn-screens >=4`, `true-sheet ^4.1.0` | React `19.2.0` OK, RN `0.83.10` OK, Expo 55 OK via pinned peers | JS/TS + relies on Reanimated/Worklets/RNGH native modules. No conflicts with SQLCipher/QuickCrypto/Nitro declared. | Medium | `[VERIFIED]` |
| `uniwind` | `1.14.1` | **Required** | Yes (`2026-12-14`) | `react >=19.0.0`, `rn >=0.81.0`, `tailwindcss >=4`, `metro *`, `metro-cache *`; optional: `@expo/metro-config *`, `metro-transform-worker *` | React `19.2.0` OK, RN `0.83.10` OK, `metro@0.83.8` OK, `@expo/metro-config@55.0.27` OK | Deps: `culori@4.0.2`, `lightningcss@1.30.1`, `@tailwindcss/node@4.3.3`, `@tailwindcss/oxide@4.3.3` (native Rust binding on dev host — verify Windows x64 install in Phase 02). | Medium | `[VERIFIED]` |
| `tailwindcss` | `4.3.5` | **Required** (peer of `uniwind`) | Yes (`2026-12-09`) | None | Pure CSS/build-time tool; OK | Note `uniwind@1.14.1` bundles `@tailwindcss/node@4.3.3` & `@tailwindcss/oxide@4.3.3`; verify zero mismatch with `tailwindcss@4.3.5` during Phase 02 bundling (`[UNVERIFIED]`). | Low | `[VERIFIED]` |
| `tailwind-variants` | `4.2.2` | **Required** (peer of `heroui-native`) | Yes (`2026-12-28`) | `node >=16.9.x` | Pure JS; OK | None | Low | `[VERIFIED]` |
| `tailwind-merge` | `3.7.3` | **Required** (peer of `heroui-native`) | Yes (`2026-12-02`) | None | Pure JS; OK | None | Low | `[VERIFIED]` |
| `react-native-reanimated` | `4.2.1` | **Required** | Yes (`2026-12-23`) | `react *`, `rn *`, `react-native-worklets >=0.7.0` | **Exact Expo 55 bundled version** (`4.2.1`); RN `0.83.10` New Arch enabled | C++ native module (Fabric/JSI). Adds `react-native-is-edge-to-edge@1.2.1` (note `edgeToEdgeEnabled: true` already active in `gradle.properties`). Must test Gradle build alongside Nitro/QuickCrypto. | **High** (native build) | `[VERIFIED]` |
| `react-native-worklets` | `0.7.4` | **Required** | Yes (`2026-12-23`) | `react *`, `rn *`, `@babel/core *` | **Exact Expo 55 bundled version** (`0.7.4`); satisfies Reanimated `>=0.7.0` & HeroUI `>=0.5.1` | C++ native module + Babel transform plugin (auto-injected by `babel-preset-expo@55.0.25`). | **High** (native build) | `[VERIFIED]` |
| `react-native-gesture-handler` | `~2.30.0` (resolves `2.30.0`/`2.30.1`) | **Required** | Yes (`2026-12-23`) | `react *`, `rn *` | **Exact Expo 55 bundled range** (`~2.30.0`); satisfies HeroUI `^2.28.0 \|\| ^3.0.0` | Android native module (Kotlin/Java). Requires `<GestureHandlerRootView>` root wrapper. | Medium | `[VERIFIED]` |
| `expo-blur` | `~55.0.18` | **Optional — Excluded** | Yes (`2026-12-16`) | `expo *`, `react *`, `rn *` | **Exact Expo 55 bundled range** | Android native module. Not needed because HeroUI `Dialog` blur is iOS-only (`[DOC]`). | Low | `[VERIFIED]` |
| `react-native-safe-area-context` | `~5.6.2` (installed `5.6.2`) | **Required** (already installed) | Yes (`2026-11-03`) | `react *`, `rn *` | **Exact Expo 55 bundled range**; satisfies HeroUI `^5.6.0` | Already linked & working. | None | `[VERIFIED]` |
| `react-native-svg` | `15.15.3` (installed `15.15.3`) | **Required** (already installed) | Yes (`2026-11-30`) | `react *`, `rn *` | **Exact Expo 55 bundled version**; satisfies HeroUI `^15.12.1` | Already linked & working. | None | `[VERIFIED]` |
| `react-native-screens` | `~4.23.0` (installed `4.23.0`) | Optional (already installed) | Installed | — | Satisfies HeroUI `>=4` | Already linked & working. | None | `[VERIFIED]` |

### Unresolved Items Requiring Phase 02 Runtime Check
1. **Android C++/CMake ABI build coexistence** (`react-native-reanimated@4.2.1` + `react-native-worklets@0.7.4` + `react-native-nitro-modules@0.37.2` + `react-native-quick-crypto@1.1.10` + SQLCipher OpenSSL `libcrypto.so`) — **`[UNVERIFIED]`** until Phase 02 executes `npx expo prebuild --platform android --clean` + Gradle assemble.
2. **Windows x64 `@tailwindcss/oxide@4.3.3` & `lightningcss@1.30.1`** optional native binary resolution under npm on developer host — **`[UNVERIFIED]`** until Phase 02 `npm install` + Metro bundle.
3. **`tailwindcss@4.3.5` vs. `uniwind`'s internal `@tailwindcss/node@4.3.3`** — minor patch delta, low risk, verify CSS compilation in Phase 02 **`[UNVERIFIED]`**.

---

## 5. Expo 55 Compatibility Analysis (Task 02)

### 5.1 Actual Repository & Toolchain Snapshot (`[VERIFIED]`)

| Item | Value |
|---|---|
| `expo` | `55.0.32` |
| `react-native` | `0.83.10` |
| `react` | `19.2.0` |
| `metro` / `metro-cache` / `metro-transform-worker` | `0.83.8` |
| `@expo/metro-config` | `55.0.27` |
| `babel-preset-expo` | `55.0.25` (auto-injects `react-native-worklets/plugin`) |
| `@babel/core` | `7.29.17` |
| `app.json` platforms | `["android"]` |
| `newArchEnabled` / `hermesEnabled` / `edgeToEdgeEnabled` | `true` / `true` / `true` |
| `android.allowBackup` | `false` |
| Custom CNG Plugins | `withSqlCipherOpenSsl`, `withFlagSecure`, `withGoogleDriveAuth` (all idempotent, marker-guarded) |
| `MainApplication.kt` | Uses `PackageList(this).packages.apply {` with `// @finzera/flag-secure` and `// @finzera/google-drive-auth` |
| `MainActivity.kt` | Standard `ReactActivity` + `ReactActivityDelegateWrapper` + `fabricEnabled` + Android S back behavior |
| `react-native-reanimated` / `worklets` / `gesture-handler` | Exact Expo 55 bundled versions: `4.2.1` / `0.7.4` / `~2.30.0` |

### 5.2 Conclusion

> **Verdict: Compatible with constraints**
> - Every HeroUI Native `1.1.2` required peer dependency is satisfied by **Expo SDK 55 bundled versions** without upgrading Expo or React Native (`[VERIFIED]`).
> - **Constraint 1:** Do **not** run `npm install heroui-native` without explicit Expo 55 pins for `react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, and `react-native-gesture-handler@~2.30.0` (avoiding RN `0.87–0.89` skew).
> - **Constraint 2:** Exclude `@lodev09/react-native-true-sheet` and `expo-blur` in Phase 02.
> - **Constraint 3:** Do **not** manually add `'react-native-worklets/plugin'` to `babel.config.js` while `babel-preset-expo@55.0.25` auto-injects it.
> - **Constraint 4:** Re-run clean Android prebuild (`npm run prebuild:android`) and native Gradle build in Phase 02; Expo Go is not supported (Finzera already uses custom native modules).

---

## 6. Uniwind Integration Architecture (Task 03)

### 6.1 Integration Flow

```text
src/global.css (Tailwind v4 + Uniwind + heroui-native/styles + Finzera theme variables)
       │
       ▼  processed at build time by withUniwindConfig (uniwind/metro)
metro.config.js (wraps expo/metro-config getDefaultConfig(__dirname))
       │
       ▼  JS/CSS bundle + generated src/uniwind-types.d.ts
src/app/App.tsx
  ├── import '../global.css'             (first import so theme CSS registers early)
  ├── <GestureHandlerRootView flex: 1>   (required by RNGH / HeroUI Native)
  ├── <SafeAreaProvider>                 (existing Finzera safe area root)
  ├── <ThemeProvider initialMode="system"> (authoritative Finzera tokens + syncs Uniwind.setTheme)
  ├── <ErrorBoundary>                    (class component; independent of HeroUI)
  ├── <DatabaseProvider>                 (SQLCipher boot; renders LoadingScreen / RecoveryDiagnostics)
  └── <RootNavigator>
        ├── <NavigationContainer>
        │     ├── <HeroUINativeProvider config={{ animation: ..., isRTL: false }}>
        │     │     └── <BottomSheetPortalProvider disabled={isLocked}>
        │     │           └── <Stack.Navigator ... />
        │     │     </BottomSheetPortalProvider>
        │     └── <AppLockScreen visible={isLocked} />   <-- ALWAYS sibling AFTER HeroUINativeProvider!
        └── </NavigationContainer>
```

> [!IMPORTANT]
> **Critical Provider Placement (`[REC]`):**
> Putting `<AppLockScreen visible={isLocked} />` **outside and after** `<HeroUINativeProvider>` guarantees that HeroUI Native's built-in `<PortalHost />` (if ever used by `Select`, `Popover`, or future components) renders **behind** the lock screen overlay — never above it.

### 6.2 Files Required for Uniwind (None Exist Today)

| File | Status | Purpose |
|---|---|---|
| `babel.config.js` | **New (Phase 02)** | Explicit `babel-preset-expo` config (relying on SDK 55 auto-injection of `react-native-worklets/plugin`). |
| `metro.config.js` | **New (Phase 02)** | Wraps `expo/metro-config` with `withUniwindConfig`. |
| `src/global.css` | **New (Phase 02)** | Tailwind v4 + Uniwind + `heroui-native/styles` + Finzera `@layer theme` & `@theme inline` tokens. |
| `src/uniwind-types.d.ts` | **Auto-generated (Phase 02)** | TypeScript className/theme typings generated by Uniwind Metro plugin (verify `.gitignore` or commit policy). |

### 6.3 Edge-to-Edge, Safe Area & Metro Preservation

- Finzera already sets `edgeToEdgeEnabled=true` in `android/gradle.properties` and wraps the app in `SafeAreaProvider` (`src/app/App.tsx`).
- `HeroUINativeProvider` attaches `SafeAreaListener` to sync Uniwind safe-area utilities (`[DOC]`). Verify no double-insetting occurs inside `GradientHeader`, `BottomTabBar`, or `PageSurface` (which already use `SafeAreaInsetsContext`).
- Because Finzera has no existing `metro.config.js` or `babel.config.js`, creating them preserves 100% of Expo 55 defaults plus all 3 CNG plugins (`withSqlCipherOpenSsl`, `withFlagSecure`, `withGoogleDriveAuth`).
- Always start Metro with `npx expo start --clear` after adding `metro.config.js` (`[DOC]`).
- Note `tsconfig.json`: `"include"` covers `src/**/*.ts` and `src/**/*.tsx`, so `src/uniwind-types.d.ts` will be picked up automatically by `tsc --noEmit`.

---

## 7. Proposed Configuration Snippets (PROPOSALS ONLY — DO NOT CREATE)

### 7.1 Proposed `babel.config.js`

```javascript
// PROPOSAL ONLY — create in Phase 02
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // IMPORTANT: Do NOT add 'react-native-worklets/plugin' manually.
    // babel-preset-expo@55.0.25 (lines 315-320) automatically injects
    // require('react-native-worklets/plugin') when react-native-worklets is installed.
  };
};
```

*(Fallback if plugin ordering issues ever occur: pass `['babel-preset-expo', { worklets: false }]` and add `'react-native-worklets/plugin'` explicitly as the final plugin.)*

### 7.2 Proposed `metro.config.js`

```javascript
// PROPOSAL ONLY — create in Phase 02
const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withUniwindConfig(config, {
  cssEntryFile: './src/global.css',
  dtsFile: './src/uniwind-types.d.ts',
  // Register accent variants here ONLY if CSS-level preset themes are used (see §8.3):
  // extraThemes: ['light-indigo', 'dark-indigo', 'light-royalPurple', 'dark-royalPurple', 'light-teal', 'dark-teal', 'light-emerald', 'dark-emerald'],
});
```

### 7.3 Proposed `src/global.css`

```css
/* PROPOSAL ONLY — create in Phase 02 */
@import 'tailwindcss';
@import 'uniwind';
@import 'heroui-native/styles';

/* Finzera Authoritative Palette Adapter (synced from src/theme/tokens.ts) */
@layer theme {
  :root {
    @variant light {
      --background: #F6F4FC;
      --foreground: #1E1B4B;
      --foreground-secondary: #47456E;
      --surface: #FFFFFF;
      --surface-secondary: #F8F7FC;
      --surface-tertiary: #EFEBFB;
      --surface-pressed: #EDE9FE;
      --surface-tint: #F3EFFD;
      --default: #EFEBFB;
      --field-background: #F8F7FC;
      --nav-background: #FFFFFF;
      --overlay-scrim: rgba(30, 27, 75, 0.48);

      --accent: #6D28D9;
      --accent-pressed: #5B21B6;
      --accent-foreground: #FFFFFF;
      --accent-soft: #EDE9FE;
      --accent-text: #6D28D9;
      --secondary: #EDE9FE;
      --secondary-foreground: #5B21B6;

      --muted: #625E84;
      --disabled: #E5E0F6;
      --disabled-foreground: #938FB0;
      --border: #E5E0F6;
      --separator: #ECE8F8;
      --focus: #6D28D9;

      --success: #15803D;
      --success-soft: #DCFCE7;
      --income: #15803D;
      --income-soft: #DCFCE7;
      --expense: #B91C1C;
      --expense-soft: #FEE2E2;
      --danger: #B91C1C;
      --danger-soft: #FEE2E2;
      --transfer: #2563EB;
      --transfer-soft: #E0E7FF;
      --info: #2563EB;
      --info-soft: #E0E7FF;
      --warning: #9A4E04;
      --warning-soft: #FEF3C7;

      --channel-bank: #1D4ED8;
      --channel-bank-soft: #DBEAFE;
      --channel-wallet: #047857;
      --channel-wallet-soft: #D1FAE5;
      --channel-card: #6D28D9;
      --channel-card-soft: #EDE9FE;
      --channel-cash: #047857;
      --channel-cash-soft: #D1FAE5;

      --radius: 12px;
    }

    @variant dark {
      --background: #0B0F1A;
      --foreground: #F8FAFC;
      --foreground-secondary: #CBD5E1;
      --surface: #141926;
      --surface-secondary: #1A2133;
      --surface-tertiary: #1E2538;
      --surface-pressed: #28304A;
      --surface-tint: #211B3A;
      --default: #1E2538;
      --field-background: #1B2234;
      --nav-background: #121724;
      --overlay-scrim: rgba(2, 6, 23, 0.76);

      /* Locked Phase 01 decision: #7C3AED solid button fill (5.70:1 w/ #FFFFFF) */
      --accent: #7C3AED;
      --accent-pressed: #6D28D9;
      --accent-foreground: #FFFFFF;
      --accent-soft: rgba(139, 92, 246, 0.22);
      /* Separate dark-mode accent text/icon color (4.52:1 on #0B0F1A) */
      --accent-text: #8B5CF6;
      --secondary: #232B42;
      --secondary-foreground: #DDD6FE;

      --muted: #94A3B8;
      --disabled: #1E293B;
      --disabled-foreground: #64748B;
      --border: #27314A;
      --separator: #20283D;
      --focus: #A78BFA;

      --success: #4ADE80;
      --success-soft: rgba(20, 83, 45, 0.45);
      --income: #4ADE80;
      --income-soft: rgba(20, 83, 45, 0.45);
      --expense: #F87171;
      --expense-soft: rgba(127, 29, 29, 0.45);
      --danger: #F87171;
      --danger-soft: rgba(127, 29, 29, 0.45);
      --transfer: #60A5FA;
      --transfer-soft: rgba(30, 58, 138, 0.45);
      --info: #60A5FA;
      --info-soft: rgba(30, 58, 138, 0.45);
      --warning: #FBBF24;
      --warning-soft: rgba(120, 53, 15, 0.45);

      --channel-bank: #60A5FA;
      --channel-bank-soft: rgba(30, 58, 138, 0.38);
      --channel-wallet: #34D399;
      --channel-wallet-soft: rgba(6, 78, 59, 0.38);
      --channel-card: #A78BFA;
      --channel-card-soft: rgba(91, 33, 182, 0.38);
      --channel-cash: #34D399;
      --channel-cash-soft: rgba(6, 78, 59, 0.38);

      --radius: 12px;
    }
  }
}

@theme inline {
  --color-income: var(--income);
  --color-income-soft: var(--income-soft);
  --color-expense: var(--expense);
  --color-expense-soft: var(--expense-soft);
  --color-transfer: var(--transfer);
  --color-transfer-soft: var(--transfer-soft);
  --color-channel-bank: var(--channel-bank);
  --color-channel-bank-soft: var(--channel-bank-soft);
  --color-channel-wallet: var(--channel-wallet);
  --color-channel-wallet-soft: var(--channel-wallet-soft);
  --color-channel-card: var(--channel-card);
  --color-channel-card-soft: var(--channel-card-soft);
  --color-channel-cash: var(--channel-cash);
  --color-channel-cash-soft: var(--channel-cash-soft);
  --color-accent-text: var(--accent-text);
  --color-accent-pressed: var(--accent-pressed);
  --color-foreground-secondary: var(--foreground-secondary);
}
```

### 7.4 Proposed `src/app/App.tsx` Provider Order (Excerpt)

```tsx
// PROPOSAL ONLY — Phase 02
import '../global.css';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// HeroUINativeProvider wraps Navigator inside RootNavigator.tsx (NOT above AppLockScreen!)
```

### 7.5 Proposed `src/theme/theme.ts` Uniwind Sync Effect (Excerpt)

```ts
// PROPOSAL ONLY — Phase 02 (inside ThemeProvider)
import { Uniwind } from 'uniwind';

useEffect(() => {
  if (typeof Uniwind?.setTheme === 'function') {
    Uniwind.setTheme(resolvedMode); // 'light' | 'dark'
  }
}, [resolvedMode]);
```

---

## 8. Theme Integration Specification (Task 04)

### 8.1 Ownership Matrix (Finzera Tokens Remain Single Source of Truth)

| Design Dimension | Authoritative Owner | Adapter / Consumer |
|---|---|---|
| Color values (Light / Dark) | `src/theme/tokens.ts` | Mirrored into `src/global.css` for HeroUI/Uniwind primitives |
| 5 Accent Presets (`violet`, `indigo`, `royalPurple`, `teal`, `emerald`) | `src/theme/tokens.ts` (`ACCENT_PRESETS`) | Passed via inline `style` overrides inside `src/shared/components/*` adapters *(recommended — avoids 10 duplicated CSS theme blocks in Uniwind; guarantees instant runtime sync)* |
| 2 Layout Densities (`comfortable`, `compact`) | `src/theme/tokens.ts` (`spacing.*`) | Applied directly inside `PageSurface`, `ListCard`, `SectionHeader`, adapters |
| 3 Font Scales (`0.9x`, `1.0x`, `1.15x`) | `src/theme/tokens.ts` (`typography.*`) | Applied directly to text styles (static Tailwind `text-*` classes do not scale with user preset) |
| 3-Stop Gradients (`header`, `accent`, `subtleSurface`) | `src/theme/gradients.ts` | `expo-linear-gradient` inside `GradientHeader` / `GradientSurface` |
| `tabular-nums` Monetary Figures | `src/shared/components/*` (`AmountInput`, `TransactionRow`, `MetricCard`, `KeyValueRow`, `ProgressBar`, `FxConversionBanner`) | Explicit `fontVariant: ['tabular-nums']` style prop |
| HeroUI Component Variants & Animations | `heroui-native` | Wrapped inside `src/shared/components/*` |

### 8.2 Complete Token Mapping Table (`src/theme/tokens.ts` Exact Values `[VERIFIED]`)

| Finzera Token (`tokens.colors.*`) | Light Value | Dark Value | Target CSS Variable | Implementation Note |
|---|---|---|---|---|
| `background` | `#F6F4FC` | `#0B0F1A` | `--background` | Direct 1:1 mirror |
| `surface` / `card` | `#FFFFFF` | `#141926` | `--surface` | Direct 1:1 mirror |
| `surfaceElevated` | `#F8F7FC` | `#1A2133` | `--surface-secondary` | Direct 1:1 mirror |
| `surfaceAlt` | `#EFEBFB` | `#1E2538` | `--default` / `--surface-tertiary` | Inactive chips, track fills |
| `surfacePressed` | `#EDE9FE` | `#28304A` | `--surface-pressed` (custom) | Ripple/press state |
| `surfaceTint` | `#F3EFFD` | `#211B3A` | `--surface-tint` (custom) | Subtle violet tint |
| `inputBackground` | `#F8F7FC` | `#1B2234` | `--field-background` | HeroUI `Input`/`TextField` |
| `navigationBackground` | `#FFFFFF` | `#121724` | `--nav-background` (custom) | `BottomTabBar` |
| `overlayScrim` | `rgba(30,27,75,0.48)` | `rgba(2,6,23,0.76)` | `--overlay-scrim` (custom) | Custom modals/sheets |
| `primary` *(violet default)* | `#6D28D9` | `#8B5CF6` → **`#7C3AED` button fill** | `--accent` (fill) / `--accent-text` (text) | **See §8.3 contrast table** |
| `primaryPressed` | `#5B21B6` | `#7C3AED` → `#6D28D9` (when fill is `#7C3AED`) | `--accent-pressed` (custom) | Keep pressed darker than rest |
| `primaryText` | `#FFFFFF` | `#FFFFFF` | `--accent-foreground` | Verified `7.10:1` Light, `5.70:1` Dark |
| `primarySoft` | `#EDE9FE` | `rgba(139,92,246,0.22)` | `--accent-soft` | Active tab pill, chip fill |
| `secondary` / `secondaryText` | `#EDE9FE` / `#5B21B6` | `#232B42` / `#DDD6FE` | `--secondary` / `--secondary-foreground` | Secondary buttons |
| `textPrimary` | `#1E1B4B` | `#F8FAFC` | `--foreground` | `14.67:1` Light, `18.29:1` Dark |
| `textSecondary` | `#47456E` | `#CBD5E1` | `--foreground-secondary` (custom) | `11.82:1` Dark on surface |
| `textMuted` | `#625E84` | `#94A3B8` | `--muted` | `6.08:1` Light, `6.84:1` Dark |
| `textDisabled` / `disabledBg` | `#938FB0` / `#E5E0F6` | `#64748B` / `#1E293B` | `--disabled-foreground` / `--disabled` | Disabled inputs/CTAs |
| `headerText` / `headerSubtext` | `#FFFFFF` / `#EDE9FE` | `#FFFFFF` / `#E2E8F0` | Keep in `tokens.ts` | Used over `GradientHeader` |
| `headerSurface` / `headerBorder` | `rgba(255,255,255,0.16)` / `0.24` | `rgba(255,255,255,0.14)` / `0.22` | Keep in `tokens.ts` | Glass pills on gradient |
| `border` / `divider` | `#E5E0F6` / `#ECE8F8` | `#27314A` / `#20283D` | `--border` / `--separator` | Hairlines & outlines |
| `borderFocus` | `#6D28D9` | `#A78BFA` | `--focus` | Focused field ring |
| `success` / `successBg` | `#15803D` / `#DCFCE7` | `#4ADE80` / `rgba(20,83,45,0.45)` | `--success` / `--success-soft` | `4.57:1` Light, `10.07:1` Dark on surface |
| `income` / `incomeBg` | `#15803D` / `#DCFCE7` | `#4ADE80` / `rgba(20,83,45,0.45)` | `--income` / `--income-soft` | Custom `@theme inline` |
| `expense` / `expenseBg` | `#B91C1C` / `#FEE2E2` | `#F87171` / `rgba(127,29,29,0.45)` | `--expense` / `--expense-soft` | `5.30:1` Light, `6.34:1` Dark on surface |
| `error` / `errorBg` | `#B91C1C` / `#FEE2E2` | `#F87171` / `rgba(127,29,29,0.45)` | `--danger` / `--danger-soft` | Error/destructive states |
| `transfer` / `transferBg` | `#2563EB` / `#E0E7FF` | `#60A5FA` / `rgba(30,58,138,0.45)` | `--transfer` / `--transfer-soft` | Note Light ratio `4.19:1` (existing spec) |
| `info` / `infoBg` | `#2563EB` / `#E0E7FF` | `#60A5FA` / `rgba(30,58,138,0.45)` | `--info` / `--info-soft` | Info states |
| `warning` / `warningBg` | `#9A4E04` / `#FEF3C7` | `#FBBF24` / `rgba(120,53,15,0.45)` | `--warning` / `--warning-soft` | `5.44:1` Light, `10.51:1` Dark on surface |
| `channels.bank` / `bankBg` | `#1D4ED8` / `#DBEAFE` | `#60A5FA` / `rgba(30,58,138,0.38)` | `--channel-bank` / `-soft` | Bank badges |
| `channels.wallet` / `walletBg` | `#047857` / `#D1FAE5` | `#34D399` / `rgba(6,78,59,0.38)` | `--channel-wallet` / `-soft` | Wallet badges |
| `channels.card` / `cardBg` | `#6D28D9` / `#EDE9FE` | `#A78BFA` / `rgba(91,33,182,0.38)` | `--channel-card` / `-soft` | Credit card badges |
| `channels.cash` / `cashBg` | `#047857` / `#D1FAE5` | `#34D399` / `rgba(6,78,59,0.38)` | `--channel-cash` / `-soft` | Cash badges |

### 8.3 Verified WCAG Contrast Ratios Across All 5 Accent Presets (`[VERIFIED]`)

| Preset | Light Primary on `#FFFFFF` | Dark `primary` on `#FFFFFF` | Dark `primaryPressed` on `#FFFFFF` | Dark `primary` on `#0B0F1A` | Notes |
|---|---:|---:|---:|---:|---|
| **`violet`** *(default)* | `7.10:1` ✅ | `4.23:1` ⚠️ | **`#7C3AED` = `5.70:1` ✅** | `#8B5CF6` = `4.52:1` ✅ | Use `#7C3AED` for dark solid button fill; keep `#8B5CF6` for text/icons on dark bg. |
| `royalPurple` | `6.98:1` ✅ | `3.96:1` ⚠️ | `#9333EA` = `5.38:1` ✅ | `#A855F7` = `4.84:1` ✅ | Same split pattern recommended in future polish. |
| `indigo` | `7.90:1` ✅ | `2.98:1` ❌ | `#6366F1` = `4.47:1` ⚠️ | `#818CF8` = `6.41:1` ✅ | Needs darker fill (`#4F46E5`) or dark text if adjusted later. |
| `teal` | `5.47:1` ✅ | `1.86:1` ❌ | `#14B8A6` = `2.49:1` ❌ | `#2DD4BF` = `10.28:1` ✅ | Needs dark text (`#0B0F1A`) on dark solid button (`10.28:1`). |
| `emerald` | `5.48:1` ✅ | `1.92:1` ❌ | `#10B981` = `2.54:1` ❌ | `#34D399` = `9.95:1` ✅ | Needs dark text (`#0B0F1A`) on dark solid button (`9.95:1`). |

*(No non-violet presets are changed in Phase 01/02 without separate user approval; flagged in Open Questions.)*

### 8.4 Why Adapter-Based Inline Accent Overrides Beat 10 Uniwind Themes

Because `Uniwind` requires every registered `extraThemes` variant to duplicate **all** CSS variables (`[DOC]`), declaring 5 accents × 2 modes = 10 full variable blocks in `global.css` would cause high maintenance churn and drift from `tokens.ts`. Keeping `light`/`dark` in `global.css` while passing `tokens.colors.primary` / `primaryPressed` / `primarySoft` inline from `useAppTheme()` inside Finzera's shared adapters preserves `tokens.ts` as the sole source of truth and keeps CSS tiny.

---

## 9. Shared Component Adapter Matrix (Task 05)

All **36** shared primitives in `src/shared/components/` verified from actual source files (`[VERIFIED]`). Total consumers: **71 files** (`app`: 2, `navigation`: 2, `features/accounts`: 6, `analytics`: 7, `attachments`: 3, `backup`: 4, `budgets`: 4, `calendar`: 2, `categories`: 3, `contacts`: 2, `debts`: 4, `fx`: 2, `goals`: 3, `home`: 1, `notifications`: 1, `onboarding`: 4, `scheduled`: 2, `security`: 3, `settings`: 3, `subscriptions`: 3, `tags`: 2, `transactions`: 7, `wealth`: 1).

| # | Component (Lines) | Key Existing Props | HeroUI Native Target | Strategy | A11y / Tabular Req | Test Impact | Risk |
|---:|---|---|---|---|---|---|---|
| 1 | `AppButton` (173) | `title, onPress, variant?, size?, loading?, disabled?, leftGlyph?, leftIcon?, rightIcon?, fullWidth?, testID?, accessibilityHint?` | `Button` (`Button.Label`) | **Adapter** (Phase 03) | `role="button"`, `disabled/busy`, `>=48dp`, dark `#7C3AED` fill | Mock `Button` in Jest; verify text walk | Low |
| 2 | `IconButton` (108) | `icon, accessibilityLabel, onPress, variant?, size?, badgeDot?, disabled?, testID?` | `Button isIconOnly` | **Adapter** (Phase 03) | Mandatory `accessibilityLabel`, `48x48dp` target | Mock `Button` | Low |
| 3 | `AppInput` (173) | `label, value, onChangeText, placeholder?, error?, helperText?, required?, multiline?, maxLength?, keyboardType?, returnKeyType?, secureTextEntry?, editable?, leftAdornment?, rightAdornment?, onBlur?, onSubmitEditing?, testID?` | `TextField` / `Input` / `TextArea` | **Adapter** (Phase 03) | `role="alert"` error, password eye toggle, label+`*` | Mock `TextField/Input/TextArea` | Medium |
| 4 | `AppSwitch` (114) | `label, description?, value, onValueChange, disabled?, testID?` | `Switch` | **Adapter** (Phase 03) | `role="switch"`, `checked/disabled`, `56dp` row | Mock `Switch` | Low |
| 5 | `StatusPill` (93) | `label, tone?, prefixSymbol?, iconName?, testID?` | `Chip` | **Adapter** (Phase 03) | `role="text"`, non-color prefix/icon (`NFR-ACC`) | Export `resolveToneColors` preserved! | Low |
| 6 | `FilterChipGroup` (71) | `options, value, onChange, testID?` | `Chip` | **Adapter** (Phase 03) | `48dp` touch wrapper, selected state | Mock `Chip` | Low |
| 7 | `SegmentedControl` (85) | `options, value, onChange, disabled?, testID?` | `Tabs` | **Adapter** (Phase 03) | `role="tablist"` / `tab`, `selected/disabled` | Verify controlled mode on Android | Medium |
| 8 | `ListCard` (41) | `children, style?, padded?, testID?` | `Card` / `Surface` | **Adapter** (Phase 03) | Preserves `16dp` radius, border, elevation | Mock `Card`/`Surface` | Low |
| 9 | `SettingsRow` (160) | `icon, title, subtitle?, badgeText?, badgeTone?, danger?, rightSlot?, onPress?, disabled?, testID?` | `ListGroup.Item` | **Adapter** (Phase 03) | `48dp+`, label, badge, chevron | Mock `ListGroup` | Low |
| 10 | `SearchField` (97) | `value, onChangeText, placeholder?, accessibilityLabel?, autoFocus?, onClear?, testID?` | `Input` (inside wrapper) | **Partial Adapter** | `role="search"`, clear `×` button | Mock `Input` | Low |
| 11 | `LoadingScreen` (78) | `message?` | `Spinner` (inside custom) | **Partial Adapter** | `accessibilityLiveRegion="polite"`, `#FFFFFF` logo badge | Preserve mock target `@shared/components/LoadingScreen` | Low |
| 12 | `MetricCard` (90) | `label, value, subtitle?, tone?, icon?, testID?` | `Card`/`Surface` shell | **Partial Adapter** | `tabular-nums`, privacy mask safe | Tree-walk text check | Low |
| 13 | `SelectDropdown` (133) | `label, value, options, onSelect, disabled?, testID?` | Custom trigger + `BottomSheetModal` + `ListGroup.Item` | **Partial (keep sheet)** | `role="combobox"`, checkmarks | Avoid HeroUI `Select` bottom-sheet mode (`TrueSheet`) | Medium |
| 14 | `KeyValueRow` (59) | `label, value, valueColor?, numeric?, testID?` | Custom | **Keep Custom** | `tabular-nums` when `numeric` | Zero change | Low |
| 15 | `BottomSheetModal` (367) | `visible, title, subtitle?, onClose, children, footer?, maxHeightRatio?, testID?` (+ `BottomSheetPortalProvider`) | **Deferred** (`TrueSheet` blocked) | **Keep Custom (LOCKED)** | `BackHandler`, `useKeyboardOverlap`, `disabled={isLocked}` | Must stay lock-safe | **High (if touched)** |
| 16 | `ConfirmationModal` (217) | `visible, tone, title, description, bulletWarnings?, requireCheckboxText?, confirmLabel, cancelLabel?, loading?, onConfirm, onCancel, testID?` | **Deferred** (`Dialog` eval later) | **Keep Custom (LOCKED)** | `role="alert"`, checkbox guard, `BackHandler` | Must verify `FLAG_SECURE` before changing | **High (if touched)** |
| 17 | `AmountInput` (138) | `label, value, onChangeText, currencyCode?, onPressCurrency?, variant?, error?, editable?, testID?` | None (financial) | **Keep Custom** | `tabular-nums`, minor-unit guard | Domain critical | Low |
| 18 | `DatePickerField` (100) | `label, value, onChange, dateFormat?, minDate?, maxDate?, testID?` | None | **Keep Custom** | Format prefs, `minDate/maxDate` | Zero change | Low |
| 19 | `TimePickerField` (249) | `label, value, onChange, timeFormat?, testID?` | None (uses `BottomSheetModal`) | **Keep Custom** | `12h`/`24h` adaptive | Zero change | Low |
| 20 | `CurrencyPickerSheet` (165) | `visible, selectedCurrencyCode, onSelectCurrency, onClose, title?, testID?` | None (uses `BottomSheetModal`) | **Keep Custom** | Searchable ISO-4217 | Zero change | Low |
| 21 | `FxConversionBanner` (186) | `mode, title, rateSummaryText?, metaText?, freshness?, onPressDetails?, onPressManualRate?, onPressRefresh?, refreshing?, testID?` | None (financial FX) | **Keep Custom** | `tabular-nums`, freshness pill | Zero change | Low |
| 22 | `FxRateDetailSheet` (185) | `visible, item, onClose, onOverrideManual?, onClearManual?, onRefreshRates?, refreshing?, testID?` | None (uses `BottomSheetModal`) | **Keep Custom** | Audit provenance | Zero change | Low |
| 23 | `AppIcon` (505) | `name, size?, color?, strokeWidth?, accessibilityLabel?, testID?` | None (custom SVG map) | **Keep Custom** | Optional `accessibilityLabel` | Zero change | Low |
| 24 | `BottomTabBar` (115) | `activeTab, onSelectTab, includeBottomSafeArea?, testID?` (+ `CANONICAL_BOTTOM_TABS`) | None (5-tab custom shell) | **Keep Custom** | Active pill, safe bottom inset | Zero change | Low |
| 25 | `FloatingActionButton` (70) | `onPress, icon?, accessibilityLabel?, disabled?, bottomOffsetDp?, testID?` | None (or future `Button isIconOnly`) | **Keep Custom** | `56x56dp`, mandatory label | Zero change | Low |
| 26 | `TransactionRow` (145) | `title, subtitle, formattedAmount, convertedSubtitle?, txKind, adjustmentTone?, icon?, onPress?, testID?` | None (financial row) | **Keep Custom** | `+`/`-`/`⇄` non-color pairs, `tabular-nums` | Zero change | Low |
| 27 | `ReportChartCard` (66) | `title, subtitle?, rightSlot?, children, testID?` | None | **Keep Custom** | Accessible legend slot | Zero change | Low |
| 28 | `ProgressBar` (83) | `progressPercent, label?, tone?, testID?` | None | **Keep Custom** | `accessibilityValue`, `tabular-nums` | Zero change | Low |
| 29 | `EmptyState` (94) | `icon?, title, description, actionLabel?, onAction?, testID?` | None | **Keep Custom** | Inherits `AppButton` adapter | Zero change | Low |
| 30 | `StateBanner` (136) | `kind, title, description?, actionLabel?, onAction?, testID?` | None (56 consumers) | **Keep Custom** | `accessibilityLiveRegion="polite"` | Inherits `AppButton` + `StatusPill` | Low |
| 31 | `UndoSnackbar` (103) | `visible, message, actionLabel?, onUndo, onDismiss, durationMs?, testID?` | Policy: avoid generic `Toast` | **Keep Custom** | `announceForAccessibility` | Reversible deletes only | Low |
| 32 | `ErrorBoundary` (60) | `children` | None (class boundary) | **Keep Custom** | Must NOT depend on HeroUI/Uniwind | Resilience critical | Low |
| 33 | `PageSurface` (127) | `children, scrollable?, keyboardAware?, overlapHeader?, surfaceTone?, stickyFooter?, safeBottom?, contentContainerStyle?, style?, testID?` | None | **Keep Custom** | `useKeyboardOverlap`, `safeBottom` | Zero change | Low |
| 34 | `SectionHeader` (96) | `title, subtitle?, actionLabel?, onAction?, rightSlot?, testID?` | None | **Keep Custom** | Header a11y role | Zero change | Low |
| 35 | `GradientHeader` (173) | `title, subtitle?, showBrandMark?, onBack?, backAccessibilityLabel?, rightSlot?, children?, includeTopSafeArea?, overlapBottom?, testID?` | None (`expo-linear-gradient`) | **Keep Custom** | Brand chrome (`OD-003`) | Zero change | Low |
| 36 | `GradientSurface` (40) | `preset?, colors?, start?, end?, style?, children?, testID?` | None (`expo-linear-gradient`) | **Keep Custom** | Brand hero gradient | Zero change | Low |

**Direct replacement count:** **0** (every adopted HeroUI primitive sits behind Finzera's existing component API so none of the 71 consumers break). **Adapter count:** **9 full + 4 partial = 13**. **Keep Custom:** **23**.

---

## 10. Modal and Android Security Analysis (Task 06)

| Behavior | Finzera `BottomSheetModal` (Portal) | Finzera `ConfirmationModal` (RN `Modal`) | HeroUI `Dialog` | HeroUI `BottomSheet` (`TrueSheet`) |
|---|---|---|---|---|
| **Android Window Type** | **Same Activity window** (JS overlay inside `BottomSheetPortalProvider`) | **Separate Android `Dialog` window** (`<Modal transparent>`) | JS Portal (`HeroUINativeProvider` `<PortalHost>`) — verify no RN `<Modal>` inside (`[UNVERIFIED]`) | **Separate Android `BottomSheetDialog` native window** (`[DOC]`) |
| **React Native `zIndex` vs `AppLockScreen`** | **Safe:** `disabled={isLocked}` unmounts all sheets instantly; `zIndex: 9999` sits above everything | **Risky if open during lock:** RN `<Modal>` floats **above** sibling `View` (`AppLockScreen`) unless parent closes it or `isLocked` unmounts it | **Risky if wrong tree order:** Safe **only** if `<AppLockScreen>` renders **outside & after** `<HeroUINativeProvider>` | **Critical Risk:** Native `BottomSheetDialog` floats above JS `AppLockScreen` unless explicitly dismissed via ref |
| **Android `FLAG_SECURE` Inheritance** | **Inherits 100%** (same `currentActivity.window` set by `FlagSecureModule.kt`) (`[VERIFIED]`) | **Does NOT auto-inherit** — RN `<Modal>` creates its own `Window` (`[DOC]`/`[REPO]` — verify on device!) | Inherits **only** if rendered inside same Activity window (no native `Modal`) (`[UNVERIFIED]`) | **Does NOT auto-inherit** (`BottomSheetDialog` creates its own `Window`) |
| **Screenshot / Recents Block** | Guaranteed when `FLAG_SECURE` active | **Verify on Android device** (`[UNVERIFIED]`) | **Verify on Android device** (`[UNVERIFIED]`) | Not guaranteed without native patch |
| **Hardware Back Precedence** | Explicit `BackHandler` listener; disabled when `isLocked` | Explicit `BackHandler` listener respecting `loading` | Must test vs `AppLockScreen` swallow | Controlled by native sheet dismiss callbacks |
| **Keyboard Handling** | Custom `useKeyboardOverlap` hook (tested with edge-to-edge) | Centered dialog | Must test with `edgeToEdgeEnabled=true` | Native IME resize |
| **A11y Focus Trap** | `accessibilityViewIsModal` should be audited | `Modal` traps focus natively | Must test TalkBack focus containment | Native sheet focus trap |

> [!CAUTION]
> **Security Observation Found During Audit (`[REPO]`):**
> `FlagSecureModule.kt` applies `WindowManager.LayoutParams.FLAG_SECURE` only to `reactApplicationContext.currentActivity?.window`. **Already today**, Finzera's `<ConfirmationModal>` (and the `<Modal>` fallback inside `BottomSheetModal` when no portal is present) use React Native's `<Modal>`, which creates a separate Android `Dialog` window. During Phase 02+ Android device verification, explicitly capture a screenshot/Recents test **while `ConfirmationModal` is open** with `FLAG_SECURE` enabled (note: do NOT alter `FlagSecureModule.kt` in Phase 01; log it for security QA).

### Future Evaluation Checklist for HeroUI `Dialog` (Post-Phase 03 Gate)
- [ ] Verify in `node_modules/heroui-native` whether `Dialog.Portal` renders in the Activity window (`PortalHost`) or a separate RN `Modal` window.
- [ ] Verify on real Android device that `AppLockScreen` (`visible={isLocked}`) visually obscures and blocks touches/Back on an open `Dialog`.
- [ ] Verify Android screenshot capture and Recents thumbnail show blank/blocked screen while `Dialog` is open with `FLAG_SECURE = true`.
- [ ] Verify `requireCheckboxText`, `bulletWarnings`, `loading` lock, and hardware Back behavior match `ConfirmationModal`.
- [ ] Verify TalkBack focus stays trapped inside `Dialog` and returns to trigger on close.
- [ ] Verify no keyboard occlusion with `edgeToEdgeEnabled=true`.

---

## 11. Jest and Test Strategy (Task 07)

### 11.1 Existing `.test.tsx` Inventory (11 Suites `[VERIFIED]`)

All 11 suites run in `jest@29.7.0` + `ts-jest` with `testEnvironment: 'node'` (`jest.config.js`). **10 of 11** use element-tree walking (`collectText` / similar) against hand-written mocks:

- `tests/unit/analytics/analyticsChartsAndPerf.test.tsx` (709L, treeWalk: yes)
- `tests/unit/analytics/reportsExportAndInsights.test.tsx` (519L, treeWalk: yes)
- `tests/unit/backup/phase08ScreensSmoke.test.tsx` (234L, treeWalk: no)
- `tests/unit/budgets/budgetUiComponents.test.tsx` (275L, treeWalk: yes)
- `tests/unit/calendar/calendarAndDayView.test.tsx` (345L, treeWalk: yes)
- `tests/unit/debts/debtsUiComponents.test.tsx` (255L, treeWalk: yes)
- `tests/unit/navigation/workspaceShellAndComponents.test.tsx` (892L, treeWalk: yes)
- `tests/unit/notifications/notificationsInboxAndScheduler.test.tsx` (524L, treeWalk: yes)
- `tests/unit/scheduled/scheduledUiComponents.test.tsx` (172L, treeWalk: yes)
- `tests/unit/security/privacyMaskingAudit.test.tsx` (448L, treeWalk: yes)
- `tests/unit/subscriptions/subscriptionsUiComponents.test.tsx` (203L, treeWalk: yes)

Common mocked modules across suites: `react`, `react-native`, `react-native-svg`, `expo-linear-gradient`, `react-native-safe-area-context`, `expo-sqlite`, `expo-secure-store`, `expo-file-system`, `expo-local-authentication`.

### 11.2 Required Mock Strategy (Phase 02 — Centralized via `jest.config.js` `moduleNameMapper`)

Instead of duplicating mocks inside 11 test files, map the new UI/native packages once in `jest.config.js` to tiny helper mocks under `tests/helpers/`:

| Package | Mock File (`tests/helpers/`) | Minimal Contract |
|---|---|---|
| `heroui-native` | `herouiNativeMock.tsx` | Pass-through React elements preserving `children`, `accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `onPress`, `testID`, `disabled` for: `HeroUINativeProvider`, `Button` (+ `Button.Label`), `Card`, `Surface`, `Chip`, `Switch`, `Input`, `TextField`, `TextArea`, `Tabs`, `ListGroup` (+ `ListGroup.Item`), `Spinner`, `PortalHost`. |
| `uniwind` | `uniwindMock.ts` | Export `Uniwind = { setTheme: jest.fn(), currentTheme: 'light' }`, `useUniwind = () => ({ theme: 'light' })`, `withUniwind = (C) => C`. |
| `react-native-reanimated` | `reanimatedMock.ts` | Minimal no-op stubs for `useSharedValue`, `useAnimatedStyle`, `withTiming`, `withSpring`, `Animated` (`View`, `Text`). |
| `react-native-worklets` | `workletsMock.ts` | Minimal no-op stub. |
| `react-native-gesture-handler` | `gestureHandlerMock.tsx` | `GestureHandlerRootView` → pass-through `View` wrapper; `Pressable` → RN `Pressable`. |
| `*.css` | `styleMock.ts` | Empty module export (`module.exports = {}`) so `import '../global.css'` never crashes Jest. |

### 11.3 Test Policies
- **Never weaken or delete existing assertions** (especially `privacyMaskingAudit.test.tsx`, `workspaceShellAndComponents.test.tsx`, `phase09FinancialAndMigrationAudit.test.ts`, and `ConfigPlugins.test.ts`).
- **Component Rendering:** Keep direct function-call compatibility in adapters (no top-level hooks inside conditional branches that break the suites' sequential `useState` mock arrays!).
- **Interaction & A11y Testing:** Verify adapters forward `testID`, `accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `accessibilityHint`, `accessibilityLiveRegion`, and `onPress`/`onValueChange`.
- **Snapshot Policy:** Avoid brittle full-tree snapshots; assert semantic text, masking placeholders (`••••••`), props, and accessibility attributes.
- **Domain Test Independence:** All non-`.tsx` unit/integration tests remain completely decoupled from HeroUI Native, Uniwind, Reanimated, and Gesture Handler.

---

## 12. Build and Runtime Validation Plan (Task 08)

Using **only Finzera's actual `package.json` scripts** plus standard Expo/Android CLI commands:

| Gate | Command / Check | Pass Criteria |
|---|---|---|
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | Zero errors, zero `any` leaks |
| ESLint | `npm run lint` | Zero errors; domain & screen isolation rules pass |
| All Tests | `npm test` (`jest`) | All unit + integration suites pass |
| Unit Tests | `npm run test:unit` (`jest tests/unit`) | All 11 `.test.tsx` + `ConfigPlugins.test.ts` + `privacyMaskingAudit.test.tsx` pass |
| DB Tests | `npm run test:db` (`jest tests/integration/database`) | Unchanged, 100% pass |
| Clean Prebuild | `npm run prebuild:android` (`npx expo prebuild --platform android --clean`) | Succeeds; `MainApplication.kt` retains `@finzera/flag-secure` & `@finzera/google-drive-auth`; `android/app/build.gradle` retains `@finzera/sqlcipher-openssl-start` & `@finzera/google-drive-auth-start` |
| Metro Bundle | `npx expo export --platform android --clear` *(or `npx expo start --clear`)* | `src/global.css` compiles via Uniwind with zero CSS/oxide errors |
| Android Dev Build | `npx expo run:android` | Clean Gradle build (Reanimated + Worklets + RNGH + SQLCipher + QuickCrypto + Nitro) & boots on device/emulator |
| Android Release Build | `cd android; .\gradlew.bat assembleRelease` | Succeeds without duplicate `.so`, R8, or Hermes errors |

### Manual Runtime QA Checklist (Android Device / Emulator)
- [ ] App startup (`SCR-001` → Onboarding or Home/Lock) with zero redbox/worklet errors.
- [ ] 5-tab navigation (`Home | Transactions | Calendar | Analysis | More`) + stack pushes + Android Back precedence.
- [ ] Theme switching: `Light` ↔ `Dark` ↔ `System` (no flash or stale button colors; dark primary button `#7C3AED` + `#FFFFFF`).
- [ ] All 5 Accent Presets (`violet`, `indigo`, `royalPurple`, `teal`, `emerald`), both Layout Densities, all 3 Font Scales.
- [ ] Accessibility: TalkBack labels, `48dp` touch targets, `accessibilityState` on switches/buttons/tabs, `tabular-nums` alignment.
- [ ] Keyboard overlap inside `AddEditTransactionScreen` & `BottomSheetModal` with `edgeToEdgeEnabled=true`.
- [ ] Safe areas (status bar, notch, gesture bar, 3-button nav bar).
- [ ] App Lock (`SCR-006`): cold-start lock, background return relock, PIN + Biometric prompt, Hardware Back swallow.
- [ ] Privacy masking (`hideBalances`): Home, Accounts, Transactions, sheets, lockscreen notifications, temp unhide cleared on relock.
- [ ] `FLAG_SECURE`: Screenshot & Recents preview blocked on `AppLockScreen`, main screens, **and** open `ConfirmationModal` / `BottomSheetModal`.
- [ ] Financial formatting: INR Indian grouping, multi-currency FX banners, split expenses, Credit Card `Outstanding`/`Available`.

---

## 13. Rollback Strategy (Task 09)

Because financial logic, database code, security services, and feature screens are isolated from Phase 02 infrastructure, **every layer reverts cleanly independently**:

| Layer | Rollback Action | Financial / Security Impact |
|---|---|---|
| **Shared Component Adapters** | `git checkout -- src/shared/components/` (revert individual adapter files) | None — prop APIs unchanged |
| **Theme Adapter (`Uniwind.setTheme`)** | Remove `Uniwind` import & `useEffect` in `src/theme/theme.ts`; `src/theme/tokens.ts` untouched | None |
| **Jest Mocks** | Remove new `moduleNameMapper` entries in `jest.config.js` and delete `tests/helpers/*Mock*` | None |
| **Babel / Metro / CSS** | Delete `babel.config.js`, `metro.config.js`, `src/global.css`, `src/uniwind-types.d.ts`; remove `import '../global.css'` and `GestureHandlerRootView` from `src/app/App.tsx` | None |
| **Dependencies** | `git checkout -- package.json package-lock.json && npm ci` followed by `npm run prebuild:android` | None — SQLCipher/QuickCrypto/DriveAuth pins untouched |

---

## 14. Phase 02 Implementation File Plan (Task 10)

### 14.1 Approved Dependencies for Phase 02
- Install via `npx expo install` (exact Expo 55 pins): `react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, `react-native-gesture-handler@~2.30.0`
- Install via `npm install`: `heroui-native@1.1.2`, `uniwind@1.14.1`, `tailwindcss@4.3.5`, `tailwind-variants@4.2.2`, `tailwind-merge@3.7.3`
- **Excluded:** `expo-blur`, `@lodev09/react-native-true-sheet`, any `expo`/`react-native`/`react` version change.

### 14.2 Files Phase 02 **Must Create**
- `babel.config.js`
- `metro.config.js`
- `src/global.css`
- `src/uniwind-types.d.ts` *(generated by Uniwind Metro plugin)*
- `tests/helpers/herouiNativeMock.tsx`
- `tests/helpers/uniwindMock.ts`
- `tests/helpers/reanimatedMock.ts`
- `tests/helpers/workletsMock.ts`
- `tests/helpers/gestureHandlerMock.tsx`
- `tests/helpers/styleMock.ts`

### 14.3 Files Phase 02 **May Modify**
- `package.json`, `package-lock.json` *(only the approved additions above)*
- `jest.config.js` *(only `moduleNameMapper` additions)*
- `src/app/App.tsx` *(import `../global.css`, wrap in `GestureHandlerRootView`)*
- `src/navigation/RootNavigator.tsx` *(mount `HeroUINativeProvider` inside `NavigationContainer`, keeping `<AppLockScreen visible={isLocked} />` **outside & after** `HeroUINativeProvider`)*
- `src/theme/theme.ts` *(sync `Uniwind.setTheme(resolvedMode)`)*
- `src/theme/tokens.ts` *(only if user approves updating dark violet `primary` button fill to `#7C3AED` alongside a separate accent text token — confirm before editing)*
- `src/shared/components/*` *(only if Phase 02 starts Wave 1 adapter smoke test, otherwise defer adapters to Phase 03)*

### 14.4 Files That **Must NEVER Be Modified**
- `app.json` *(no Expo/plugin changes)*
- `plugins/*` (`withSqlCipherOpenSsl.js`, `withFlagSecure.js`, `withGoogleDriveAuth.js`)
- `src/core/domain/*`, `src/core/session/*` (`SessionStore.ts`, `usePrivacyMask.ts`)
- `src/database/*` (all migrations, repositories, `KeyManager`, `TransactionManager`)
- `src/infrastructure/*` (`crypto/`, `fx/`, `notifications/`, `security/`, `storage/`)
- `src/features/*/domain/*`, `src/features/*/repositories/*`, `src/features/*/use-cases/*`
- `eslint.config.mjs`, `tsconfig.json` *(unless strictly required for `.css` module typing)*
- `tests/integration/*`, `tests/unit/core/*`, `tests/unit/security/securityFoundationCoverage.test.ts`, `tests/unit/plugins/ConfigPlugins.test.ts`

---

## 15. Risk Register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| **R-01** | Android C++/CMake build conflict (`reanimated@4.2.1` + `worklets@0.7.4` + `nitro@0.37.2` + `quick-crypto@1.1.10` + SQLCipher) | Medium | High | Test `npm run prebuild:android` + `assembleDebug` immediately in Phase 02 before touching any UI components. |
| **R-02** | Duplicate `react-native-worklets/plugin` Babel transform | High if copied from web docs | High | Rely on `babel-preset-expo@55.0.25` auto-injection (§7.1). |
| **R-03** | Windows x64 `@tailwindcss/oxide` / `lightningcss` install or Metro CSS compile issue | Low–Medium | Medium | Verify `npx expo export --platform android --clear` right after installing Uniwind. |
| **R-04** | `HeroUINativeProvider` portal obscuring `AppLockScreen` | Low if ordered properly | Critical | Mount `<AppLockScreen>` strictly **outside & after** `<HeroUINativeProvider>`. |
| **R-05** | Separate Android `Dialog` window (`ConfirmationModal`) not inheriting Activity `FLAG_SECURE` | Medium | High | Test screenshot/Recents on real Android device during Phase 02/03 QA; do not introduce `TrueSheet`. |
| **R-06** | Dark mode contrast mismatch on `#7C3AED` button fill vs `#7C3AED` text on `#0B0F1A` (`3.36:1`) | High if flattened | Medium | Keep `--accent` (`#7C3AED`) for button fills and `--accent-text` (`#8B5CF6` = `4.52:1`) for dark-surface text/icons. |
| **R-07** | Jest 11 `.test.tsx` suites breaking on ESM/CSS/native imports | High without mocks | High | Add centralized `moduleNameMapper` mocks in Phase 02 before wrapping components. |
| **R-08** | Non-violet dark accent presets (`indigo`, `teal`, `emerald`) failing white-text contrast | Known (`[VERIFIED]`) | Low–Med | Documented in §8.3; defer palette adjustment pending user sign-off. |
| **R-09** | `tailwindcss@4.3.5` vs Uniwind internal `@tailwindcss/node@4.3.3` patch delta | Low | Low | Check CSS build output; pin `tailwindcss@4.3.3` only if warning/error occurs. |

---

## 16. Open Questions

1. **Dark-mode token split (`tokens.ts`):** Do you approve adding a distinct `primaryTextOnSurface` (or keeping `primary` `#8B5CF6` for dark text/icons while setting solid button fill to `#7C3AED`) inside `src/theme/tokens.ts`?
2. **Non-violet dark accent presets (`teal`, `emerald`, `indigo`):** Leave their existing `tokens.ts` colors untouched during HeroUI migration (recommended for scope discipline), or adjust button foreground contrast in a separate follow-up PR?
3. **`src/uniwind-types.d.ts`:** Should the Uniwind-generated `.d.ts` file be **committed** (so CI `tsc --noEmit` works without running Metro first — recommended) or `.gitignore`d?
4. **`heroui-native` MCP / Skill:** Do you plan to connect `@heroui/native-mcp@latest` before Phase 02 execution?
5. **Existing `ConfirmationModal` `FLAG_SECURE` check:** Should Phase 02 include a manual Android screenshot test of `ConfirmationModal` to confirm whether separate-window `FLAG_SECURE` hardening is warranted as a standalone security ticket?

---

## 17. Phase 02 Readiness Checklist

- [x] Target versions verified on npm registry (`heroui-native@1.1.2`, `uniwind@1.14.1`, `tailwindcss@4.3.5`, `tailwind-variants@4.2.2`, `tailwind-merge@3.7.3`).
- [x] Expo SDK 55 bundled native pins verified (`reanimated@4.2.1`, `worklets@0.7.4`, `gesture-handler@~2.30.0`, `safe-area-context@~5.6.2`, `svg@15.15.3`).
- [x] `babel-preset-expo@55.0.25` auto-injection verified (avoids duplicate worklets plugin crash).
- [x] `metro@0.83.8` & `@expo/metro-config@55.0.27` verified against `uniwind@1.14.1` peers.
- [x] All 36 shared component APIs & 71 consumer files inventoried.
- [x] All 11 `.test.tsx` suites and their hand-rolled mocks inventoried.
- [x] Exact WCAG contrast ratios computed for Light, Dark, and all 5 accent presets.
- [x] Security boundaries (`AppLockScreen`, `FLAG_SECURE`, `hideBalances`, SQLCipher, CNG plugins) verified.
- [x] Rollback strategy & validation gates defined using actual `package.json` scripts.
- [ ] User approves Phase 01 specification and answers §16 Open Questions.

**Phase 02 Readiness Status:** **READY (no hard blockers; awaiting explicit user approval).**

---

## 18. Official Documentation References

1. HeroUI Native Documentation: https://heroui.com/en/docs/native/getting-started
2. HeroUI Native Theming: https://heroui.com/en/docs/native/getting-started/theming
3. HeroUI Native Provider & Portal: https://heroui.com/docs/native
4. Uniwind Documentation (`withUniwindConfig`, `extraThemes`, `Uniwind.setTheme`): https://uniwind.dev/
5. npm — `heroui-native@1.1.2`: https://www.npmjs.com/package/heroui-native
6. npm — `uniwind@1.14.1`: https://www.npmjs.com/package/uniwind
7. Local Repo — `node_modules/expo/bundledNativeModules.json` & `node_modules/babel-preset-expo`
8. Local Repo — `docs/heroui-migration/PHASE-00-AUDIT.md`

---

*End of Phase 01 Integration Specification. Stopping here — awaiting explicit approval before starting Phase 02.*
