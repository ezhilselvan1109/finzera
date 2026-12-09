# Source UI Crosswalk (123 Entries to 45 Routes) — Finzera

> **Document ID:** `DOC-DES-007`  
> **Step:** Step 02 — UI/UX Design & Screen Specification  
> **Reconciliation Basis:** `SOURCE_RECONCILIATION_REPORT.md` §4 (`SRC-B2` 123 entries) & `SCREEN_INVENTORY.md` (`SCR-001`–`SCR-045`)  
> **Last Updated:** 2026-12-09  

---

## 1. Crosswalk Governance Rules

1. Every one of the **123 numbered source UI entries** (`UI-001`–`UI-123`) is preserved without silent omission.
2. All **45 existing route-level screen IDs** (`SCR-001`–`SCR-045`) are preserved without renumbering.
3. Every source entry is assigned one of the 9 canonical UI classifications:
   - `Dedicated route`
   - `Form screen`
   - `Form variant`
   - `Modal or bottom sheet`
   - `Dialog or confirmation`
   - `Report tab`
   - `Setting control`
   - `Reusable section`
   - `Component state`
4. **Approved Overrides Applied (`OD-002`, `OD-005`, `OD-010`, `OD-011`, `OD-012`):**
   - `Home | Transactions | Calendar | Analysis | More` replaces `Settings` as the 5th bottom tab (`OD-002`).
   - Multi-currency selection, reporting currency, and conversion/unavailable-rate UI states are incorporated (`OD-011`, `OD-016` pending FX policy).
   - Android-only v1 navigation and controls (`OD-005`).

---

## 2. Complete 123-Entry Crosswalk Table

