# Finzera — Phase 05: Advanced Components Migration & UI Consistency Plan (Audit Only)

> **Status:** **AUDIT COMPLETE — AWAITING EXPLICIT APPROVAL** *(No application source code, dependencies, configs, or builds modified)*  
> **Repository:** `https://github.com/ezhilselvan1109/finzera`  
> **Branch:** `ui` (HEAD `6720d66`, synced with `origin/ui`, preserving all uncommitted Phase 04 changes)  
> **Audit Date:** 2026-12-31  
> **Locked Stack:** `expo@55.0.32`, `react-native@0.83.10`, `react@19.2.0`, `heroui-native@1.0.11`, `tailwind-variants@3.2.2`, `uniwind@1.14.1`, `tailwindcss@4.3.5`, `tailwind-merge@3.7.3`, `react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, `react-native-gesture-handler@2.30.1`.  
> **Prerequisites:** [PHASE-00-AUDIT.md](./PHASE-00-AUDIT.md), [PHASE-01-INTEGRATION-SPECIFICATION.md](./PHASE-01-INTEGRATION-SPECIFICATION.md), [PHASE-02-IMPLEMENTATION-REPORT.md](./PHASE-02-IMPLEMENTATION-REPORT.md), [PHASE-03-MIGRATION-REPORT.md](./PHASE-03-MIGRATION-REPORT.md), [PHASE-04-MIGRATION-PLAN.md](./PHASE-04-MIGRATION-PLAN.md), [PHASE-04-MIGRATION-REPORT.md](./PHASE-04-MIGRATION-REPORT.md)

### Tooling Disclosure
- `/heroui-native` Agent Skill and `@heroui/native-mcp` are **not installed/connected** in this session. All HeroUI `1.0.11` component availability and prop signatures were verified directly against `node_modules/heroui-native/src/components/`.

---

## 1. Repository & Inventory Verification

### 1.1 Git State (Verified Before Audit)
- **Branch:** `ui`
- **HEAD:** `6720d66` (`feat(ui): migrate 12 shared components to HeroUI Native adapters and fix boot provider (Phase 03)`)
- **Uncommitted Phase 04 Changes (All Preserved Untouched):**
  - Modified (9): `src/shared/components/{AmountInput,CurrencyPickerSheet,EmptyState,FloatingActionButton,ReportChartCard,SectionHeader,StateBanner}.tsx`, `tests/helpers/herouiNativeMock.tsx`, `tests/unit/ui/herouiAdapters.test.tsx`
  - Untracked (2): `docs/heroui-migration/PHASE-04-MIGRATION-PLAN.md`, `docs/heroui-migration/PHASE-04-MIGRATION-REPORT.md`

### 1.2 Shared Component Count Reconciliation (`src/shared/components/`)
Verified **37 files** total (`index.ts` + **36 exported shared components** — zero new components added since Phase 04):

| Group | Count | Notes |
|---|---:|---|
| HeroUI-backed (Phase 03) | 12 | `AppButton`, `IconButton`, `ListCard`, `MetricCard`, `StatusPill`, `FilterChipGroup`, `AppInput`, `SearchField`, `AppSwitch`, `SegmentedControl`, `SettingsRow`, `SelectDropdown` |
| HeroUI-backed (Phase 04) | 6 | `CurrencyPickerSheet`, `StateBanner`, `EmptyState`, `ReportChartCard`, `FloatingActionButton`, `SectionHeader` |
| Custom Domain Input (Phase 04 polish) | 1 | `AmountInput` *(uses `herouiAdapter.accentText`; minor-unit parser retained)* |
| **Remaining Custom Components Audited in Phase 05** | **17** | Exact list confirmed against Phase 05 prompt |
| **Total Exported Components** | **36** | `12 + 6 + 1 + 17 = 36` |

### 1.3 Verified `heroui-native@1.0.11` Available Primitives (43 directories)
`accordion`, `alert`, `avatar`, `bottom-sheet`, `button`, `card`, `checkbox`, `chip`, `close-button`, `control-field`, `description`, `dialog`, `field-error`, `glass-view`, `input`, `input-group`, `input-otp`, `label`, `link-button`, `list-group`, `menu`, `popover`, `pressable-feedback`, `radio`, `radio-group`, `scroll-shadow`, `search-field`, `select`, `separator`, `skeleton`, `skeleton-group`, `slider`, `spinner`, `sub-menu`, `surface`, `switch`, `tabs`, `tag-group`, `text`, `text-area`, `text-field`, `theme-background`, `toast`.

**Notable Gaps Confirmed in `1.0.11`:** No `Calendar`, no `DatePicker`, no `TimePicker`, no determinate `ProgressBar`, no `BottomTabBar`, no `ErrorBoundary`, no `Icon` library, and no `LinearGradient` primitive.

---

## 2. Classification Summary (17 Remaining Custom Components + `AmountInput`)

| Classification | Count | Components |
|---|---:|---|
| **A. Direct HeroUI migration** | **0** | Phases 03 & 04 already migrated all true 1:1 equivalents. |
| **B. HeroUI composition with custom logic** | **4 recommended + 1 optional/benchmark** | **Recommended:** `UndoSnackbar`, `TimePickerField`, `FxConversionBanner`, `FxRateDetailSheet` · **Optional (perf check):** `TransactionRow` |
| **C. Retain custom implementation** | **12** (+ `AmountInput` = **13** non-HeroUI-backed) | **Security/Boot (3):** `BottomSheetModal`, `ConfirmationModal`, `LoadingScreen` · **Resilience/Zero Equivalent/Chrome (9):** `ErrorBoundary`, `ProgressBar`, `DatePickerField`, `AppIcon`, `KeyValueRow`, `BottomTabBar`, `PageSurface`, `GradientHeader`, `GradientSurface` · **Domain Input (1):** `AmountInput` |
| **D. Deferred (unused HeroUI `1.0.11` primitives)** | *(7 library primitives)* | `Toast` (security/portal blocked), `Dialog`, `Popover`, `Menu`, `Separator`, `Skeleton`, `Accordion` (no current consumer requirement) |

---

## 3. Complete Component-by-Component Audit Matrix

| # | Component | Lines | Consumers | Current Implementation / Logic | HeroUI `1.0.11` Equivalent | Class | Risk | Decision / Notes |
|---:|---|---:|---:|---|---|---|---|---|
| 1 | `DatePickerField` | 99 | 14 | `±1 day` stepper row; `parseLocalDate`, `addDaysToLocalDate`, `minDate`/`maxDate`, `LocalDateFormatter` (`DD/MM/YYYY`, etc.). No modal. | **None** | **C** | Low | Retain custom. Optional tiny consistency polish: `herouiAdapter.accentText` on calendar icon (no visual change for default Violet). |
| 2 | `TimePickerField` | 248 | 4 | `±15m` stepper row + custom `BottomSheetModal` containing 24-hour & 12-minute grid cells, `Set Now`, `12h`/`24h` `LocalDateFormatter`. | `Chip` (`variant="soft"`) for hour/minute preset cells inside existing `BottomSheetModal` | **B** | Low | Compose grid cells with HeroUI `Chip` + `Chip.Label`; keep `parseHHmm`, `formatHHmm`, `±15m` steppers, `Set Now`, `12h`/`24h` formatting, and custom `BottomSheetModal` untouched. |
| 3 | `BottomSheetModal` | 366 | 24 | Custom JS portal store (`BottomSheetPortalProvider disabled={isLocked}`), `useKeyboardOverlap`, `BackHandler`, safe-area footer, `<Modal>` fallback. | `BottomSheet` (uses optional `@gorhom/bottom-sheet` — not installed) | **C** | **Critical (Security)** | **Must retain custom.** Verified `FLAG_SECURE` `0`-byte screencap on OPPO `CPH2269` & gated by `isLocked`. |
| 4 | `ConfirmationModal` | 216 | 20 | RN `<Modal>`, `BackHandler`, tone badge (`resolveToneColors`), optional `requireCheckboxText`, `AppButton` actions. | `Dialog` (`FullWindowOverlay` portal) | **C** | **Critical (Security)** | **Must retain custom.** Separate `ty=APPLICATION` window verified `FLAG_SECURE` `0`-byte screencap on OPPO `CPH2269`. |
| 5 | `ProgressBar` | 82 | 9 | Clamped `0–100%` determinate bar with `accessibilityRole="progressbar"`, `accessibilityValue`, `tabular-nums` label. | **None** (`Slider` is interactive input, not progress) | **C** | Low | Retain custom. No determinate bar in `heroui-native@1.0.11`. |
| 6 | `UndoSnackbar` | 102 | 4 | In-flow elevated row; `AccessibilityInfo.announceForAccessibility`, `setTimeout(durationMs=8000)`, `onUndo`, `onDismiss`, `accessibilityLiveRegion="polite"`, `48dp` Undo target. | `Surface` (`variant="secondary"`, `background={null}`) + `LinkButton` (`LinkButton.Label`) — **NOT `Toast`** | **B** | Low (if `Toast` avoided) | Compose visual shell with `Surface` + `LinkButton` (`herouiAdapter.accentText`). Keep timing, `AccessibilityInfo`, visibility lifecycle, and inline layout custom. **Do NOT add `ToastProvider` or `PortalHost`.** |
| 7 | `ErrorBoundary` | 59 | 1 (`App.tsx`) | React class component catching runtime errors, `redactText`, static `AppTheme` (works outside hooks/providers). | **None** | **C** | **High (Resilience)** | **Must retain custom.** Must stay independent of HeroUI so crashes inside HeroUI itself are caught safely. |
| 8 | `TransactionRow` | 144 | 7 | Semantic `INCOME`/`EXPENSE`/`TRANSFER`/`ADJUSTMENT` badge, dual-currency `tabular-nums` amounts, optional `Pressable` (`minHeight: 56dp`). | `PressableFeedback` (`Highlight` or `scale`) when `onPress` provided | **B** *(optional)* | Medium (List perf) | **Optional / benchmark first:** `PressableFeedback` allocates 3 Reanimated `SharedValue`s + width/height measurement per row. Only migrate if `TransactionsListScreen` scrolling remains smooth on OPPO `CPH2269`; otherwise keep RN `Pressable`. Note: `ADJUSTMENT` neutral tone uses `tokens.colors.primary` on `surfaceAlt` (`#1E2538` dark — inspect contrast visually on device). |
| 9 | `KeyValueRow` | 58 | 25 | Minimal 2-column flex row (`label`, `value`, optional `tabular-nums`). | **None** | **C** | Low | Retain custom. Adding a wrapper yields zero UX benefit and extra overhead across dense cards. |
| 10 | `FxConversionBanner` | 185 | 13 | FX freshness banner (`StatusPill`, `AppButton`, `AppIcon`, `tabular-nums` rate summary, optional `onPressDetails` / manual / refresh actions). | `Surface` (`background={null}`) for outer frame (+ optional `PressableFeedback` for details tap) | **B** | Low–Medium (FX display) | Compose outer frame with `Surface`; preserve 100% of `getFreshnessBadge`, `tabular-nums`, `StatusPill`, `AppButton`, and callback contracts. Zero FX math touched. |
| 11 | `FxRateDetailSheet` | 184 | 3 | Custom `BottomSheetModal` showing FX provenance metadata (`StatusPill`, `KeyValueRow`, `AppButton`, `BR-FIN-019` read-only snapshot notice). | `Surface` (`variant="tertiary"`, `background={null}`) for inner metadata card | **B** | Low | Compose inner metadata box (`styles.card`) with `Surface`. Keep custom `BottomSheetModal`, `KeyValueRow`, `StatusPill`, `AppButton`, and snapshot copy untouched. |
| 12 | `AppIcon` | 504 | 46 | Self-contained 63-icon `react-native-svg` vector map; `default:` falls back cleanly to `'info'` glyph; `accessible={Boolean(accessibilityLabel)}`. | **None** | **C** | Low | Retain custom. Zero external icon font dependency. |
| 13 | `BottomTabBar` | 114 | 1 (`WorkspaceShellScreen`) | Canonical 5-tab navigation shell (`Home`, `Transactions`, `Calendar`, `Analysis`, `More`), `tablist`/`tab` roles, `48dp` targets, safe-area inset. | **None** (`Tabs` is inline segmented control, not bottom nav) | **C** | Medium (Nav) | Retain custom. Preserves existing shell navigation and `48dp` touch targets. |
| 14 | `PageSurface` | 126 | 40 | Safe-area, `-14px` header overlap rounding, `useKeyboardOverlap`, `ScrollView`, optional `stickyFooter`, iOS `KeyboardAvoidingView`. | **None** | **C** | Medium (Layout) | Retain custom. Core screen layout contract across 40 files. |
| 15 | `GradientHeader` | 172 | 41 | Brand mark (`F Finzera`), back button (`48dp`), title/subtitle, `rightSlot`, `GradientSurface`, safe-area top inset. | **None** | **C** | Low | Retain custom. Finzera brand chrome. |
| 16 | `GradientSurface` | 39 | 8 | Thin `expo-linear-gradient` wrapper backed by `getGradientConfig(tokens, preset)`. | **None** | **C** | Low | Retain custom. Preserves `expo-linear-gradient` presets. |
| 17 | `LoadingScreen` | 77 | 1 (`DatabaseProvider`) | Pre-portal vault boot screen with splash badge + RN `ActivityIndicator` (`herouiAdapter.accentText`). | *(Reverted from `Spinner` in Phase 03)* | **C** | **Critical (Boot Crash)** | **Must retain custom.** Renders **outside** `<PortalHost>` during DB boot; RN `ActivityIndicator` guarantees instant boot and avoids context coupling (Phase 03 fix). |
| *(Ref)* | `AmountInput` | 137 | 13 | Custom minor-unit decimal parser (`getCurrencyMinorUnitsDecimals`) + `tabular-nums`. Already updated in Phase 04 to use `herouiAdapter.accentText`. | **None** | **C** | High (Financial) | Retain custom (already polished in Phase 04). Never alter minor-unit parsing. |

