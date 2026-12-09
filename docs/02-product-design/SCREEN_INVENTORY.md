# Screen Inventory — Finzera

> **Document ID:** `DOC-DES-003`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Route-Level Screen Register (`SCR-001` – `SCR-045`)

**Source reconciliation note:** Source B2 contains 123 numbered UI entries. They are all mapped to this 45-route baseline in [SOURCE_RECONCILIATION_REPORT.md](../06-project-governance/SOURCE_RECONCILIATION_REPORT.md). A source entry may be a route, form variant, picker sheet, report tab, setting control, or section. The 45 IDs are not a claim that only 45 user-facing UI surfaces exist. Step 02 must validate which source entries need dedicated routes versus reusable states/sheets.

Every route-level screen across all 21 modules is cataloged below with its exact ID, module, purpose, entry points, exit destinations, main actions, required information, related features, and dependencies.

### A. App Foundation, Onboarding & Security Gates

| Screen ID | Screen Name | Module | Purpose | Entry Point(s) | Exit / Nav Destinations | Main Actions | Required Information | Related Features | Dependencies |
|---|---|---|---|---|---|---|---|---|---|
| `SCR-001` | Splash / Boot Init | 01 App Foundation | Brand splash while DB opens & migrations run | App launch | `SCR-002` (first run), `SCR-006` (if locked), `SCR-007` (ready), `SCR-044` (recovery error) | None (automatic) | DB init status, migration progress | `FEAT-01-01` | `FR-FND-001` |
| `SCR-002` | Onboarding Welcome | 01 App Foundation | Introduce Finzera privacy-first value & restore shortcut | `SCR-001` (`onboarding_completed=0`) | `SCR-003`, `SCR-039` (Restore from Backup) | Next, Skip, Restore Backup | Brand intro copy | `FEAT-01-02` | `FR-FND-002` |
| `SCR-003` | Onboarding Currency & Profile | 01 App Foundation | Select primary currency & optional local display name | `SCR-002` | `SCR-004` | Search currency, select radio, Continue | Supported ISO-4217 currencies | `FEAT-01-02` | `FR-FND-002` |
| `SCR-004` | Onboarding Set App PIN | 01 App Foundation | Optional 4–6 digit PIN creation | `SCR-003` | `SCR-005` (if PIN set), `SCR-007` (if skipped) | Enter & confirm PIN, Skip | Numeric keypad state | `FEAT-15-01` | `FR-SEC-001` |
| `SCR-005` | Onboarding Enable Biometric | 01 App Foundation | Optional Fingerprint/Face ID enrollment | `SCR-004` | `SCR-007` | Enable Biometrics, Skip for now | Biometric hardware capability | `FEAT-15-02` | `FR-SEC-001` |
| `SCR-006` | App Lock Overlay | 15 Security & Privacy | Gate app access on launch or foreground timeout | `SCR-001`, foreground timeout | Dismisses overlay revealing active screen | Enter PIN, Trigger Biometric | Lockout timer, biometric status | `FEAT-15-01` | `FR-SEC-001` |

### B. Primary 5-Tab Workspace & Core Transaction Screens

