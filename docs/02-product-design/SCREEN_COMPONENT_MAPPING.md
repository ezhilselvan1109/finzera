# Screen-to-Component Mapping — Finzera

> **Document ID:** `DOC-DES-014`  
> **Step:** Step 02 — UI/UX Design & Screen Specification  
> **Scope:** Maps every route (`SCR-001`–`SCR-045`) to reusable Design System & Finzera domain components in [UI_COMPONENT_CATALOG.md](./UI_COMPONENT_CATALOG.md).  
> **Last Updated:** 2026-12-09  

---

| Screen ID | Screen Name | Shared Primitives Used | Specialized / Composite Components | Bottom Sheets / Dialogs Used |
|---|---|---|---|---|
| `SCR-001` | Splash / Boot Init | `GradientSurface`, `LoadingScreen`, `AppIcon` | Official Finzera Pin-`F` Emblem | None |
| `SCR-002` | Onboarding Welcome | `PageSurface`, `AppButton`, `AppIcon` | Onboarding Slide Pager, Pagination Dots | None |
| `SCR-003` | Onboarding Currency & Profile | `PageSurface`, `AppInput`, `SearchField`, `AppButton` | Currency Radio List | None |
| `SCR-004` | Onboarding Set App PIN | `PageSurface`, `AppButton`, `StateBanner` | PIN Dot Indicator, Numeric Keypad | None |
| `SCR-005` | Onboarding Enable Biometric | `PageSurface`, `AppIcon`, `AppButton`, `StateBanner` | Biometric Hero Graphic | Android `BiometricPrompt` |
| `SCR-006` | App Lock Overlay | `PageSurface`, `AppIcon`, `StateBanner`, `AppButton` | PIN Dot Indicator, Numeric Keypad | Android `BiometricPrompt`, Forgot-PIN Info Dialog (`OD-009`) |
| `SCR-007` | Home Dashboard | `GradientSurface`, `IconButton`, `SegmentedControl`, `MetricCard`, `TransactionRow`, `FloatingActionButton`, `EmptyState`, `StateBanner`, `LoadingSkeleton` | `AccountCard` Strip, `BudgetProgressCard` List, Debt Mini Card, `FxConversionBanner` | `FxRateDetailSheet` |
| `SCR-008` | Transactions List | `SegmentedControl`, `SearchField`, `FilterChipGroup`, `MetricCard`, `TransactionRow`, `FloatingActionButton`, `EmptyState`, `LoadingSkeleton` | Date-Grouped `SectionList`, Date Range Navigator | `FilterSheet` (`SCR-012`) |
| `SCR-009` | Calendar View | `IconButton`, `MetricCard`, `TransactionRow`, `FloatingActionButton`, `EmptyState`, `StatusPill` | `CalendarMonthGrid`, Legend Bar, Upcoming Indicator Rows | `FilterSheet` (`SCR-012`) |
| `SCR-010` | Add / Edit Transaction | `AppInput`, `AmountInput`, `DatePickerField`, `TimePickerField`, `AppSwitch`, `AppButton`, `FilterChipGroup`, `StateBanner` | Type Selector Triplet, `SplitExpenseEditor`, `FxConversionBanner`, Attachment Strip | `CategorySelectorSheet`, `AccountSelectorSheet`, `CurrencyPickerSheet`, `TagSelectorSheet`, `ContactPickerSheet`, `FxRateDetailSheet`, `ConfirmationModal` |
| `SCR-011` | Transaction Details | `MetricCard`, `StatusPill`, `KeyValueRow`, `AppButton`, `IconButton`, `LoadingSkeleton`, `ToastBanner` | `FxConversionBanner`, Attachment Thumbnail Row | Overflow Action Sheet, Partial Refund Sheet, `ConfirmationModal` |
| `SCR-012` | Filter Transactions (Sheet) | `BottomSheetModal`, `AppSwitch`, `AppButton`, `DatePickerField`, `AmountInput` | Filter Criteria List | Sub-Pickers (Accounts, Categories, Tags) |
| `SCR-013` | Day View | `IconButton`, `MetricCard`, `TransactionRow`, `SelectDropdown`, `FloatingActionButton`, `EmptyState` | Chronological Timeline Rail, Date Stepper | `FilterSheet` (`SCR-012`), Date Picker Dialog |
| `SCR-014` | Custom Date View | `DatePickerField`, `AmountInput`, `AppSwitch`, `AppButton`, `MetricCard`, `TransactionRow`, `FloatingActionButton`, `EmptyState` | Inline Filter Builder + Results `SectionList` | Account/Category/Tag Picker Sheets |
| `SCR-015` | Accounts & Cards | `GradientSurface`, `SearchField`, `FilterChipGroup`, `IconButton`, `FloatingActionButton`, `EmptyState`, `AppButton` | `AccountCard` Grouped Lists, `FxConversionBanner` | `FxRateDetailSheet` |
| `SCR-016` | Account / Card Details | `MetricCard`, `KeyValueRow`, `AppButton`, `TransactionRow`, `StatusPill`, `IconButton` | Card Utilization Bar, `AccountTransactions` List | `BalanceAdjustmentSheet` (`UI-038`), `ConfirmationModal` |
| `SCR-017` | Add / Edit Account | `AppInput`, `AmountInput`, `SegmentedControl`, `AppButton`, `SelectDropdown` | Icon & Color Swatch Picker | `CurrencyPickerSheet`, `ConfirmationModal` |
| `SCR-018` | Budgets | `GradientSurface`, `IconButton`, `EmptyState`, `FloatingActionButton`, `StateBanner` | `BudgetProgressCard` List, Period Stepper | `FilterSheet` |
| `SCR-019` | Budget Details | `MetricCard`, `TransactionRow`, `StatusPill`, `AppButton` | `BudgetProgressCard`, Alert Threshold Timeline | `ConfirmationModal` |
| `SCR-020` | Add / Edit Budget | `AppInput`, `AmountInput`, `SegmentedControl`, `DatePickerField`, `AppSwitch`, `AppButton` | Threshold Chips (`50/75/90/100%`) | `BudgetCategorySelectionSheet` (`UI-044`), `ConfirmationModal` |
| `SCR-021` | Categories | `SegmentedControl`, `ListCard`, `IconButton`, `FloatingActionButton`, `EmptyState` | Expandable Category/Subcategory Tree | `CategoryDetailsSheet` (`UI-049`), `ConfirmationModal` |
| `SCR-022` | Add / Edit Category | `AppInput`, `SegmentedControl`, `SelectDropdown`, `AppButton` | Icon Grid Picker, Color Swatch Grid | `ConfirmationModal` |
| `SCR-023` | Tags Management | `ListCard`, `StatusPill`, `FloatingActionButton`, `EmptyState`, `IconButton` | Tag Usage Row | `Add/EditTagSheet` (`UI-055/056`), `ConfirmationModal` |
| `SCR-024` | Scheduled Transactions | `MetricCard`, `FilterChipGroup`, `ListCard`, `AppSwitch`, `FloatingActionButton`, `EmptyState` | Next Payment Banner, Schedule Card | `ScheduleDetailsSheet` (`UI-027` + History `UI-029`), `ConfirmationModal` |
| `SCR-025` | Add / Edit Schedule | `AppInput`, `AmountInput`, `SegmentedControl`, `SelectDropdown`, `DatePickerField`, `AppSwitch`, `AppButton` | Recurrence Interval Configurator | `AccountSelectorSheet`, `CategorySelectorSheet`, `ConfirmationModal` |
| `SCR-026` | Debts & Contacts | `MetricCard`, `SegmentedControl`, `FilterChipGroup`, `SearchField`, `ListCard`, `FloatingActionButton`, `EmptyState` | Debt Progress Row, Contact Summary Row | `AddDebtSheet` (`UI-064/065`), `AddContactSheet` (`UI-067`) |
| `SCR-027` | Debt Details & Repayments | `MetricCard`, `StatusPill`, `KeyValueRow`, `AppSwitch`, `AppButton`, `ListCard` | Repayment Timeline (`UI-070`) | `RecordRepaymentSheet` (`UI-069`), `ConfirmationModal` |
| `SCR-028` | Contact Details | `MetricCard`, `ListCard`, `TransactionRow`, `AppButton`, `IconButton` | Contact Header Card | `AddContactSheet`, `AddDebtSheet`, `ConfirmationModal` |
| `SCR-029` | Savings Goals | `ListCard`, `StatusPill`, `FloatingActionButton`, `EmptyState`, `AppButton` | Goal Progress Bar Card | `CreateGoalSheet` (`UI-116`), `GoalDetailsSheet` (`UI-117`), `ConfirmationModal` |
| `SCR-030` | Analysis & Insights | `SegmentedControl`, `MetricCard`, `IconButton`, `EmptyState`, `LoadingSkeleton` | `DonutChartCard`, `GroupedBarChartCard`, `TrendLineChartCard`, `InsightsCard`, `FxConversionBanner` | `FilterSheet`, `ExportOptionsSheet`, `FxRateDetailSheet` |
| `SCR-031` | Detailed Reports & Financial Summary | `SegmentedControl`, `MetricCard`, `ListCard`, `AppButton`, `EmptyState` | Report Breakdown Tables, Financial Summary Card, `DonutChartCard` | `ExportOptionsSheet`, `FilterSheet` |
| `SCR-032` | Net Worth | `GradientSurface`, `MetricCard`, `KeyValueRow`, `ListCard` | Assets & Liabilities Breakdown, `FxConversionBanner` | `FxRateDetailSheet` |
| `SCR-033` | More Hub | `PageSurface`, `ListCard`, `SettingsRow`, `StatusPill`, `AppIcon` | 4 Grouped Module Sections + Local Vault Header | None |
| `SCR-034` | Subscriptions | `MetricCard`, `ListCard`, `AppSwitch`, `StatusPill`, `FloatingActionButton`, `EmptyState` | Monthly/Annual Subscription Cost Banner | `AddSubscriptionSheet` (`UI-119`), `SubscriptionDetailsSheet` (`UI-120`), `ConfirmationModal` |
| `SCR-035` | Receipts & Documents | `SearchField`, `FilterChipGroup`, `ListCard`, `StatusPill`, `EmptyState` | Receipt Thumbnail Grid, SHA-256 Integrity Badge | Fullscreen Attachment Viewer (`UI-024`), `ConfirmationModal` |
| `SCR-036` | Notifications & Reminders | `SegmentedControl`, `ListCard`, `SettingsRow`, `AppSwitch`, `StateBanner`, `EmptyState` | Unread Alert Row, Permission Banner, Threshold Chips | Time Picker Dialog (`UI-101`) |
| `SCR-037` | Data Management Hub | `PageSurface`, `ListCard`, `SettingsRow`, `KeyValueRow` | Storage Footprint Summary Card | None |
| `SCR-038` | Backup & Restore | `ListCard`, `AppButton`, `AppSwitch`, `SettingsRow`, `StatusPill`, `StateBanner`, `ToastBanner` | Last Backup Card, Drive Connection Card, Backup History List | Recovery Passphrase Modal, `ConfirmationModal` |
| `SCR-039` | Restore Flow & Preview | `PageSurface`, `AppInput`, `AppButton`, `KeyValueRow`, `StateBanner`, `LoadingSkeleton` | Backup Picker List, Manifest Preview Card, Progress Card | `ConfirmationModal` |
| `SCR-040` | Import & Export | `SegmentedControl`, `FilterChipGroup`, `DatePickerField`, `AppSwitch`, `AppButton`, `StateBanner` | Format Selector Tiles, Column Mapping Table, Import Preview Summary | `FilterSheet`, Error Rows Sheet, Android Share Sheet |
| `SCR-041` | Settings | `PageSurface`, `ListCard`, `SettingsRow`, `AppInput`, `SegmentedControl` | Local Profile Header, Appearance/Format/Default Groups | Theme/Accent/Currency/Format/Density/Font Picker Sheets |
| `SCR-042` | Security & Privacy | `PageSurface`, `ListCard`, `SettingsRow`, `AppSwitch`, `StatusPill`, `StateBanner` | Privacy Commitment Footer | PIN Verify/Change Modal, Auto-Lock Picker Sheet, Data Wipe `ConfirmationModal` |
| `SCR-043` | Help & About | `PageSurface`, `ListCard`, `SettingsRow`, `KeyValueRow` | Official Finzera Logo Header (`OD-004`), Offline FAQ Accordion | None |
| `SCR-044` | Recovery Diagnostics | `PageSurface`, `KeyValueRow`, `StateBanner`, `AppButton` | Safety Marker Diagnostic Card | `ConfirmationModal` |
| `SCR-045` | Security Activity Log | `PageSurface`, `ListCard`, `EmptyState`, `AppButton` | Chronological Security Event Rows | `ConfirmationModal` (`Clear Older Events`) |