---

## 4. Consumer Analysis (Recommended Batch B Components)

| Component | Total Consumers | Consumer Files |
|---|---:|---|
| `UndoSnackbar` | 4 | `src/features/categories/screens/CategoriesScreen.tsx`, `src/features/home/screens/HomeScreen.tsx`, `src/features/notifications/screens/NotificationsScreen.tsx`, `src/features/transactions/screens/TransactionsListScreen.tsx` |
| `TimePickerField` | 4 | `src/features/accounts/components/BalanceAdjustmentSheet.tsx`, `src/features/notifications/screens/NotificationsScreen.tsx`, `src/features/transactions/components/RecordRefundSheet.tsx`, `src/features/transactions/screens/AddEditTransactionScreen.tsx` |
| `FxRateDetailSheet` | 3 | `src/features/accounts/screens/AccountDetailsScreen.tsx`, `src/features/fx/components/FxRatesManagerModal.tsx`, `src/features/transactions/screens/TransactionDetailsScreen.tsx` |
| `FxConversionBanner` | 13 | 13 FX/transaction/account/budget/wealth screens & sheets (already consumes HeroUI `StatusPill` + `AppButton`) |
| `TransactionRow` *(optional)* | 7 | `AccountDetailsScreen`, `BudgetDetailsScreen`, `CalendarScreen`, `DayViewScreen`, `HomeScreen`, `CustomDateViewScreen`, `TransactionsListScreen` |

