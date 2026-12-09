# Feature Dependency Matrix — Finzera (All `51` Features)

> **Document ID:** `DOC-IMP-003`  
> **Step:** Step 03 — Feature-Level Dependency & Blocker Tracking  
> **Status Governance:** Features directly gated on an unresolved `BLOCKS STEP 03` decision carry `OWNER_APPROVAL_REQUIRED`; features awaiting an upstream feature that requires owner approval carry `BLOCKED`. **Zero** features are prematurely marked `READY`.  
> **Last Updated:** 2026-12-09  

---

## 1. Critical Blocker Summary (`BLOCKS STEP 03`)

| Decision ID | Unlocks Immediately Upon Owner Approval | Downstream Ripple Impact |
|---|---|---|
| `OD-006` | `FEAT-01-01` (DB runtime & `MIG-001`) + all repository classes | Unlocks entire `PHASE-01`..`PHASE-08` execution tree (`51` features) |
| `OD-007` | Standardized form hooks across all create/edit routes (`SCR-010`, `017`, `020`, `022`, `025`, `040`) | `17` interactive form/CRUD features across `PHASE-02`..`PHASE-08` |
| `OD-008` | `FEAT-13-02` (OS local notifications), `FEAT-14-01` (WorkManager auto-backup schedule copy) | `FEAT-04-01`, `FEAT-04-02`, `FEAT-19-01` OS reminder integration |
| `OD-009` | `FEAT-15-01` Forgot-PIN / Reset-and-Restore behavior (`SCR-006`) | Unlocks `PHASE-01` security gate sign-off |
| `OD-014` | `FEAT-11-01`, `FEAT-11-02`, `FEAT-14-03`, `FEAT-14-04` (charts & XLSX) | Unlocks Analytics & Spreadsheet Portability (`PHASE-07`/`08`) |
| `OD-016` | `FEAT-05-05` & `MIG-002` (FX policy, snapshot storage, cross-currency transfers/totals) | Required before multi-currency execution in `PHASE-04`–`PHASE-08` |

---

## 2. Complete 51-Feature Topological Matrix