| Screen ID | Screen Name | Module | Purpose | Entry Point(s) | Exit / Nav Destinations | Main Actions | Required Information | Related Features | Dependencies |
|---|---|---|---|---|---|---|---|---|---|
| `SCR-007` | Home Dashboard | 02 Home | Financial command center with KPIs, accounts, budgets, recents | Tab 1 (`Home`), `SCR-004/005` | `SCR-010`, `SCR-011`, `SCR-015`, `SCR-018`, `SCR-036`, Tabs | Toggle Hide Balances, switch period (`Today/Week/Month/Year`), Quick Actions, View All | Total Balance, Income/Expense/Savings, Accounts, Budgets, Recent 5 tx | `FEAT-02-01..04` | `FR-HOM-001..002` |
| `SCR-008` | Transactions List | 03 Transactions | Browse, filter & search all transactions grouped by date | Tab 2 (`Transactions`), `SCR-007` View All | `SCR-010`, `SCR-011`, `SCR-012` (Filter sheet), `SCR-013`, `SCR-014` | Switch type tabs (`All/Expense/Income/Transfer`), switch view (`Day/Calendar/Custom`), search, filter, `+` | Grouped transactions, period totals | `FEAT-03-07`, `FEAT-21-01` | `FR-TRN-007`, `FR-SRC-001` |
| `SCR-009` | Calendar View | 10 Calendar | Monthly activity dot calendar + selected-day summary | Tab 3 (`Calendar`) | `SCR-010`, `SCR-011`, `SCR-012`, `SCR-013` | Navigate months, tap date, `Today` jump, filter, `+` | Month day flags, day summary, day tx list | `FEAT-10-01` | `FR-CAL-001` |
| `SCR-010` | Add / Edit Transaction | 03 Transactions | Unified Expense, Income, Transfer & Split form | FABs, Quick Actions, `SCR-011`, `SCR-016` Pay Now | `SCR-011` or `goBack()` | Select type, enter amount, pick category/splits, account(s), date/time, tags, contact, attachment, save | Active accounts, active categories, tags, contacts | `FEAT-03-01..05` | `FR-TRN-001..005` |
| `SCR-011` | Transaction Details | 03 Transactions | Full audit view of single transaction + actions | Any transaction row | `SCR-010` (Edit/Dup), `SCR-035` (Preview receipt), Refund modal, `goBack()` | Edit, Duplicate, Partial Refund, Add to Schedule, Delete | Full tx metadata, splits, tags, contact, attachments | `FEAT-03-05..06` | `FR-TRN-005..006` |
| `SCR-012` | Filter Transactions (Sheet) | 21 Advanced Search | Multi-criteria filter modal | `SCR-008`, `SCR-009`, `SCR-013` | Dismiss returning active filter state | Set types, dates, accounts, categories, tags, amount min/max, include scheduled, Apply/Reset | Active accounts, categories, tags | `FEAT-21-02` | `FR-TRN-007`, `FR-SRC-001` |
| `SCR-013` | Day View | 10 Calendar | Chronological timeline for a single date | `SCR-008` (`Day`), `SCR-009` (`See All`) | `SCR-010`, `SCR-011`, `SCR-012` | Prev/Next day, date picker, sort (Time/Amount), filter, `+` | Day Income/Expense/Net, timestamped tx list | `FEAT-10-02` | `FR-CAL-001` |
| `SCR-014` | Custom Date View | 03 Transactions | Custom date range + inline advanced filter builder & results | `SCR-008` (`Custom`) | `SCR-010`, `SCR-011`, `SCR-012` | Pick From/To dates, select filters, Apply/Reset, sort | Filtered tx list + period totals | `FEAT-03-07`, `FEAT-21-02` | `FR-TRN-007` |

### C. Accounts, Budgets, Categories, Tags & Scheduled Modules