**Expected Consumer Edits:** **`0` files** — all public component names, props, callbacks, and exports remain 100% unchanged.

---

## 5. Security, Resilience & Financial-Domain Risk Assessment

### 5.1 Security Risks (Hard Boundaries Preserved)
- **Zero Portal / Provider Changes:** `HeroUINativeProviderRaw` stays in `src/app/App.tsx`; the single singleton `<PortalHost />` stays in `src/navigation/RootNavigator.tsx` **strictly before** `<AppLockScreen visible={isLocked} />`.
- **No `ToastProvider`:** `UndoSnackbar` must NOT use HeroUI `Toast` (`ToastProvider` introduces a global overlay layer and extra portal risk).
- **No Native Sheet / Dialog Replacement:** `BottomSheetModal` and `ConfirmationModal` remain custom (`FLAG_SECURE` verified `0`-byte screencap on OPPO `CPH2269`, including `ConfirmationModal`'s separate `ty=APPLICATION` window).
- **No `LoadingScreen` Spinner Swap:** Keep RN `ActivityIndicator` to avoid repeating Phase 03's `globalIsAllAnimationsDisabled` boot crash.
- **No `ErrorBoundary` Replacement:** Keeps crash fallback independent of HeroUI.
- **Recents Privacy & SQLCipher:** Zero changes to `withFlagSecure`, `withSqlCipherOpenSsl`, `plugins/`, `app.json`, or `src/database/`.

### 5.2 Financial-Domain Risks
- **`AmountInput`:** Strictly untouched — minor-unit decimal enforcement (`getCurrencyMinorUnitsDecimals`) stays intact.
- **`TransactionRow`:** Zero changes to sign logic, dual-currency display, `tabular-nums`, or `ADJUSTMENT` semantics.
- **`FxConversionBanner` & `FxRateDetailSheet`:** Visual frame composition only — zero changes to `FxFreshnessStatus`, precedence rules, manual override callbacks, or immutable `BR-FIN-019` snapshot behavior.
- **`DatePickerField` & `TimePickerField`:** Zero changes to `LocalDate`, `minDate`/`maxDate`, `parseHHmm`, `formatHHmm`, or `LocalDateFormatter`.
- **Note on Dark-Mode Contrast:** Existing `src/theme/tokens.ts` stays untouched. Solid button fills use `herouiAdapter.accent` (`#7C3AED` dark Violet = `5.70:1` w/ `#FFFFFF`); accent text/icons use `herouiAdapter.accentText` (`#8B5CF6` on `#0B0F1A` = `4.52:1`). Minor visual check recommended on OPPO for `TransactionRow` `ADJUSTMENT` neutral tone (`tokens.colors.primary` on `#1E2538` `surfaceAlt`).

### 5.3 Performance Consideration (`TransactionRow`)
- `PressableFeedback` in `heroui-native@1.0.11` uses 3 Reanimated `SharedValue`s plus dynamic layout sizing (`containerWidth`, `containerHeight`) on each mounted row. On long scrolling ledgers (`TransactionsListScreen`), this may introduce measurable mount overhead compared to plain RN `Pressable`. Therefore `TransactionRow` is split into an **optional Batch 3** so it can be skipped or rolled back independently if scrolling smoothness drops on OPPO `CPH2269`.

---

## 6. Recommended Implementation Batches (After Approval)

### Batch 1 — Safe Visual Compositions (Zero List-Perf or Security Risk)
1. **`UndoSnackbar`** (`src/shared/components/UndoSnackbar.tsx`): Compose container with HeroUI `Surface` (`variant="secondary"`, `background={null}`) and Undo action with HeroUI `LinkButton` (`LinkButton.Label`, `herouiAdapter.accentText`, `48dp` target). Preserve `AccessibilityInfo.announceForAccessibility`, `setTimeout(durationMs)`, and `accessibilityLiveRegion="polite"`. *(No `ToastProvider`.)*
2. **`FxRateDetailSheet`** (`src/shared/components/FxRateDetailSheet.tsx`): Compose inner metadata card (`styles.card`) with HeroUI `Surface` (`variant="tertiary"`, `background={null}`). Preserve custom `BottomSheetModal`, `KeyValueRow`, `StatusPill`, `AppButton`, and `BR-FIN-019` logic.
3. **`FxConversionBanner`** (`src/shared/components/FxConversionBanner.tsx`): Compose outer banner frame with HeroUI `Surface` (`background={null}`). Preserve freshness logic, `tabular-nums`, `StatusPill`, `AppButton`, and callbacks.

### Batch 2 — Picker Sub-Control Composition
4. **`TimePickerField`** (`src/shared/components/TimePickerField.tsx`): Replace hour (`24`) and minute (`12`) grid cell `Pressable`s inside the existing custom `BottomSheetModal` with HeroUI `Chip` (`variant="soft"` / `primary` selected tint, `herouiAdapter.accentText`). Preserve `parseHHmm`, `formatHHmm`, `±15m` steppers, `Set Now`, `12h`/`24h` formatting, and custom `BottomSheetModal`.

### Batch 3 — Optional Interaction Polish (Benchmark Required)
5. **`TransactionRow`** *(optional, approve explicitly)*: Replace outer `Pressable` (when `onPress` is defined) with HeroUI `PressableFeedback` + `PressableFeedback.Highlight`. Benchmark scroll feel in `TransactionsListScreen` on OPPO `CPH2269`; revert to plain `Pressable` if any jitter appears.

### Expected Files to Change (If Approved)
- **Modified (`src/shared/components/`):** `UndoSnackbar.tsx`, `FxRateDetailSheet.tsx`, `FxConversionBanner.tsx`, `TimePickerField.tsx` *(+ optionally `TransactionRow.tsx`)*
- **Modified (Tests):** `tests/helpers/herouiNativeMock.tsx` *(only if `PressableFeedback` is added in Batch 3; `Surface`, `Chip`, `LinkButton` mocks already exist!)*, `tests/unit/ui/herouiAdapters.test.tsx` *(add Phase 05 unit assertions)*
- **Created (Post-Implementation):** `docs/heroui-migration/PHASE-05-MIGRATION-REPORT.md`
- **Zero changes expected to:** `package.json`, `package-lock.json`, `app.json`, `plugins/`, `src/theme/tokens.ts`, `src/app/`, `src/navigation/`, `src/database/`, `src/core/`, `src/infrastructure/`, `src/features/`, `tsconfig.json`, `eslint.config.mjs`.

*(Note: After Phase 05, total HeroUI-backed shared components would be **22 / 36** — or **23 / 36** with optional `TransactionRow` — with all remaining 13–14 components intentionally custom for verified security, resilience, domain, or zero-equivalent reasons.)*

---

## 7. Testing & Validation Strategy (For Implementation Execution)

1. **Unit Tests:** Extend `tests/unit/ui/herouiAdapters.test.tsx` covering:
   - `UndoSnackbar`: `Surface` + `LinkButton`, `onUndo`, `onDismiss` timer cleanup, `accessibilityLiveRegion="polite"`, `durationMs` behavior, `visible=false` returns `null`.
   - `FxRateDetailSheet`: `Surface` inner card inside custom `BottomSheetModal`, read-only snapshot hides actions, `onOverrideManual` / `onRefreshRates` / `onClearManual`.
   - `FxConversionBanner`: `Surface` container, `CONVERTED` vs `UNAVAILABLE` tones, freshness badges, `tabular-nums`, action callbacks.
   - `TimePickerField`: `Chip` hour/minute selection, `12h`/`24h` formatting, `±15m` stepping, `Set Now`.
   - `TransactionRow` *(if Batch 3 approved)*: signed colors, dual-currency `tabular-nums`, press callback, non-pressable variant.
2. **Static & Suite Gates:** `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=2` *(compare against Phase 04 baseline: `51/52` suites, `164/165` tests; only pre-existing date-sensitive `tests/unit/fx/fxProvidersAndUseCases.test.ts:257` failing)*.
3. **Bundle & Native Build:** `npx expo export --platform android --output-dir .expo/phase05-export --clear` (clean temp dir afterward), then incremental `gradlew.bat -p android assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon --max-workers=2` via `C:\AndroidSDK` (skip `--clean` prebuild since native deps/`app.json` stay unchanged).
4. **Live OPPO `CPH2269` QA:** Install Release APK, verify cold start, all 5 tabs, `UndoSnackbar`, `TimePickerField` sheet, `FxConversionBanner`, `FxRateDetailSheet`, `BottomSheetModal`, `ConfirmationModal`, `FLAG_SECURE` (`0`-byte screencap), Recents privacy, SQLCipher schema v3, and `0` `logcat` errors. Record hands-on visual/PIN/CRUD checks honestly as `NOT TESTED` if not executed manually.

---

## 8. Deferred HeroUI `1.0.11` Primitives & Future Considerations

| Primitive | Reason Deferred |
|---|---|
| `Toast` / `ToastProvider` | Security & overlay-layering policy forbids extra global portal/overlay providers above or alongside `AppLockScreen`. |
| `Dialog` | `ConfirmationModal` is `FLAG_SECURE`-verified in its current separate `ty=APPLICATION` window. |
| `Popover` / `Menu` / `SubMenu` | No active consumer requires floating contextual popovers; bottom-sheet modes reference uninstalled `@gorhom/bottom-sheet`. |
| `Separator` | Existing `1px` `View` hairlines using `tokens.colors.divider` are simpler and zero-overhead. |
| `Skeleton` / `Accordion` | No current shared component contract requires them. |

---

## 9. Blockers & Open Approvals Needed

- **Blockers:** **None.** Zero dependency, build, or security blockers exist for Batches 1–2.
- **Decisions Requested Before Implementation:**
  1. Approve **Batch 1** (`UndoSnackbar`, `FxRateDetailSheet`, `FxConversionBanner`) + **Batch 2** (`TimePickerField`)?
  2. Include or skip optional **Batch 3** (`TransactionRow` with `PressableFeedback`)?
  3. Confirm you want Phase 04's existing uncommitted files kept on `ui` (or committed separately before Phase 05 implementation begins).

---

*End of Phase 05 Migration Plan (Audit Only). Zero application source code, dependencies, or configs were modified. Stopping here and waiting for explicit approval.*