| Order | Feature ID | Feature Name | Phase | Feature Prerequisites | Open Decision Blocker(s) | DB Entities Used | Unlocks Downstream | Tracking Status |
|---|---|---|---|---|---|---|---|---|
| 1 | `FEAT-01-01` | Encrypted Local Runtime & Migrations | `PHASE-01` | `PHASE-00` | **`OD-006`** | `schema_migrations`, `app_settings` | All `50` other features | **`OWNER_APPROVAL_REQUIRED`** |
| 2 | `FEAT-12-01` | Theme & Accent Personalization | `PHASE-01` | `FEAT-01-01` | `OD-006` *(via 01-01)* | `app_settings` | Shell & UI theming | **`BLOCKED`** |
| 3 | `FEAT-12-02` | Regional Formatting & General Preferences | `PHASE-01` | `FEAT-01-01` | `OD-006` *(via 01-01)* | `app_settings` | Currency/Date formatters | **`BLOCKED`** |
| 4 | `FEAT-15-01` | App Lock (4–6 Digit PIN) & Lockout | `PHASE-01` | `FEAT-01-01` | **`OD-009`**, `OD-006` | `security_events` *(SecureStore keys)* | `FEAT-15-02..04`, `FEAT-01-02` | **`OWNER_APPROVAL_REQUIRED`** |
| 5 | `FEAT-15-02` | Biometric Authentication | `PHASE-01` | `FEAT-15-01` | `OD-009`, `OD-006` | `app_settings`, `security_events` | `FEAT-01-02` | **`BLOCKED`** |
| 6 | `FEAT-15-03` | Hide Balances & `FLAG_SECURE` | `PHASE-01` | `FEAT-15-01` | `OD-006` *(via 15-01)* | `app_settings` | `FEAT-02-01` | **`BLOCKED`** |
| 7 | `FEAT-07-01` | Seed & Custom Categories CRUD | `PHASE-02` | `FEAT-01-01` | **`OD-007`**, `OD-006` | `categories` | `FEAT-07-02`, `01-02`, `03-01..02`, `06-01` | **`OWNER_APPROVAL_REQUIRED`** |
| 8 | `FEAT-07-02` | Safe Category Archiving | `PHASE-02` | `FEAT-07-01` | `OD-006` | `categories` | Clean pickers + history | **`BLOCKED`** |
| 9 | `FEAT-05-01` | Bank & Wallet Accounts CRUD + Archiving | `PHASE-02` | `FEAT-01-01` | **`OD-007`**, `OD-006` | `accounts` | `FEAT-05-02`, `05-03`, `05-05`, `03-01..03`, `09-02` | **`OWNER_APPROVAL_REQUIRED`** |
| 10 | `FEAT-05-02` | Credit Card Management & Pay Now | `PHASE-02` | `FEAT-05-01` | **`OD-007`**, `OD-006` | `accounts` | `FEAT-03-01`, `03-03`, `17-01`, `13-02` | **`OWNER_APPROVAL_REQUIRED`** |
| 11 | `FEAT-08-01` | Custom Tags CRUD & Multi-Tagging | `PHASE-02` | `FEAT-01-01` | **`OD-007`**, `OD-006` | `tags`, `transaction_tags` | `FEAT-03-01..03`, `FEAT-21-02` | **`OWNER_APPROVAL_REQUIRED`** |
| 12 | `FEAT-01-02` | Onboarding Wizard & Restore Entry | `PHASE-02` | `FEAT-01-01`, `12-02`, `15-01`, `07-01` | `OD-006`, `OD-007`, `OD-009` | `app_settings`, `categories` | First-run launch to `Home` | **`BLOCKED`** |
| 13 | `FEAT-03-01` | Expense Recording | `PHASE-03` | `FEAT-05-01..02`, `07-01`, `08-01` | **`OD-007`**, `OD-006` | `transactions`, `accounts`, `transaction_tags` | `FEAT-03-04..07`, `06-01`, `11-01`, `18-01` | **`OWNER_APPROVAL_REQUIRED`** |
| 14 | `FEAT-03-02` | Income Recording | `PHASE-03` | `FEAT-05-01`, `07-01`, `08-01` | **`OD-007`**, `OD-006` | `transactions`, `accounts`, `transaction_tags` | `FEAT-03-05`, `03-07`, `02-02`, `11-01` | **`OWNER_APPROVAL_REQUIRED`** |
| 15 | `FEAT-03-03` | Transfer & Credit Card Bill Pay | `PHASE-03` | `FEAT-05-01..02`, `08-01` | **`OD-007`**, `OD-016` *(cross-ccy)* | `transactions`, `accounts`, `transaction_tags` | `FEAT-03-05`, `03-07`, `04-01` | **`OWNER_APPROVAL_REQUIRED`** |
| 16 | `FEAT-03-05` | Tx Details, Edit, Duplicate & Delete | `PHASE-03` | `FEAT-03-01..03` | **`OD-007`**, `OD-006` | `transactions`, `transaction_splits`, `accounts` | `FEAT-03-04`, `03-06` | **`BLOCKED`** |
| 17 | `FEAT-03-07` | Ledger Views (`Day`/`Calendar`/`Custom`) | `PHASE-03` | `FEAT-03-01..03` | `OD-006` | `transactions`, `categories`, `accounts` | `FEAT-21-01`, `21-02`, `14-03` | **`BLOCKED`** |
| 18 | `FEAT-21-01` | Global Keyword Transaction Search | `PHASE-03` | `FEAT-03-07` | `OD-006` | `transactions`, `categories`, `tags`, `contacts`, `accounts` | `FEAT-21-02` | **`BLOCKED`** |
| 19 | `FEAT-21-02` | Multi-Criteria Filter Sheet & Chips | `PHASE-03` | `FEAT-21-01`, `08-01` | `OD-006`, `OD-007` | `transactions`, `categories`, `tags`, `accounts` | Filtered Ledger/Calendar/Export | **`BLOCKED`** |
| 20 | `FEAT-02-01` | Hero Net Balance Card & Privacy Mask | `PHASE-03` | `FEAT-05-01..02`, `15-03` | `OD-006`, **`OD-016`** *(mixed ccy)* | `accounts`, `app_settings` | `SCR-007` top card | **`OWNER_APPROVAL_REQUIRED`** |
| 21 | `FEAT-02-02` | Period Cashflow Summary (`Home`) | `PHASE-03` | `FEAT-03-01..03`, `12-02` | `OD-006`, **`OD-016`** *(mixed ccy)* | `transactions`, `app_settings` | `SCR-007` KPI cards | **`OWNER_APPROVAL_REQUIRED`** |
| 22 | `FEAT-02-03` | Home Quick Actions & `+` FAB | `PHASE-03` | `FEAT-03-01..03` | `OD-006` | None (route dispatch) | Fast tx capture | **`BLOCKED`** |
| 23 | `FEAT-02-04` | Accounts Strip, Budgets & Recent Tx (`Home`) | `PHASE-03` | `FEAT-05-01`, `03-01..03` *(soft hook to `06-01`)* | `OD-006` | `accounts`, `transactions`, `budgets` | Complete `SCR-007` Home | **`BLOCKED`** |
| 24 | `FEAT-05-05` | Multi-Currency Accounts & Reporting (`FX`) | `PHASE-04` | `FEAT-05-01..02`, `03-01..03`, `02-01..02` | **`OD-016`** (**PRIMARY GATE**) | `accounts`, `transactions`, `app_settings`, `MIG-002` (`fx_rates`) | Consolidated `Home`, `Analysis`, `Net Worth`, Cross-ccy Transfers | **`OWNER_APPROVAL_REQUIRED`** |
| 25 | `FEAT-03-04` | Split Expense | `PHASE-05` | `FEAT-03-01`, `03-05` | `OD-007`, `OD-016` | `transactions`, `transaction_splits`, `categories` | `FEAT-06-01`, `11-01` | **`BLOCKED`** |
| 26 | `FEAT-03-06` | Partial & Full Expense Refunds | `PHASE-05` | `FEAT-03-01`, `03-05`, `05-05` | `OD-007`, **`OD-016`** | `transactions`, `accounts` | `FEAT-06-01`, `11-01` | **`BLOCKED`** |
| 27 | `FEAT-05-03` | Account Balance Adjustment | `PHASE-05` | `FEAT-05-01`, `05-02` | `OD-007`, `OD-006` | `accounts`, `transactions` | Statement reconciliation | **`BLOCKED`** |
| 28 | `FEAT-06-01` | Overall & Category Budgets CRUD | `PHASE-06` | `FEAT-03-04`, `03-06`, `07-01`, `05-05` | `OD-007`, **`OD-016`**, `OD-013`*(impl)* | `budgets`, `budget_categories`, `transactions`, `transaction_splits` | `FEAT-06-02`, `02-04` | **`BLOCKED`** |
| 29 | `FEAT-06-02` | Budget Threshold Evaluation & Warnings | `PHASE-06` | `FEAT-06-01` | `OD-006` | `budgets`, `notifications` | `FEAT-13-01` | **`BLOCKED`** |
| 30 | `FEAT-04-01` | Recurring Schedule CRUD, Pause & Skip | `PHASE-06` | `FEAT-03-01..03`, `05-01`, `07-01` | `OD-007`, `OD-008` | `scheduled_transactions` | `FEAT-04-02`, `10-01`, `19-01`, `13-02` | **`BLOCKED`** |
| 31 | `FEAT-04-02` | Idempotent Auto-Post Scheduler | `PHASE-06` | `FEAT-04-01` | `OD-006`, `OD-015`*(impl)* | `scheduled_transactions`, `transactions`, `accounts` | Auto-posted ledger entries | **`BLOCKED`** |
| 32 | `FEAT-09-01` | Local Contacts Directory | `PHASE-06` | `FEAT-01-01` | `OD-007`, `OD-006` | `contacts` | `FEAT-09-02`, optional tx contact | **`BLOCKED`** |
| 33 | `FEAT-09-02` | Lending & Borrowing Ledger | `PHASE-06` | `FEAT-09-01`, `05-01`, `03-05`, `05-05` | `OD-007`, `OD-016` | `debts`, `transactions`, `accounts` | `FEAT-09-03`, `17-01`, `13-02` | **`BLOCKED`** |
| 34 | `FEAT-09-03` | Partial & Full Debt Repayments | `PHASE-06` | `FEAT-09-02` | `OD-007`, `OD-016` | `debt_repayments`, `debts`, `transactions`, `accounts` | Accurate open receivables/liabilities | **`BLOCKED`** |
| 35 | `FEAT-10-01` | Monthly Calendar Grid & Activity Dots | `PHASE-06` | `FEAT-03-01..03`, `04-01`, `09-02` | `OD-006` | `transactions`, `scheduled_transactions`, `debts` | `FEAT-10-02` | **`BLOCKED`** |
| 36 | `FEAT-10-02` | Chronological Day View Timeline | `PHASE-06` | `FEAT-10-01` | `OD-006` | `transactions` | Intra-day audit view | **`BLOCKED`** |
| 37 | `FEAT-19-01` | Subscription Catalog & Cost Normalization | `PHASE-06` | `FEAT-04-01`, `05-01`, `07-01` | `OD-007`, `OD-008` | `subscriptions`, `scheduled_transactions` | `FEAT-13-02` | **`BLOCKED`** |
| 38 | `FEAT-13-01` | In-App Notification Inbox | `PHASE-06` | `FEAT-06-02`, `04-01` | `OD-006` | `notifications` | `FEAT-13-02`, Home Bell badge | **`BLOCKED`** |
| 39 | `FEAT-13-02` | Local OS Reminder Scheduling | `PHASE-06` | `FEAT-13-01`, `04-01`, `05-02`, `09-02`, `19-01` | **`OD-008`** | `notifications`, `app_settings` | Proactive offline OS reminders | **`OWNER_APPROVAL_REQUIRED`** |
| 40 | `FEAT-18-01` | Receipt Attachments & Document Vault | `PHASE-07` | `FEAT-03-01..05` | `OD-006` | `attachments`, `transactions` | `FEAT-14-01` (optional archive bundle) | **`BLOCKED`** |
| 41 | `FEAT-16-01` | Savings Goals & Contributions | `PHASE-07` | `FEAT-05-01`, `05-05` | `OD-007`, `OD-016` | `savings_goals`, `goal_contributions` | Goal tracking on `SCR-029` & `SCR-031` | **`BLOCKED`** |
| 42 | `FEAT-17-01` | Net Worth Balance Sheet | `PHASE-07` | `FEAT-05-01..02`, `09-02`, `05-05` | `OD-006`, **`OD-016`** | `accounts`, `debts`, `MIG-002` | Holistic wealth screen `SCR-032` | **`BLOCKED`** |
| 43 | `FEAT-11-01` | Visual Analytics Charts (`Donut/Bar/Trend`) | `PHASE-07` | `FEAT-03-04`, `03-06`, `05-05` | **`OD-014`**, **`OD-016`** | `transactions`, `transaction_splits`, `categories` | `FEAT-11-02`, `FEAT-20-01` | **`OWNER_APPROVAL_REQUIRED`** |
| 44 | `FEAT-11-02` | Detailed Financial Summary & Report Export | `PHASE-07` | `FEAT-11-01`, `06-01`, `09-02` | **`OD-014`**, **`OD-016`** | `transactions`, `budgets`, `debts`, `accounts` | Portable PDF/XLSX/CSV reports | **`OWNER_APPROVAL_REQUIRED`** |
| 45 | `FEAT-20-01` | Deterministic Spending & Income Insights | `PHASE-07` | `FEAT-11-01` | `OD-014`, `OD-016` | `transactions`, `categories` | Analysis callout cards | **`BLOCKED`** |
| 46 | `FEAT-14-01` | Encrypted Google Drive & Local Backup | `PHASE-08` | `FEAT-01-01`, `FEAT-18-01` | **`OD-008`** *(WorkManager copy)*, `OD-006` | `backup_history`, `attachments` | `FEAT-14-02` | **`OWNER_APPROVAL_REQUIRED`** |
| 47 | `FEAT-14-02` | Crash-Safe Atomic Restore | `PHASE-08` | `FEAT-14-01`, `FEAT-01-02` | `OD-009`, `OD-006` | All `21+` tables + `backup_history` | Recovery diagnostics & onboarding restore | **`BLOCKED`** |
| 48 | `FEAT-14-03` | Filtered Data Export (`CSV/XLSX/PDF/JSON`) | `PHASE-08` | `FEAT-03-07`, `21-02`, `18-01` | **`OD-014`** | `transactions`, `transaction_tags`, `attachments` | Portable data export | **`OWNER_APPROVAL_REQUIRED`** |
| 49 | `FEAT-14-04` | Guided Import (`CSV/XLSX/JSON`) | `PHASE-08` | `FEAT-03-01..03`, `05-01`, `07-01`, `05-05` | **`OD-014`**, `OD-007`, `OD-016` | `transactions`, `accounts`, `categories` | Spreadsheet onboarding migration | **`OWNER_APPROVAL_REQUIRED`** |
| 50 | `FEAT-15-04` | Security Activity Log | `PHASE-08` | `FEAT-15-01`, `FEAT-14-01` | `OD-006` | `security_events` | `SCR-045` audit inspection | **`BLOCKED`** |
| 51 | `FEAT-01-03` | Help, Accounting Guide & Diagnostics | `PHASE-08` | `FEAT-01-01`, `FEAT-14-02` | `OD-006` | `app_settings` *(metadata only)* | Self-service diagnostics `SCR-043`/`044` | **`BLOCKED`** |