| Source UI ID | Source UI Name | Existing SCR ID | UI Classification | Parent Screen | Navigation Method | Implementation Notes | Status |
|---:|---|---|---|---|---|---|---|
| `UI-001` | Splash Screen | `SCR-001` | Dedicated route | `RootNavigator` | App Cold Launch | Shows official Finzera black pin-`F` mark (`OD-004`) while DB/SQLCipher opens. | MAPPED |
| `UI-002` | Onboarding Screen | `SCR-002` | Dedicated route | `RootNavigator` | Conditional Boot (`onboarding_completed=0`) | Privacy-first intro + "Restore from Backup" entry (`SCR-039`). | MAPPED |
| `UI-003` | Initial Currency Setup | `SCR-003` | Form screen | `OnboardingFlow` | Step Forward from `SCR-002` | Sets initial reporting/default currency (`OD-011`) + optional local display name (`OD-010`). | MAPPED |
| `UI-004` | App Lock Setup | `SCR-004` | Form screen | `OnboardingFlow` | Step Forward from `SCR-003` | Optional 4–6 digit PIN setup with Skip option. | MAPPED |
| `UI-005` | Biometric Setup | `SCR-005` | Form screen | `OnboardingFlow` | Step Forward from `SCR-004` | Android BiometricPrompt enrollment; shown only when PIN set & device supports biometrics. | MAPPED |
| `UI-006` | Home Dashboard | `SCR-007` | Dedicated route | `WorkspaceShell` | Tab 1 (`Home`) | Primary command center; hosts Net Cash/Card Balance (`OD-012`). | MAPPED |
| `UI-007` | Financial Overview | `SCR-007` | Reusable section | `SCR-007` | Embedded Scroll Section | Hero Net Cash/Card Balance card + Period switcher (`Today/Week/Month/Year`) + Income/Expense/Savings triplet (`OD-012`). | MAPPED |
| `UI-008` | Account Overview | `SCR-007` / `SCR-015` | Reusable section | `SCR-007` | Embedded Strip -> `View All` pushes `SCR-015` | Horizontal account summary cards showing original account currency + reporting-currency equivalent (`OD-011`). | MAPPED |
| `UI-009` | Recent Transactions | `SCR-007` / `SCR-008` | Reusable section | `SCR-007` | Embedded List -> `View All` switches to Tab 2 | Shows latest 5 transactions with original currency & optional converted badge. | MAPPED |
| `UI-010` | Budget Overview | `SCR-007` / `SCR-018` | Reusable section | `SCR-007` | Embedded List -> `View All` pushes `SCR-018` | Top 2–3 active budgets with threshold progress bars. | MAPPED |
| `UI-011` | Quick Actions | `SCR-007` | Reusable section | `SCR-007` | Action Grid -> pushes `SCR-010` | 3 tiles (`Add Expense`, `Add Income`, `Transfer`) + FAB (`+`). | MAPPED |
| `UI-012` | All Transactions | `SCR-008` | Dedicated route | `WorkspaceShell` | Tab 2 (`Transactions`) | Date-grouped ledger with `All/Expense/Income/Transfer` tabs and `Day/Calendar/Custom` switcher. | MAPPED |
| `UI-013` | Day View | `SCR-013` | Dedicated route | `SCR-008` / `SCR-009` | Push Stack (`Day` pill or `See All`) | Chronological timeline for a single local `YYYY-MM-DD`. | MAPPED |
| `UI-014` | Calendar View | `SCR-009` | Dedicated route | `WorkspaceShell` | Tab 3 (`Calendar`) | Monthly activity dot calendar + selected-day summary. | MAPPED |
| `UI-015` | Custom Date View | `SCR-014` | Dedicated route | `SCR-008` | Push Stack (`Custom` pill) | Custom `From`/`To` range + inline multi-criteria filter results. | MAPPED |
| `UI-016` | Transaction Details | `SCR-011` | Dedicated route | Any Ledger List | Push Stack (Tap Row) | Full detail view incl. original + converted reporting amount, splits, tags, attachments. | MAPPED |
| `UI-017` | Add Transaction | `SCR-010` | Form screen | `RootStack` | Push Stack (`+` FAB) | Unified form shell with `Expense`, `Income`, `Transfer` selector. | MAPPED |
| `UI-018` | Add Expense | `SCR-010` | Form variant | `SCR-010` | `initialType: 'EXPENSE'` | Category/Split toggle, Paid From account, optional FX/rate preview if account != reporting currency. | MAPPED |
| `UI-019` | Add Income | `SCR-010` | Form variant | `SCR-010` | `initialType: 'INCOME'` | Income category, Received Into account, date/time, tags, attachments. | MAPPED |
| `UI-020` | Add Transfer | `SCR-010` | Form variant | `SCR-010` | `initialType: 'TRANSFER'` | From Account, To Account (incl. CC Pay Now), cross-currency conversion preview (`OD-016` state). | MAPPED |
| `UI-021` | Edit Transaction | `SCR-010` | Form variant | `SCR-011` | `mode: 'edit'` | Pre-fills original record; saves via atomic reversal (`BR-FIN-009`). | MAPPED |
| `UI-022` | Transaction Search | `SCR-008` / `SCR-012` | Component state | `SCR-008` | Inline Search Bar Toggle | Expands header search bar on `SCR-008` with debounced SQL query. | MAPPED |
| `UI-023` | Transaction Filters | `SCR-012` | Modal or bottom sheet | `SCR-008`, `SCR-009`, `SCR-013` | `BottomSheetModal` (Funnel Icon) | Type, Date range, Accounts, Categories, Tags, Amount range, Include Scheduled. | MAPPED |
| `UI-024` | Attachment Viewer | `SCR-035` | Modal or bottom sheet / Dedicated route | `SCR-011` / `SCR-035` | Fullscreen Viewer Modal / `SCR-035` | Zoomable receipt image / PDF preview + SHA-256 verification status. | MAPPED |
| `UI-025` | Scheduled Transactions List | `SCR-024` | Dedicated route | `SCR-033` (`More`) | Push Stack | Summary strip + filter pills (`All/Expense/Income/Reminder`) + pause toggles. | MAPPED |
| `UI-026` | Add Schedule | `SCR-025` | Form screen | `SCR-024` | Push Stack (`+` FAB) | Recurrence, cadence, start/end dates, `AUTO_POST` vs `REMINDER_ONLY`, reminder lead days. | MAPPED |
| `UI-027` | Schedule Details | `SCR-024` | Modal or bottom sheet | `SCR-024` | Bottom Sheet on Row Tap | Shows next due date, history preview, Pause/Resume/Skip/Edit/Delete actions. | MAPPED |
| `UI-028` | Edit Schedule | `SCR-025` | Form variant | `SCR-024` | Push Stack (`mode: 'edit'`) | Modifies future schedule rules without rewriting already-posted history. | MAPPED |
| `UI-029` | Schedule History | `SCR-024` | Component state | `SCR-024` | Tab / Sheet Section | Lists past auto-posted/skipped occurrences linked to the schedule ID. | MAPPED |
| `UI-030` | Upcoming Payments | `SCR-024` / `SCR-009` / `SCR-036` | Reusable section | `SCR-024`, `SCR-009` | Highlight Banner / Calendar Agenda | Surfaces next due recurring bills & card due dates. | MAPPED |
| `UI-031` | All Accounts | `SCR-015` | Dedicated route | `SCR-033` (`More`), `SCR-007` | Push Stack | Grouped Bank, Wallet, Credit Card list + converted Net Cash/Card header (`OD-012`) & per-currency subtotals (`OD-011`). | MAPPED |
| `UI-032` | Account Details | `SCR-016` | Dedicated route | `SCR-015`, `SCR-007` | Push Stack | Original-currency balance/outstanding, card limit & dates, `Pay Now`, `Balance Adjustment`, `Archive`. | MAPPED |
| `UI-033` | Add Bank Account | `SCR-017` | Form variant | `SCR-015` | Push Stack (`initialType: 'BANK'`) | Name, account currency selector (`OD-011`), opening balance, institution, last 4 digits. | MAPPED |
| `UI-034` | Add Wallet | `SCR-017` | Form variant | `SCR-015` | Push Stack (`initialType: 'WALLET'`) | Name, account currency selector, opening balance, icon/color. | MAPPED |
| `UI-035` | Add Credit Card | `SCR-017` | Form variant | `SCR-015` | Push Stack (`initialType: 'CREDIT_CARD'`) | Name, currency, credit limit, opening outstanding, statement day, due day, last 4 digits. | MAPPED |
| `UI-036` | Edit Account | `SCR-017` | Form variant | `SCR-016` | Push Stack (`mode: 'edit'`) | Edits metadata/limit/cycle days; currency locked if transactions already exist (`BR-FIN-019`). | MAPPED |
| `UI-037` | Account Transactions | `SCR-016` | Reusable section | `SCR-016` | Embedded Filtered List | Shows ledger entries for that account in its native currency. | MAPPED |
| `UI-038` | Balance Adjustment | `SCR-016` | Modal or bottom sheet | `SCR-016` | `BottomSheetModal` | Enters target balance in account currency, computes `delta`, logs `ADJUSTMENT` (`BR-FIN-012`). | MAPPED |
| `UI-039` | Account Transfer | `SCR-010` | Form variant | `SCR-016` / `SCR-015` | Push Stack (`initialType: 'TRANSFER'`, `presetAccountId`) | Pre-fills source or destination account (e.g., Card `Pay Now`). | MAPPED |
| `UI-040` | All Budgets | `SCR-018` | Dedicated route | `SCR-033` (`More`), `SCR-007` | Push Stack | Overall Monthly Budget hero card + category progress list. | MAPPED |
| `UI-041` | Budget Details | `SCR-019` | Dedicated route | `SCR-018` | Push Stack | Utilization %, alert thresholds, matching expense transactions, Edit/Delete. | MAPPED |
| `UI-042` | Create Budget | `SCR-020` | Form screen | `SCR-018` | Push Stack (`+` FAB) | Budget name, limit, period type, category scope (empty = Overall), alert toggles. | MAPPED |
| `UI-043` | Edit Budget | `SCR-020` | Form variant | `SCR-019` | Push Stack (`mode: 'edit'`) | Modifies limit/thresholds/categories dynamically. | MAPPED |
| `UI-044` | Budget Category Selection | `SCR-020` | Modal or bottom sheet | `SCR-020` | Picker Sheet | Multi-select Expense categories or "All Categories (Overall)". | MAPPED |
| `UI-045` | Budget Alerts | `SCR-019` / `SCR-036` | Reusable section | `SCR-019`, `SCR-036` | Toggle/Alert List | Shows 50/75/90/100% alert thresholds & triggered alert history. | MAPPED |
| `UI-046` | All Categories | `SCR-021` | Dedicated route | `SCR-033` (`More`) | Push Stack | Expense & Income category directory with subcategory counts & archived section. | MAPPED |
| `UI-047` | Expense Categories | `SCR-021` | Component state | `SCR-021` | Segmented Tab (`Expense`) | Filters `SCR-021` to Expense categories & subcategories. | MAPPED |
| `UI-048` | Income Categories | `SCR-021` | Component state | `SCR-021` | Segmented Tab (`Income`) | Filters `SCR-021` to Income categories & subcategories. | MAPPED |
| `UI-049` | Category Details | `SCR-021` / `SCR-022` | Modal or bottom sheet | `SCR-021` | Action Sheet on Tap | Shows subcategories, usage count, Edit, Archive/Unarchive, View Transactions. | MAPPED |
| `UI-050` | Add Category | `SCR-022` | Form screen | `SCR-021` | Push Stack (`+` FAB) | Name, Expense/Income type, Icon picker, Color picker, optional Parent. | MAPPED |
| `UI-051` | Edit Category | `SCR-022` | Form variant | `SCR-021` | Push Stack (`mode: 'edit'`) | Updates name, icon, color; locks type if transactions exist. | MAPPED |
| `UI-052` | Add Subcategory | `SCR-022` | Form variant | `SCR-021` | Push Stack (`presetParentId`) | Pre-binds parent category & inherits `tx_type`. | MAPPED |
| `UI-053` | Select Category | `SCR-010` / `SCR-022` | Modal or bottom sheet | `SCR-010`, `SCR-025` | Picker Sheet | Searchable 2-level picker hiding archived categories (`BR-FIN-010`). | MAPPED |
| `UI-054` | All Tags | `SCR-023` | Dedicated route | `SCR-033` (`More`) | Push Stack | Tag list with color pills & transaction usage counts. | MAPPED |
| `UI-055` | Add Tag | `SCR-023` | Modal or bottom sheet | `SCR-023`, `SCR-010` | Inline Bottom Sheet | Name (1–32 chars) + color swatch. | MAPPED |
| `UI-056` | Edit Tag | `SCR-023` | Modal or bottom sheet | `SCR-023` | Inline Bottom Sheet | Rename / recolor tag with unique case-insensitive check. | MAPPED |
| `UI-057` | Tag Details | `SCR-023` | Modal or bottom sheet | `SCR-023` | Sheet / Action Menu | Usage stats, Edit, Merge/Delete confirmation, View Transactions. | MAPPED |
| `UI-058` | Tag Transactions | `SCR-008` / `SCR-012` | Component state | `SCR-023` | Push `SCR-008` (`presetTagId`) | Opens Transactions list pre-filtered to selected tag. | MAPPED |
| `UI-059` | Debt Dashboard | `SCR-026` | Reusable section | `SCR-026` | Top Summary Card | Displays Total Lent Receivable vs Total Borrowed Liability in reporting currency (`OD-011`). | MAPPED |
| `UI-060` | All Debts | `SCR-026` | Dedicated route | `SCR-033` (`More`) | Push Stack | Top-level Debts & Contacts hub (`Lending`, `Borrowing`, `Contacts` tabs). | MAPPED |
| `UI-061` | Lending List | `SCR-026` | Component state | `SCR-026` | Segmented Tab (`Lending`) | Open / Partially Repaid / Settled receivables (`BR-FIN-004`). | MAPPED |
| `UI-062` | Borrowing List | `SCR-026` | Component state | `SCR-026` | Segmented Tab (`Borrowing`) | Open / Partially Repaid / Settled liabilities (`BR-FIN-005`). | MAPPED |
| `UI-063` | Debt Details | `SCR-027` | Dedicated route | `SCR-026`, `SCR-028` | Push Stack | Principal, remaining balance, due date, repayment history, Record Repayment CTA. | MAPPED |
| `UI-064` | Add Lending | `SCR-026` / `SCR-027` | Modal or bottom sheet | `SCR-026`, `SCR-028` | Bottom Sheet (`direction: 'LENDING'`) | Contact, Principal, Source Account, Date, Due Date, Note (`BR-FIN-004`). | MAPPED |
| `UI-065` | Add Borrowing | `SCR-026` / `SCR-027` | Modal or bottom sheet | `SCR-026`, `SCR-028` | Bottom Sheet (`direction: 'BORROWING'`) | Contact, Principal, Receiving Account, Date, Due Date, Note (`BR-FIN-005`). | MAPPED |
| `UI-066` | Contact Selection | `SCR-027` / `SCR-028` | Modal or bottom sheet | `SCR-010`, `SCR-026` | Picker Sheet | Searchable local contacts list + inline "+ New Contact". | MAPPED |
| `UI-067` | Add Contact | `SCR-028` | Modal or bottom sheet | `SCR-026`, Picker | Bottom Sheet | Name (required), phone, email, note. | MAPPED |
| `UI-068` | Contact Details | `SCR-028` | Dedicated route | `SCR-026` | Push Stack | Person-level net receivable/liability, linked debts, linked transactions. | MAPPED |
| `UI-069` | Record Repayment | `SCR-027` | Modal or bottom sheet | `SCR-027` | Bottom Sheet | Partial/full amount (`<= remaining`), settlement account, date, note (`BR-FIN-006..008`). | MAPPED |
| `UI-070` | Repayment History | `SCR-027` | Reusable section | `SCR-027` | Embedded Timeline | Chronological partial repayments with edit/delete reversal (`BR-FIN-009`). | MAPPED |
| `UI-071` | Debt Reminder | `SCR-036` | Component state | `SCR-027`, `SCR-036` | Toggle / Alert Row | Due-date local notification trigger for open debts. | MAPPED |
| `UI-072` | Analysis Dashboard | `SCR-030` | Dedicated route | `WorkspaceShell` | Tab 4 (`Analysis`) | Period switcher, KPI triplet, Category Donut, Income vs Expense bar, Trend line, Insights. | MAPPED |
| `UI-073` | Weekly Analysis | `SCR-030` | Component state | `SCR-030` | Period Pill (`Week`) | Aggregates metrics for selected week respecting `week_starts_on`. | MAPPED |
| `UI-074` | Monthly Analysis | `SCR-030` | Component state | `SCR-030` | Period Pill (`Month`) | Default monthly chart & category breakdown. | MAPPED |
| `UI-075` | Yearly Analysis | `SCR-030` | Component state | `SCR-030` | Period Pill (`Year`) | 12-month trend & yearly totals. | MAPPED |
| `UI-076` | Custom Analysis | `SCR-030` | Component state | `SCR-030` | Period Pill (`Custom`) | Opens date range picker & renders custom period charts. | MAPPED |
| `UI-077` | Income Analysis | `SCR-031` | Report tab | `SCR-031` | Segmented Tab (`Income`) | Income breakdown by category, account & monthly trend. | MAPPED |
| `UI-078` | Expense Analysis | `SCR-031` | Report tab | `SCR-031` | Segmented Tab (`Expense`) | Expense breakdown by category, splits & refunds netted (`BR-FIN-013..014`). | MAPPED |
| `UI-079` | Category Analysis | `SCR-031` | Report tab | `SCR-031` | Segmented Tab (`Category`) | Ranked category & subcategory spend table + drilldown to `SCR-008`. | MAPPED |
| `UI-080` | Account Analysis | `SCR-031` | Reusable section | `SCR-031` | Report Section (`Overview` / `Accounts`) | Per-account inflow/outflow in native currency & converted reporting currency. | MAPPED |
| `UI-081` | Cash Flow Report | `SCR-031` | Reusable section | `SCR-031` | Report Section (`Overview`) | Period Income vs Expense vs Net Cashflow comparison. | MAPPED |
| `UI-082` | Savings Report | `SCR-031` | Reusable section | `SCR-031` | Report Section (`Overview`) | Net Savings (`Income - Expense`), savings rate %, and Goals progress summary. | MAPPED |
| `UI-083` | Net Worth Report | `SCR-032` | Dedicated route | `SCR-033` (`More`), `SCR-031` | Push Stack | Assets vs Liabilities balance sheet (`BR-FIN-018`) in reporting currency + per-currency breakdown. | MAPPED |
| `UI-084` | Debt Report | `SCR-031` | Reusable section | `SCR-031` | Report Section (`Financial Summary`) | Money Lent Receivable & Money Borrowed Liability summary linking to `SCR-026`. | MAPPED |
| `UI-085` | Credit Card Report | `SCR-031` | Reusable section | `SCR-031` | Report Section (`Financial Summary`) | Total Credit Card Outstanding, utilization %, and due summary linking to `SCR-015`. | MAPPED |
| `UI-086` | Budget Performance Report | `SCR-031` | Reusable section | `SCR-031` | Report Section (`Overview`) | Period budget adherence %, over-budget categories linking to `SCR-018`. | MAPPED |
| `UI-087` | Financial Calendar | `SCR-009` | Dedicated route | `WorkspaceShell` | Tab 3 (`Calendar`) | Monthly grid with color dots + daily KPIs + selected-day list. | MAPPED |
| `UI-088` | Daily Transactions | `SCR-013` | Dedicated route | `SCR-008`, `SCR-009` | Push Stack | Chronological Day View timeline. | MAPPED |
| `UI-089` | Scheduled Activities | `SCR-009` / `SCR-024` | Component state | `SCR-009` | Calendar Indicator Dots / Section | Shows scheduled recurring items on future/current calendar dates. | MAPPED |
| `UI-090` | Upcoming Payments | `SCR-009` / `SCR-024` | Component state | `SCR-009`, `SCR-024` | Day Selection / Banner | Highlights upcoming due bills, subscriptions & card payments. | MAPPED |
| `UI-091` | Settings Dashboard | `SCR-041` | Dedicated route | `SCR-033` (`More`) | Push Stack (Inside `More`, `OD-002`) | Local Profile, Appearance, Regional/Preferences, Shortcuts (no Log Out/Live Sync, `OD-010`). | MAPPED |
| `UI-092` | Appearance Settings | `SCR-041` | Reusable section | `SCR-041` | Settings Section | Theme, Accent Color, Compact/Comfortable density, Font Size (`SRC-B1 §12`). | MAPPED |
| `UI-093` | Theme Selection | `SCR-041` | Setting control | `SCR-041` | Sheet / 3-Way Selector | `Light` \| `Dark` \| `System`. | MAPPED |
| `UI-094` | Accent Color Selection | `SCR-041` | Setting control | `SCR-041` | Color Swatch Sheet | Violet/Purple default (`OD-003`) + curated high-contrast accent swatches. | MAPPED |
| `UI-095` | Time Format | `SCR-041` | Setting control | `SCR-041` | Picker Sheet | `12-hour` \| `24-hour`. | MAPPED |
| `UI-096` | Date Format | `SCR-041` | Setting control | `SCR-041` | Picker Sheet | `DD/MM/YYYY` \| `MM/DD/YYYY` \| `YYYY-MM-DD`. | MAPPED |
| `UI-097` | Decimal Format | `SCR-041` | Setting control | `SCR-041` | Picker Sheet | Decimal & grouping separator styles (`1,234.56`, `1,23,456.00`, `1.234,56`) + symbol placement. | MAPPED |
| `UI-098` | Currency Settings | `SCR-041` | Reusable section | `SCR-041` | Settings Section + Picker | Default Account Currency & Reporting Currency (`OD-011`) + FX rate status indicator (`OD-016`). | MAPPED |
| `UI-099` | Default Preferences | `SCR-041` | Reusable section | `SCR-041` | Settings Section | Language, Week Start Day, First Day of Month, Default Account, Default Category, Default Tx View, Default Analysis Period, Default Tx Date (`SRC-B1 §12`). | MAPPED |
| `UI-100` | Notification Settings | `SCR-036` / `SCR-041` | Reusable section | `SCR-036` | Settings Section | Master & per-category local notification toggles + Android permission banner. | MAPPED |
| `UI-101` | Daily Reminder Settings | `SCR-036` | Setting control | `SCR-036` | Toggle + Time Picker | Daily expense logging reminder toggle + preferred time. | MAPPED |
| `UI-102` | Budget Alert Settings | `SCR-036` | Setting control | `SCR-036` | Toggle + Threshold Multi-Select | 50%, 75%, 90%, 100% budget warning switches. | MAPPED |
| `UI-103` | Security Settings | `SCR-042` | Dedicated route | `SCR-033` (`More`), `SCR-041` | Push Stack | App Lock, Biometrics, PIN change, Auto-Lock, Hide Balances, App Switcher Privacy (`FLAG_SECURE`), Activity Log. | MAPPED |
| `UI-104` | App Lock | `SCR-042` / `SCR-006` | Setting control / Overlay | `SCR-042`, `RootNavigator` | Switch + Root Gate Overlay | Enables/verifies 4–6 digit PBKDF2 PIN (`SCR-006` overlay). | MAPPED |
| `UI-105` | Biometric Settings | `SCR-042` | Setting control | `SCR-042` | Switch | Android BiometricPrompt toggle (requires PIN active). | MAPPED |
| `UI-106` | Balance Visibility | `SCR-042` / `SCR-007` | Setting control | `SCR-042`, `SCR-007` | Switch + Eye Icon | Masks monetary figures across Home & Accounts. | MAPPED |
| `UI-107` | Backup & Restore | `SCR-038` | Dedicated route | `SCR-037`, `SCR-041` | Push Stack | Manual & best-effort scheduled encrypted `.fzbak` backup to Google Drive `appDataFolder` or Local File (`OD-010`). | MAPPED |
| `UI-108` | Google Drive Backup | `SCR-038` | Reusable section | `SCR-038` | Settings/Action Card | Drive connection (`drive.appdata` only), Disconnect Drive (never Log Out), Back Up Now, Auto-Backup preferences. | MAPPED |
| `UI-109` | Backup History | `SCR-038` | Reusable section | `SCR-038` | List Section | Chronological `backup_history` rows (`SUCCEEDED` / `FAILED` / size / trigger). | MAPPED |
| `UI-110` | Restore Preview | `SCR-039` | Dedicated route | `SCR-038`, `SCR-002` | Push Stack | Passphrase verification, decrypted manifest summary, confirmation dialog & progress/rollback state. | MAPPED |
| `UI-111` | Import Transactions | `SCR-040` | Form variant | `SCR-040` | Segmented/Section Mode | Pick CSV/XLSX/JSON -> Column Mapping -> Duplicate Detection -> Preview (`Ready/Duplicates/Errors`) -> Commit. | MAPPED |
| `UI-112` | Export Transactions | `SCR-040` | Form variant | `SCR-040`, `SCR-030` | Segmented/Section Mode | Pick CSV/XLSX/PDF/JSON -> Date & Filter criteria -> Include Attachments -> Share Sheet. | MAPPED |
| `UI-113` | Data Management | `SCR-037` | Dedicated route | `SCR-033` (`More`) | Push Stack | Hub linking `Backup & Restore` (`SCR-038`), `Import & Export` (`SCR-040`), and local storage footprint. | MAPPED |
| `UI-114` | About Application | `SCR-043` | Dedicated route | `SCR-033` (`More`), `SCR-041` | Push Stack | Official Finzera branding (`OD-004`), version, MIT license, local-first privacy commitment, FAQ, `SCR-044` Diagnostics link. | MAPPED |
| `UI-115` | Savings Goals | `SCR-029` | Dedicated route | `SCR-033` (`More`) | Push Stack | Goals list with target, saved, %, deadline, FAB. | MAPPED |
| `UI-116` | Create Savings Goal | `SCR-029` | Modal or bottom sheet | `SCR-029` | Bottom Sheet | Goal name, currency, target amount, target date, linked account, icon/color. | MAPPED |
| `UI-117` | Savings Goal Details | `SCR-029` | Modal or bottom sheet | `SCR-029` | Detail Sheet | Progress bar, Add Contribution / Withdraw (`BR-FIN-017`), contribution history, Archive. | MAPPED |
| `UI-118` | Subscription Tracker | `SCR-034` | Dedicated route | `SCR-033` (`More`) | Push Stack | Active/Paused subscriptions + normalized monthly & annual cost summary. | MAPPED |
| `UI-119` | Add Subscription | `SCR-034` | Modal or bottom sheet | `SCR-034` | Bottom Sheet | Service name, amount, currency, billing cycle, next billing date, account, category, reminder days. | MAPPED |
| `UI-120` | Subscription Details | `SCR-034` | Modal or bottom sheet | `SCR-034` | Detail Sheet | Edit, Pause/Resume, Cancel, Link/Unlink Scheduled Transaction. | MAPPED |
| `UI-121` | Receipt Management | `SCR-035` | Dedicated route | `SCR-033` (`More`), `SCR-011` | Push Stack | Centralized gallery of receipts & documents with SHA-256 verification & transaction link. | MAPPED |
| `UI-122` | Financial Insights | `SCR-030` | Reusable section | `SCR-030`, `SCR-031` | Embedded Cards | Deterministic on-device comparison callouts (`BigInt` safe %, zero-baseline guarded). | MAPPED |
| `UI-123` | Advanced Search | `SCR-012` | Modal or bottom sheet | `SCR-008`, `SCR-009`, `SCR-013` | `BottomSheetModal` | Compound search & filter criteria (`Type`, `Date`, `Accounts`, `Categories`, `Tags`, `Amount Min/Max`, `Scheduled`). | MAPPED |