| Screen ID | Screen Name | Module | Purpose | Entry Point(s) | Exit / Nav Destinations | Main Actions | Required Information | Related Features | Dependencies |
|---|---|---|---|---|---|---|---|---|---|
| `SCR-015` | Accounts & Cards | 05 Accounts & Cards | Overview of Bank Accounts, Wallets & Credit Cards | `SCR-033` (`More`), `SCR-007` View All | `SCR-016`, `SCR-017` | Filter (`All/Bank/Wallet/Credit Card`), search, Add Account, inspect account | Total balance, grouped accounts, card outstandings | `FEAT-05-01..02` | `FR-ACC-001..002` |
| `SCR-016` | Account / Card Details | 05 Accounts & Cards | Detailed ledger, card limits/dates, Pay Now & Balance Adjustment | `SCR-015`, `SCR-007` Accounts strip | `SCR-017` (Edit), `SCR-010` (Pay Card / Add Tx), `SCR-011`, Adjustment Sheet | Pay Now (CC), Balance Adjustment, Edit, Archive/Unarchive | Opening balance, current/outstanding, limit, statement/due days, account tx | `FEAT-05-02..04` | `FR-ACC-001..003` |
| `SCR-017` | Add / Edit Account | 05 Accounts & Cards | Create or update Bank, Wallet, or Credit Card | `SCR-015`, `SCR-016` | `goBack()` | Pick type, enter name, opening balance/outstanding, limit/dates, Save | Validation rules | `FEAT-05-01..02` | `FR-ACC-001..002` |
| `SCR-018` | Budgets | 06 Budgets | Monitor overall & category budgets for selected period | `SCR-033` (`More`), `SCR-007` View All | `SCR-019`, `SCR-020` | Navigate periods, filter, Create Budget, inspect budget | Total budget/spent/remaining, category progress bars | `FEAT-06-01..02` | `FR-BUD-001` |
| `SCR-019` | Budget Details | 06 Budgets | Inspect budget utilization, alerts & matching expenses | `SCR-018` | `SCR-020` (Edit), `SCR-011` | Edit, Delete, review matching transactions | Budget limit, spent, remaining, matching tx | `FEAT-06-01` | `FR-BUD-001` |
| `SCR-020` | Add / Edit Budget | 06 Budgets | Configure budget limit, period, categories & alert thresholds | `SCR-018`, `SCR-019` | `goBack()` | Set limit, period, categories, thresholds, Save | Expense categories | `FEAT-06-01` | `FR-BUD-001` |
| `SCR-021` | Categories | 07 Categories | Manage Expense & Income categories and subcategories | `SCR-033` (`More`) | `SCR-022` (Add/Edit modal/screen) | Switch `Expense/Income` tabs, Add/Edit/Archive category/subcategory | Categories tree, subcategory counts | `FEAT-07-01..02` | `FR-CAT-001` |
| `SCR-022` | Add / Edit Category | 07 Categories | Create/modify category or subcategory icon, color & parent | `SCR-021` | `goBack()` | Pick icon, color, parent category, Save | Parent categories of same type | `FEAT-07-01` | `FR-CAT-001` |
| `SCR-023` | Tags Management | 08 Tags | Create, rename, colorize, merge & delete tags | `SCR-033` (`More`) | `SCR-008` (filtered by tag) | Add tag, rename, delete, view usage count | Tags & tx usage counts | `FEAT-08-01` | `FR-TAG-001` |
| `SCR-024` | Scheduled Transactions | 04 Scheduled Transactions | Manage recurring transactions & bill reminders | `SCR-033` (`More`) | `SCR-025` | Filter (`All/Expense/Income/Reminder`), toggle active/pause, skip, `+` | Active count, upcoming week, monthly total, rules | `FEAT-04-01..02` | `FR-SCH-001..002` |
| `SCR-025` | Add / Edit Schedule | 04 Scheduled Transactions | Configure recurring rule, cadence, auto-post vs reminder | `SCR-024`, `SCR-011` | `goBack()` | Select type, amount, category, account, frequency, dates, reminder toggle, Save | Active accounts & categories | `FEAT-04-01` | `FR-SCH-001` |

### D. Debts, Savings Goals, Subscriptions, Net Worth & Receipts

