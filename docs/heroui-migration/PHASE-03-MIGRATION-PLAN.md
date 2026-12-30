# Finzera — Phase 03: HeroUI Native Shared Component Migration Plan

> **Date:** 2026-12-31  
> **Branch:** `ui` (`4f212fb`)  
> **Foundation:** `heroui-native@1.0.11`, `tailwind-variants@3.2.2`, `uniwind@1.14.1`, `tailwindcss@4.3.5`, `react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, `react-native-gesture-handler@2.30.1`  
> **Authoritative Theme:** `src/theme/tokens.ts` + `src/theme/herouiAdapter.ts`  
> **Security Baseline:** `AppLockScreen` outside & after `HeroUINativeProvider`; `BottomSheetModal` & `ConfirmationModal` custom & `FLAG_SECURE`-verified on OPPO `CPH2269`.

---

## 1. Architecture & Adapter-First Strategy

- **Zero Breaking Public APIs:** Every migrated file under `src/shared/components/` keeps its exact filename, barrel export (`src/shared/components/index.ts`), prop interfaces, callbacks, controlled state, and accessibility contracts.
- **Zero Feature Screen Churn:** All 71 importing consumer files (`app`: 2, `navigation`: 2, `features/*`: 67 across 21 directories) remain untouched.
- **Authoritative Finzera Tokens:** Every adapter reads `useAppTheme()` (`tokens` + `herouiAdapter`) so **all 5 accent presets, 2 layout densities, 3 font scales, Light/Dark modes, dark Violet `#7C3AED` button fill vs `#8B5CF6` accent text, gradients, and `tabular-nums`** remain preserved with zero hardcoded colors.
- **No Unapproved Dependencies:** Uses only `heroui-native@1.0.11` primitives verified directly against `node_modules/heroui-native/lib/typescript/`.

---

## 2. Complete 36-Component Migration Inventory

| # | Component | Import Path | Consumers | HeroUI `1.0.11` Mapping | Classification | Batch | Initial Status |
|---:|---|---|---:|---|---|---|---|
| 1 | `AppButton` | `@shared/components` | 53 | `Button`, `Button.Label`, `Spinner` | Adapter | 1 | Pending |
| 2 | `IconButton` | `@shared/components` | 15 | `Button` (`isIconOnly`) | Adapter | 1 | Pending |
| 3 | `ListCard` | `@shared/components` | 44 | `Card` | Adapter | 1 | Pending |
| 4 | `MetricCard` | `@shared/components` | 9 | `Card` | Custom + HeroUI composition | 1 | Pending |
| 5 | `StatusPill` | `@shared/components` | 39 | `Chip`, `Chip.Label` | Adapter (preserves `resolveToneColors`) | 1 | Pending |
| 6 | `FilterChipGroup` | `@shared/components` | 12 | `Chip`, `Chip.Label` | Adapter | 1 | Pending |
| 7 | `LoadingScreen` | `@shared/components/LoadingScreen` | 1 | `Spinner` | Custom + HeroUI composition | 1 | Pending |
| 8 | `AppInput` | `@shared/components` | 26 | `TextField`, `Label`, `Input`, `TextArea`, `FieldError`, `Description` | Adapter | 2 | Pending |
| 9 | `SearchField` | `@shared/components` | 3 | `Input` | Custom + HeroUI composition | 2 | Pending |
| 10 | `AppSwitch` | `@shared/components` | 15 | `Switch` | Adapter | 2 | Pending |
| 11 | `SegmentedControl` | `@shared/components` | 23 | `Tabs`, `Tabs.List`, `Tabs.Trigger`, `Tabs.Label` | Adapter | 3 | Pending |
| 12 | `SettingsRow` | `@shared/components` | 5 | `ListGroup`, `ListGroup.Item`, `ItemPrefix`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemSuffix` | Adapter | 3 | Pending |
| 13 | `SelectDropdown` | `@shared/components` | 5 | `ListGroup`, `ListGroup.Item` inside custom `BottomSheetModal` | Custom + HeroUI composition | 3 | Pending |
| 14 | `BottomSheetModal` | `@shared/components` | 24 | Deferred (`@gorhom/bottom-sheet` not installed; security-locked) | Retain Custom | 4 | Retained |
| 15 | `ConfirmationModal` | `@shared/components` | 20 | Deferred (`Dialog` separate security gate) | Retain Custom | 4 | Retained |
| 16 | `StateBanner` | `@shared/components` | 56 | Uses migrated `AppButton` + `StatusPill` indirectly | Retain Custom | 4 | Retained |
| 17 | `UndoSnackbar` | `@shared/components` | 4 | Policy: avoid generic `Toast` | Retain Custom | 4 | Retained |
| 18 | `ProgressBar` | `@shared/components` | 9 | No determinate bar in `1.0.11` | Retain Custom | 4 | Retained |
| 19 | `EmptyState` | `@shared/components` | 33 | Uses migrated `AppButton` indirectly | Retain Custom | 4 | Retained |
| 20 | `ErrorBoundary` | `@shared/components` | 1 | Class boundary; must stay UI-lib independent | Retain Custom | 4 | Retained |
| 21 | `AmountInput` | `@shared/components` | 13 | Domain-specific minor-unit parser & currency pill | Retain Custom | 5 | Retained |
| 22 | `DatePickerField` | `@shared/components` | 14 | Format prefs & date bounds | Retain Custom | 5 | Retained |
| 23 | `TimePickerField` | `@shared/components` | 4 | `12h`/`24h` adaptive sheet picker | Retain Custom | 5 | Retained |
| 24 | `CurrencyPickerSheet` | `@shared/components` | 3 | Searchable ISO-4217 sheet | Retain Custom | 5 | Retained |
| 25 | `FxConversionBanner` | `@shared/components` | 13 | FX rate freshness/manual override UI | Retain Custom | 5 | Retained |
| 26 | `FxRateDetailSheet` | `@shared/components` | 3 | FX audit provenance sheet | Retain Custom | 5 | Retained |
| 27 | `AppIcon` | `@shared/components` | 46 | Self-contained SVG icon map | Retain Custom | 5 | Retained |
| 28 | `BottomTabBar` | `@shared/components` | 1 | 5-tab `WorkspaceShell` navigation bar | Retain Custom | 5 | Retained |
| 29 | `FloatingActionButton` | `@shared/components` | 12 | `56dp` circular FAB w/ keyboard/inset offset | Retain Custom | 5 | Retained |
| 30 | `TransactionRow` | `@shared/components` | 7 | Non-color `+`/`-`/`⇄` dual-currency financial row | Retain Custom | 5 | Retained |
| 31 | `ReportChartCard` | `@shared/components` | 3 | SVG chart wrapper | Retain Custom | 5 | Retained |
| 32 | `KeyValueRow` | `@shared/components` | 25 | Financial `tabular-nums` row | Retain Custom | 5 | Retained |
| 33 | `PageSurface` | `@shared/components` | 40 | Safe-area, overlap header, keyboard overlap | Retain Custom | 5 | Retained |
| 34 | `SectionHeader` | `@shared/components` | 29 | Lightweight layout header | Retain Custom | 5 | Retained |
| 35 | `GradientHeader` | `@shared/components` | 41 | `expo-linear-gradient` brand chrome | Retain Custom | 5 | Retained |
| 36 | `GradientSurface` | `@shared/components` | 8 | `expo-linear-gradient` brand surface | Retain Custom | 5 | Retained |

**Summary:** **13 HeroUI-powered adapters/compositions** across Batches 1–3; **23 retained custom** (including `EmptyState` & `StateBanner`, which automatically gain HeroUI primitives transitively via `AppButton` & `StatusPill`!).

---

## 3. Security Risks & Guardrails

- **No portal changes:** `AppLockScreen` stays outside & after `HeroUINativeProvider` (`toast: false`).
- **No `BottomSheetModal` / `ConfirmationModal` replacement:** Both remain custom and retain verified OPPO `CPH2269` `FLAG_SECURE` (`0`-byte screencap + `mIsRealSnapshot=false`).
- **Zero changes to:** `src/database/*`, `src/core/domain/*`, `src/core/session/*`, `src/infrastructure/*`, `plugins/*`, `src/features/*/domain/*`, `src/features/*/repositories/*`, `src/features/*/use-cases/*`.

---

## 4. Verification & Testing Strategy

- **After each batch:** `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=2` (baseline: `typecheck=0`, `lint=0`, `50/51` Jest suites — only pre-existing `tests/unit/fx/fxProvidersAndUseCases.test.ts:257` failing).
- **New unit tests:** Add `tests/unit/ui/herouiAdapters.test.tsx` verifying all 13 migrated adapters (rendering, variants, disabled/loading states, controlled callbacks, `accessibilityRole`/`Label`/`State`, and dark-mode Violet `#7C3AED` button fill vs `#8B5CF6` text).
- **Milestone build:** Android Metro export (`npx expo export --platform android --clear`) + `npm run prebuild:android` + `gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` via `C:\AndroidSDK`.
- **Device QA:** Install & verify live on connected **OPPO `CPH2269`** (`FLAG_SECURE`, 5 tabs, `BottomSheetModal`, `ConfirmationModal`, `logcat`).
