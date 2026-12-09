# UI Component Catalog — Finzera

> **Document ID:** `DOC-DES-011`  
> **Step:** Step 02 — Design System  
> **RUVILO Alignment:** Maps reusable primitives from `D:\learning\RUVILO\src\shared\components\` plus new Finzera-specific components.  
> **Last Updated:** 2026-12-09  

---

## 1. Component Reuse Classification

- **Reused / Adapted from RUVILO (`28`):** `AppButton`, `IconButton`, `AppIcon`, `AppInput`, `CurrencyInput` (generalized to `AmountInput`), `DatePickerField`, `SelectDropdown`, `SegmentedControl`, `FilterChipGroup`, `BottomSheetModal`, `ConfirmationModal`, `MetricCard`, `ListCard`, `TransactionRow`, `ReportChartCard`, `EmptyState`, `StateBanner`, `LoadingScreen` (reserved strictly for app boot / encrypted vault unlock on `SCR-001`), `ErrorBoundary`, `BottomTabBar` (5 Finzera tabs), `PageSurface`, `SectionHeader`, `SettingsRow`, `StatusPill`, `AppSwitch`, `KeyValueRow`, `GradientHeader`, `GradientSurface`. *(Note: RUVILO's `ToastBanner` and `LoadingSkeleton` are intentionally excluded under Finzera's local-first UI feedback policy.)*
- **Excluded RUVILO Components (`5`):** `AttendanceRow`, `EmployeeRow`, `BusinessSwitcherModal`, `OwnerSwitcherModal`, `CodeBadge`.
- **New Finzera Components (`16`):** `FloatingActionButton`, `CalendarMonthGrid`, `DonutChartCard`, `GroupedBarChartCard`, `TrendLineChartCard`, `CurrencyPickerSheet`, `AccountSelectorField`, `CategorySelectorSheet`, `TagSelectorSheet`, `SplitExpenseEditor`, `BudgetProgressCard`, `AccountCard`, `FxConversionBanner`, `TimePickerField`, `ProgressBar`, `UndoSnackbar`.

---

## 2. Detailed Component Specifications

### 2.1 Action Controls

| Component | Variants | Dimensions | Interaction & States | Validation / Accessibility |
|---|---|---|---|---|
| **Primary Button** (`AppButton variant="primary"`) | `md` (`48dp` h), `lg` (`54dp` h), `fullWidth` | Radius `12dp`, pad H `20dp` | Pressed: `primaryPressed` + `0.98` scale; Loading: centered `ActivityIndicator` + disabled press; Disabled: `disabledBg` + `textDisabled` | `accessibilityRole="button"`, `accessibilityState={{ disabled, busy }}`, min `48dp` height |
| **Secondary / Outline / Destructive / Ghost Button** | `secondary`, `outline`, `destructive`, `ghost` | `48dp` min height, radius `12dp` | Same press/loading/disabled states; `destructive` uses `error` fill or tinted `errorBg` | `accessibilityRole="button"` |
| **Icon Button** (`IconButton`) | `surface`, `tinted`, `transparent`, `destructive` | `48dp x 48dp` hit target (`20–24dp` SVG inside `36–40dp` visual circle) | Press ripple (`surfacePressed`); optional unread dot badge (e.g. Notification bell) | Mandatory `accessibilityLabel` (no unlabeled icon buttons) |
| **Floating Action Button** (`FloatingActionButton`) | Primary `+` | `56dp x 56dp` circle (`pill`), `elevation.floating`, `16dp` margin above TabBar | Pushes `SCR-010` or contextual create flow; hides/relocates above keyboard | `accessibilityLabel="Add transaction"`, `accessibilityRole="button"` |

### 2.2 Form Inputs & Pickers

| Component | Variants | Dimensions | Interaction & States | Validation / Accessibility |
|---|---|---|---|---|
| **Text Input** (`AppInput`) | Single-line, Multiline (`minHeight: 88dp`), Password/PIN | Min `48dp` height, radius `12dp`, `1dp` border | Default -> Focus (`borderFocus` 1.5dp) -> Error (`error` border + inline error text) -> Disabled (`0.6` opacity, non-editable) | `label`, `*` required marker, character counter (`0/200`), `accessibilityLabel` |
| **Amount Input** (`AmountInput`) | Hero (`30sp`, centered/prominent on `SCR-010`) & Inline (`15sp`, splits/budgets/repayments) | Min `52dp` (Inline) / `88dp` card (Hero) | Left currency symbol pill (`₹`, `$`, `€`, etc. — tappable when transaction/account currency selector is active); decimal-pad keyboard; strips invalid characters & parses strictly into minor units | Inline error ("Enter a valid amount greater than 0"); rejects > currency `minor_units` decimals; `tabular-nums` |
| **Currency Selector** (`CurrencyPickerSheet`) | Account currency, Transaction currency, Reporting currency | Trigger row `52dp` + BottomSheet search list | Opens searchable ISO-4217 list (`Code`, `Symbol`, `Currency Name`, `Decimals`); shows lock hint if editing an account with existing transactions | Searchable list, `accessibilityRole="radiogroup"` |
| **Date Picker** (`DatePickerField`) | Single date (`YYYY-MM-DD`), Month navigator (`< Jan 2025 >`), Date range (`From`/`To`) | `48dp` row height, radius `12dp` | Opens Android Material DatePicker or inline Month/Day picker sheet; displays formatted per user `Date Format` setting | Enforces `minDate`/`maxDate` (`end_date >= start_date`) |
| **Time Picker** (`TimePickerField`) | `12h` / `24h` adaptive | `48dp` row height (or combined `Date & Time` trigger) | Opens Android Material TimePicker; formats per `Time Format` setting | Stores normalized `HH:mm:ss` |
| **Dropdown** (`SelectDropdown`) | Single select | `48dp` row height, radius `12dp` | Opens `BottomSheetModal` option list with checkmark on active item | `accessibilityRole="combobox"` |
| **Search Field** | Inline persistent (`SCR-035`, pickers) & Collapsible header bar (`SCR-008`) | `44–48dp` height, radius `12dp` | Left search icon, instant `X` clear button when non-empty, `250ms` debounce | `accessibilityRole="search"`, `returnKeyType="search"` |
| **Account Selector** (`AccountSelectorSheet`) | Single account (`Paid from` / `Received into` / `From` / `To`) & Multi-account (`Filters`) | Trigger row `56dp` | BottomSheet grouped into `Bank Accounts`, `Wallets`, `Credit Cards`; shows native currency & current balance/outstanding | Disables same-account in `To Account`; hides archived accounts for new entries (`BR-FIN-010`) |
| **Category Selector** (`CategorySelectorSheet`) | Single category/subcategory & Multi-category (`Budgets`, `Filters`) | Trigger row `56dp` | BottomSheet with `Expense` / `Income` filter matching tx type, expandable subcategories, icon badges, inline "+ Add Category" | Hides archived categories for new tx (`BR-FIN-010`); preserves archived in Filters |
| **Tag Selector** (`TagSelectorSheet`) | Multi-tag picker + inline chip creator | Pill row + `BottomSheetModal` | Toggle multiple tags via checkmark pills; type new tag name to create & attach immediately | Unique case-insensitive tag check (`1–32` chars) |

### 2.3 Financial Display & List Cards

| Component | Structure & Content | States | Financial & Accessibility Rules |
|---|---|---|---|
| **Transaction List Item** (`TransactionRow`) | Left `40dp` tinted category/transfer icon badge; Center Title/Category + Account · Time (· Tag/Attachment/Split/Debt indicators); Right signed amount in original currency + optional muted reporting-currency equivalent | Default, Pressed, Selected, Reversed/Deleted badge (in audit views) | Uses `+` (Income), `-` (Expense), `⇄` (Transfer) non-color prefixes; `tabular-nums`; respects `Hide Balances` (`••••••`) |
| **Account Card** (`AccountCard`) | Type icon badge, Name + masked `•••• 4582`, native currency balance (or red `Outstanding` + available credit bar for Credit Cards), optional converted reporting-currency caption | Active, Archived badge, Unavailable-FX badge, Masked (`••••••`) | Never hides native currency behind reporting currency (`OD-011`) |
| **Budget Progress Card** (`BudgetProgressCard`) | Category/Overall icon, Budget Name, `Spent / Limit` (in reporting currency), `%` label, rounded `8dp` progress track | Healthy `<75%` (green), Warning `75–89%` (amber), Critical `90–99%` (red), Exceeded `>=100%` (red tint card + `Exceeded` pill + overage text) | `accessibilityValue={{ min: 0, max: 100, now: pct }}` |
| **Financial Summary Card** (`MetricCard` / `KpiTriplet`) | Hero Gradient card (`Net Cash/Card Balance` + liquid & card-due breakdown + eye toggle) + 3-column tinted `Income / Expense / Net (or Savings)` cards | Normal, Masked (`••••••`), Unavailable-FX warning banner, Empty (`0`) | Follows `OD-012`; never adds unconverted mixed currencies (`BR-FIN-019`) |
| **Chart Container** (`DonutChartCard`, `GroupedBarChartCard`, `TrendLineChartCard`) | Card header (title, metric dropdown/See All), `react-native-svg` chart canvas, interactive legend/tap-tooltip | Populated (immediate local query), Brief inline calculating indicator *(only for expensive multi-period report computations)*, Empty (`No Data Found`), Unavailable-FX fallback | Every chart MUST provide an accessible text summary / tabular legend for TalkBack (`NFR-ACC`) |
| **FX Conversion Banner / Detail** (`FxConversionBanner`) | Compact inline pill (`1 USD = ₹84.20 · Tap for details`) or warning pill (`FX rate unavailable`) | Exact Snapshot, Manual/Cached Estimate (`OD-016` label), Rate Unavailable | Exposes rate, effective timestamp, source/manual badge, and original -> converted amounts |

### 2.4 Navigation, Overlays & Feedback

| Component | Variants | Dimensions / Behavior | States |
|---|---|---|---|
| **Filter Chips** (`FilterChipGroup`) | Selectable pill chips & Removable active filter chips (`Jan 01 - Jan 31 ×`) | `36–40dp` visual pill inside `48dp` touch wrapper | Active (`primary` / `primarySoft`), Inactive (`surfaceAlt`), Removable (`×` trailing icon) |
| **Tabs / Segmented Control** (`SegmentedControl`) | 2–4 segment pill bar (`All/Expense/Income/Transfer`, `Day/Week/Month/Year`) | `44–48dp` height, `pill` or `12dp` radius | Active segment elevated/primary; keyboard/screen-reader `tab` role |
| **Bottom Sheets** (`BottomSheetModal`) | Form sheet, Picker sheet, Filter sheet, Preview sheet | `24dp` top radius, drag handle, keyboard-avoiding scroll, `maxHeight: 88%` | Open, Scrolling, Disabled when `isLocked`, Back-button dismiss |
| **Dialogs** (`ConfirmationModal`) | Standard Confirm & Destructive Confirm | Max width `360dp`, `24dp` radius, 2 buttons (`Cancel` + `Confirm`/`Delete`) | Normal, Processing (loading spinner on confirm) |
| **Empty States** (`EmptyState`) | List empty, Filter "No Results", Empty Day, No Charts | Centered illustration icon (`48–64dp`), title, 1–2 line helper, optional primary CTA | Static helpful CTA (`Add Transaction`, `Clear Filters`, `Create Budget`) |
| **Error States** (`StateBanner` / Full Error) | Inline banner (retryable) & Fatal/Recovery screen (`SCR-044`) | `errorBg` fill, warning icon, concise sanitized message (`Logger.redactText`), Retry CTA | Dismissible or persistent until resolved |
| **Progress Indicators** (`ProgressBar`, inline `ActivityIndicator`, `LoadingScreen`) | (1) `LoadingScreen` on DB boot/unlock (`SCR-001`); (2) inline `ActivityIndicator` for PBKDF2 unlock (`SCR-004`/`SCR-006`), expensive report computations (`SCR-030`/`SCR-031`), or incomplete DB writes (`AppButton` busy state); (3) determinate `ProgressBar` (`0–100%`) for Backup, Restore, Import, and Export (`SCR-038`–`SCR-040`) | Zero animated skeletons on ordinary local SQLite reads; `accessibilityValue` exposed on determinate `ProgressBar` | Used strictly when an operation genuinely takes time; never blocks instant local lists or cards |
| **Inline Status Messages** (`StateBanner`) | `info`, `success`, `warning`, `error` inline banners anchored inside the relevant screen | Rounded `12dp` inline container with icon, message, and optional action (`Retry`, `Connect Drive`) | Announced via `accessibilityLiveRegion="polite"` |
| **Undo Snackbar** (`UndoSnackbar`) | Optional reversible-action bottom bar (e.g., soft-deleting a transaction or archiving an account/category) | Floating `elevation="floating"` above `BottomTabBar`, concise message + `Undo` action (`4000ms`) | Announced via `AccessibilityInfo.announceForAccessibility()`; never used as a toast on button presses, tab switches, or filter selections |