| Screen ID | Screen Name | Module | Purpose | Entry Point(s) | Exit / Nav Destinations | Main Actions | Required Information | Related Features | Dependencies |
|---|---|---|---|---|---|---|---|---|---|
| `SCR-026` | Debts & Contacts | 09 Debts & Contacts | Track Lending receivables, Borrowing liabilities & Contacts | `SCR-033` (`More`) | `SCR-027`, `SCR-028`, Add Debt modal | Switch `Lending/Borrowing/Contacts`, Add Debt/Contact, view totals | Open/settled debts, contact summaries | `FEAT-09-01..02` | `FR-DBT-001..002` |
| `SCR-027` | Debt Details & Repayments | 09 Debts & Contacts | Inspect loan principal, remaining balance & partial repayments | `SCR-026`, `SCR-028` | Repayment Sheet, `SCR-011` | Record Repayment (partial/full), Edit/Delete repayment, Edit debt | Principal, remaining, due date, repayment history | `FEAT-09-02..03` | `FR-DBT-002` |
| `SCR-028` | Contact Details | 09 Debts & Contacts | Person-level debt & transaction ledger | `SCR-026` | `SCR-027`, `SCR-010` | Edit contact, Add Lending/Borrowing, inspect history | Contact net balance, linked debts & tx | `FEAT-09-01` | `FR-DBT-001` |
| `SCR-029` | Savings Goals & Details | 16 Savings Goals | Create goals, monitor progress & record contributions | `SCR-033` (`More`) | Add/Edit Goal modal, Contribution modal | Create Goal, Add Contribution, Withdraw, Archive | Target, saved, %, deadline, contributions | `FEAT-16-01` | `FR-SAV-001` |
| `SCR-030` | Analysis & Insights | 11 Analysis & Reports + 20 Insights | Visual spending/income/trend analytics & insights | Tab 4 (`Analysis`) | `SCR-031`, `SCR-040` (Export), `SCR-032` (Net Worth) | Switch period (`Day/Week/Month/Year/Custom`), filter, drill into category, export | Donut breakdown, bar & line charts, insights | `FEAT-11-01`, `FEAT-20-01` | `FR-ANA-001`, `FR-INS-001` |
| `SCR-031` | Detailed Reports & Financial Summary | 11 Analysis & Reports | Tabbed Overview/Income/Expense/Category & Financial Summary | `SCR-030` | `SCR-040` (Export), `SCR-032` | Switch report tabs, select custom range, Export PDF/XLSX/CSV | Net Savings, CC Due, Lent, Borrowed, detailed breakdown | `FEAT-11-02` | `FR-ANA-001` |
| `SCR-032` | Net Worth | 17 Net Worth | Complete Assets vs Liabilities balance sheet | `SCR-033` (`More`), `SCR-031` | `SCR-015`, `SCR-026` | Inspect asset & liability breakdown | Bank/Wallet assets, Lending receivables, CC & Borrowing liabilities | `FEAT-17-01` | `FR-NW-001` |
| `SCR-033` | More Hub | IA / Navigation | Directory to all 14 secondary modules & settings | Tab 5 (`More`) | `SCR-015`, `018`, `021`, `023`, `024`, `026`, `029`, `034`, `035`, `036`, `037`, `041`, `042`, `043` | Navigate to any secondary module | Module labels & optional summary badges | `PR-004` | `FR-HOM-002` |
| `SCR-034` | Subscriptions | 19 Subscription Tracker | Track recurring subscriptions & monthly/annual cost | `SCR-033` (`More`) | Add/Edit Subscription modal | Add, Pause/Resume, Cancel, link to Schedule | Monthly/Annual totals, renewal countdowns | `FEAT-19-01` | `FR-SUB-001` |
| `SCR-035` | Receipts & Documents | 18 Receipt Management | Centralized gallery & integrity preview of attachments | `SCR-033` (`More`), `SCR-011` | `SCR-011`, Fullscreen Viewer | Filter, preview image/PDF, verify checksum, delete | Receipt metadata, file URIs, SHA-256 status | `FEAT-18-01` | `FR-RCP-001` |

### E. Notifications, Data Management, Settings, Security & Help

