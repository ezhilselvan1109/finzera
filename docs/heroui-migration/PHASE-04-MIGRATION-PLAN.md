# Finzera — Phase 04: Advanced Components, Overlays & Interaction Migration Plan

> **Date:** 2026-12-31  
> **Branch:** `ui` (`6720d66`)  
> **Locked Stack:** `heroui-native@1.0.11`, `tailwind-variants@3.2.2`, `uniwind@1.14.1`, `tailwindcss@4.3.5`, `react-native-reanimated@4.2.1`, `react-native-worklets@0.7.4`, `react-native-gesture-handler@2.30.1`  
> **Security Baseline:** `HeroUINativeProviderRaw` in `src/app/App.tsx`; single `<PortalHost />` strictly before `<AppLockScreen />` in `src/navigation/RootNavigator.tsx`; `ToastProvider` omitted; `BottomSheetModal` and `ConfirmationModal` custom & `FLAG_SECURE`-verified on OPPO `CPH2269`.

---

## 1. Phase 04 Scope & Strategy

Phase 04 evaluates all **24 remaining custom shared components** from Phase 03 across 5 batches, migrating only where HeroUI Native `1.0.11` adds real consistency, interaction feedback, or accessibility value without sacrificing domain behavior, performance, or security.

### Phase 04 Upgrades (6 Components + 1 Theme Consistency Polish)
| Batch | Component | Consumers | HeroUI `1.0.11` Primitive(s) | Reason |
|---|---|---:|---|---|
| 1 | `CurrencyPickerSheet` | 3 | `ListGroup`, `ListGroup.Item` (inside custom `BottomSheetModal`) | Aligns currency option rows with `SettingsRow` & `SelectDropdown` |
| 1 | `AmountInput` *(polish)* | 13 | Custom (uses `herouiAdapter.accentText`) | Dark-mode Violet accent text contrast alignment |
| 3 | `StateBanner` | 56 | `Alert`, `Alert.Indicator`, `Alert.Content`, `Alert.Title`, `Alert.Description` | Unifies status/error feedback with HeroUI semantic `Alert` |
| 3 | `EmptyState` | 33 | `Card` | Matches `ListCard`/`MetricCard` surface language |
| 4 | `ReportChartCard` | 3 | `Card` | Matches card surface language around SVG charts |
| 5 | `FloatingActionButton` | 12 | `Button` (`isIconOnly`, `feedbackVariant="scale"`) | Consistent spring press feedback + `#7C3AED` dark Violet button fill (`5.70:1`) |
| 5 | `SectionHeader` | 29 | `LinkButton`, `LinkButton.Label` | Consistent highlight press feedback + `48dp` target on section actions |

### Retained Custom Components (17 Components)
| Batch | Component(s) | Reason Retained |
|---|---|---|
| 1 | `DatePickerField`, `TimePickerField` | Regional `dateFormat`/`timeFormat`, `minDate`/`maxDate`, `12h`/`24h` adaptive picker; zero new native deps |
| 2 | `BottomSheetModal`, `ConfirmationModal` | Security-locked; `FLAG_SECURE` verified `0`-byte screencap on OPPO `CPH2269` (separate `ty=APPLICATION` window included) |
| 3 | `ProgressBar`, `UndoSnackbar`, `ErrorBoundary` | No determinate bar in `1.0.11`; `ToastProvider` disabled for security/UX policy; `ErrorBoundary` must stay UI-lib independent |
| 4 | `TransactionRow`, `KeyValueRow`, `FxConversionBanner`, `FxRateDetailSheet` | Specialized dual-currency `+`/`-`/`⇄` semantics, `tabular-nums`, FX audit provenance |
| 5 | `AppIcon`, `BottomTabBar`, `PageSurface`, `GradientHeader`, `GradientSurface` | Self-contained SVG icon map, 5-tab navigation chrome, safe-area/keyboard overlap surface, `expo-linear-gradient` brand chrome |

### Deferred HeroUI `1.0.11` Primitives
- `Dialog`, `Popover`, `Menu`: No active consumer needs popovers/context menus yet; `Popover`/`Menu` bottom-sheet modes reference optional `@gorhom/bottom-sheet` (not installed).

---

## 2. Security & Testing Strategy

- **Zero Portal/Security Changes:** Do not add a second `PortalHost`, do not enable `ToastProvider`, do not move `AppLockScreen`, do not touch `FLAG_SECURE`, `BottomSheetModal`, `ConfirmationModal`, database, or financial logic.
- **Jest Verification:** Add `Alert`, `LinkButton` mocks to `tests/helpers/herouiNativeMock.tsx`; add Phase 04 assertions in `tests/unit/ui/herouiAdapters.test.tsx`.
- **Gates:** `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=2`, Android Metro export, `gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` via `C:\AndroidSDK`, live OPPO `CPH2269` QA.