| Screen ID | Screen Name | Module | Purpose | Entry Point(s) | Exit / Nav Destinations | Main Actions | Required Information | Related Features | Dependencies |
|---|---|---|---|---|---|---|---|---|---|
| `SCR-036` | Notifications & Reminders | 13 Notifications | In-app notification inbox & reminder schedule preferences | `SCR-033` (`More`), `SCR-007` Bell | Target module screens | Mark read/clear, toggle budget/bill/card/debt/daily reminders, set reminder time | Unread alerts, notification preferences | `FEAT-13-01..02` | `FR-NOT-001` |
| `SCR-037` | Data Management Hub | 14 Backup/Restore/Import/Export | Entry point for Backup & Restore and Import & Export | `SCR-033` (`More`) | `SCR-038`, `SCR-040` | Open Backup & Restore, Open Import & Export | Last backup status, local DB size | `FEAT-14-01..04` | `FR-BAK-001..003` |
| `SCR-038` | Backup & Restore | 14 Backup & Restore | Manage Google Drive & local encrypted backups | `SCR-037`, `SCR-041` | `SCR-039`, Recovery Credentials modal | Connect Drive, Back Up Now, Restore, toggle Auto Backup/Attachments, view History | Last backup size/date, Drive status, history rows | `FEAT-14-01..02` | `FR-BAK-001..002` |
| `SCR-039` | Restore Flow & Preview | 14 Backup & Restore | Guided Drive/local `.fzbak` selection, passphrase & preview | `SCR-038`, `SCR-002` | `SCR-007` (stack reset), `SCR-044` | Pick backup, enter passphrase, inspect record summary, Confirm Restore | Remote/local archive list, decrypted manifest preview | `FEAT-14-02` | `FR-BAK-002` |
| `SCR-040` | Import & Export | 14 Import & Export | Export CSV/XLSX/PDF/JSON & import with mapping/dedup preview | `SCR-037`, `SCR-030`, `SCR-031` | `goBack()` | Pick export format/filters/attachments, Export; Pick import file, map columns, Preview, Confirm | Transaction counts, column mappings, duplicate/error counts | `FEAT-14-03..04` | `FR-BAK-003` |
| `SCR-041` | Settings | 12 Settings | Appearance, Regional Formatting, General Preferences & Profile | `SCR-033` (`More`) | `SCR-038`, `SCR-042`, `SCR-043` | Set theme/accent, currency, date/time/decimal/week-start, default tx view, display name | `app_settings` preferences | `FEAT-12-01..03` | `FR-SET-001` |
| `SCR-042` | Security & Privacy | 15 Security & Privacy | Manage App Lock, Biometrics, PIN, Auto Lock, Hide Balances, Recents Privacy | `SCR-033` (`More`), `SCR-041` | `SCR-045` (Security Activity), PIN Change modal | Toggle App Lock, Biometrics, Hide Balances, App Switcher Privacy; set Auto Lock; Change PIN | Current security settings, biometric support | `FEAT-15-01..04` | `FR-SEC-001` |
| `SCR-043` | Help & About | 01 App Foundation | Offline guide, accounting rules summary, version, license & diagnostics | `SCR-033` (`More`), `SCR-041` | `SCR-044` | Read FAQ/rules, inspect version/SQLCipher status, open Diagnostics | App version, MIT license, privacy notice | `FEAT-01-03` | `PR-025` |
| `SCR-044` | Recovery Diagnostics | 14 Backup & Restore | Troubleshoot DB init / interrupted restore / Drive errors | `SCR-001` (on error), `SCR-038`, `SCR-043` | `SCR-039`, `SCR-007` | Retry DB init, Launch Drive Restore, inspect safety marker status | `restore_state.json` diagnostics, error message | `FEAT-14-02` | `FR-FND-001`, `FR-BAK-002` |
| `SCR-045` | Security Activity Log | 15 Security & Privacy | Chronological audit log of local security events | `SCR-042` | `goBack()` | Filter/clear old log events | Timestamped local security events (`PIN_CHANGED`, `LOCKOUT`, etc.) | `FEAT-15-04` | `FR-SEC-001` |


## 2. Approved Step 02 Screen Constraints

- **Navigation:** `Home | Transactions | Calendar | Analysis | More`; Settings is inside More (OD-002 owner-approved).
- **Platform:** Android-only v1. All screen specifications and interaction states target Android (OD-005 owner-approved).
- **Branding:** Use the official Finzera pin-F emblem and wordmark (OD-004 owner-approved).
- **Currency:** Multi-currency is in v1 (OD-011). Screens must show account/transaction currency, selected reporting currency, converted summary amounts, and an explicit conversion/rate state where relevant. FX provider and detailed conversion rules remain OD-016.
- **Home balance:** Net Cash/Card Balance in reporting currency (OD-012), with liquid balances and credit-card outstanding separately visible.
- **Local-first:** Remove Log Out and live Data Sync controls. Google Drive connection belongs only in Backup & Restore (OD-010).
- **Settings completeness from Source B1/B3:** Include language, font size, compact/comfortable layout, date/time/decimal/group separators, currency position, default account/category, week start, default transaction view, and default analysis period.
