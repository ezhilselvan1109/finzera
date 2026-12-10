# Feature Dependency Matrix — Finzera (All `51` Features)

> **Document ID:** `DOC-IMP-003`  
> **Step:** Step 03 — Feature-Level Dependency & Blocker Tracking  
> **Status Governance:** All `OD-*` owner decisions (`OD-006`–`OD-009`, `OD-013`–`OD-016`) are **CLOSED — OWNER APPROVED (2026-12-09)**, all four `OD-016` FX contracts are **CLOSED — OWNER APPROVED (2026-12-10)**, all four `PHASE-05` decisions (`OD-P5-01`–`OD-P5-04` Option A) are **CLOSED — OWNER APPROVED (2026-12-10)**, and all five `PHASE-06` decisions (`OD-P6-01`–`OD-P6-05`) are **CLOSED — OWNER APPROVED (2026-12-10)**. All **`39`** features across `PHASE-01` (`6`), `PHASE-02` (`6`), `PHASE-03` (`11`), `PHASE-04` (`1`: `FEAT-05-05`), `PHASE-05` (`3`: `FEAT-03-04`, `FEAT-03-06`, `FEAT-05-03`), and `PHASE-06` (`12`) are **`COMPLETED`**. The remaining **`12`** features (`PHASE-07`–`PHASE-08`) remain accurately **`BLOCKED`** pending explicit owner `PHASE-07` authorization (`0` features carry `OWNER_APPROVAL_REQUIRED`).  
> **Last Updated:** 2026-12-10  

---

## 1. Ratified Owner Decisions (`2026-12-09` — Zero `OD-*` Blockers Remaining)

| Decision ID | Approved Option & Architectural Impact | Feature Unblocking Result |
|---|---|---|
| `OD-006` | **Option A:** Hand-written Typed Repositories + serialized `TransactionManager` | Clears governance blocker on `FEAT-01-01` & all 21 SQLite modules (`PHASE-00` ready upon Step 04 auth) |
| `OD-007` | **Option A:** Uniform Controlled React State + reusable field hooks + Zod 4 *(no RHF)* | Clears governance blocker on `17` form-driven features (`PHASE-02`–`PHASE-08`) |
| `OD-008` | **Option A:** `expo-notifications` SDK 55 local-only + `"Preferred Window (Best-Effort)"` copy | Clears governance blocker on `FEAT-13-02`, `FEAT-04-01/02`, `FEAT-14-01`, `FEAT-19-01` |
| `OD-009` | **Option A:** Enrolled biometric fallback + Wipe & Restore `.fzbak` + onboarding PIN warning | Clears governance blocker on `FEAT-15-01`, `FEAT-14-02`, `FEAT-01-02` |
| `OD-014` | **Option A:** Custom `react-native-svg` Donut/Bar/Line + `fflate` OOXML `.xlsx` adapter | Clears governance blocker on `FEAT-11-01`, `FEAT-11-02`, `FEAT-14-03`, `FEAT-14-04` |
| `OD-016` | **Option B:** Hybrid local FX store + separated tx-date vs current balance valuations | Clears governance blocker on `FEAT-05-05` (`MIG-002`) & multi-currency Home/Ledger/Analysis/Net Worth |
| `OD-013`, `OD-015` | **Option A:** Strict budget non-rollover; auto-post `<=12` overdue (`>12` confirm) | Clears implementation defaults for `FEAT-06-01`, `FEAT-04-02` |

---

## 2. Complete 51-Feature Topological Matrix (Ratified)

| Order | Feature ID | Feature Name | Phase | Genuine Upstream Prerequisite(s) | Ratified Decision Reference(s) | DB Entities Used | Unlocks Downstream | Tracking Status |
|---|---|---|---|---|---|---|---|---|
| 1 | `FEAT-01-01` | Encrypted Local Runtime & Migrations | `PHASE-01` | `PHASE-00` (`TSK-0000-01..03`) | `OD-006` (Approved Opt A) | `schema_migrations`, `app_settings` | All `50` other features | **`COMPLETED`** |
| 2 | `FEAT-12-01` | Theme & Accent Personalization | `PHASE-01` | `FEAT-01-01` | `OD-003`, `OD-006` | `app_settings` | Shell & UI theming | **`COMPLETED`** |
| 3 | `FEAT-12-02` | Regional Formatting & General Preferences | `PHASE-01` | `FEAT-01-01` | `OD-010`, `OD-011`, `OD-006` | `app_settings` | Currency/Date formatters | **`COMPLETED`** |
| 4 | `FEAT-15-01` | App Lock (4–6 Digit PIN) & Lockout | `PHASE-01` | `FEAT-01-01` | `OD-009` (Approved Opt A) | `security_events` *(SecureStore keys)* | `FEAT-15-02..04`, `FEAT-01-02` | **`COMPLETED`** |
| 5 | `FEAT-15-02` | Biometric Authentication | `PHASE-01` | `FEAT-15-01` | `OD-009` (Approved Opt A) | `app_settings`, `security_events` | `FEAT-01-02` | **`COMPLETED`** |
| 6 | `FEAT-15-03` | Hide Balances & `FLAG_SECURE` | `PHASE-01` | `FEAT-15-01` | `OD-005` | `app_settings` | `FEAT-02-01` | **`COMPLETED`** |
| 7 | `FEAT-07-01` | Seed & Custom Categories CRUD | `PHASE-02` | `FEAT-01-01` | `OD-007` (Approved Opt A) | `categories` | `FEAT-07-02`, `01-02`, `03-01..02`, `06-01` | **`COMPLETED`** |
| 8 | `FEAT-07-02` | Safe Category Archiving | `PHASE-02` | `FEAT-07-01` | `OD-006` | `categories` | Clean pickers + history | **`COMPLETED`** |
| 9 | `FEAT-05-01` | Bank & Wallet Accounts CRUD + Archiving | `PHASE-02` | `FEAT-01-01` | `OD-007` (Approved Opt A) | `accounts` | `FEAT-05-02`, `05-03`, `05-05`, `03-01..03`, `09-02` | **`COMPLETED`** |
| 10 | `FEAT-05-02` | Credit Card Management & Pay Now | `PHASE-02` | `FEAT-05-01` | `OD-007` | `accounts` | `FEAT-03-01`, `03-03`, `17-01`, `13-02` | **`COMPLETED`** |
| 11 | `FEAT-08-01` | Custom Tags CRUD & Multi-Tagging | `PHASE-02` | `FEAT-01-01` | `OD-007` (Approved Opt A) | `tags`, `transaction_tags` | `FEAT-03-01..03`, `FEAT-21-02` | **`COMPLETED`** |
| 12 | `FEAT-01-02` | Onboarding Wizard & Restore Entry | `PHASE-02` | `FEAT-01-01`, `12-02`, `15-01`, `07-01` | `OD-007`, `OD-009` | `app_settings`, `categories` | First-run launch to `Home` | **`COMPLETED`** |
| 13 | `FEAT-03-01` | Expense Recording | `PHASE-03` | `FEAT-05-01..02`, `07-01`, `08-01` | `OD-007` (Approved Opt A) | `transactions`, `accounts`, `transaction_tags` | `FEAT-03-04..07`, `06-01`, `11-01`, `18-01` | **`COMPLETED`** |
| 14 | `FEAT-03-02` | Income Recording | `PHASE-03` | `FEAT-05-01`, `07-01`, `08-01` | `OD-007` (Approved Opt A) | `transactions`, `accounts`, `transaction_tags` | `FEAT-03-05`, `03-07`, `02-02`, `11-01` | **`COMPLETED`** |
| 15 | `FEAT-03-03` | Transfer & Credit Card Bill Pay | `PHASE-03` | `FEAT-05-01..02`, `08-01` | `OD-007`, `OD-016` (Approved Opt B) | `transactions`, `accounts`, `transaction_tags` | `FEAT-03-05`, `03-07`, `04-01` | **`COMPLETED`** |
| 16 | `FEAT-03-05` | Tx Details, Edit, Duplicate & Delete | `PHASE-03` | `FEAT-03-01..03` | `OD-007`, `OD-016` | `transactions`, `transaction_splits`, `accounts` | `FEAT-03-04`, `03-06` | **`COMPLETED`** |
| 17 | `FEAT-03-07` | Ledger Views (`Day`/`Calendar`/`Custom`) | `PHASE-03` | `FEAT-03-01..03` | `OD-006` | `transactions`, `categories`, `accounts` | `FEAT-21-01`, `21-02`, `14-03` | **`COMPLETED`** |
| 18 | `FEAT-21-01` | Global Keyword Transaction Search | `PHASE-03` | `FEAT-03-07` | `OD-006` | `transactions`, `categories`, `tags`, `contacts`, `accounts` | `FEAT-21-02` | **`COMPLETED`** |
| 19 | `FEAT-21-02` | Multi-Criteria Filter Sheet & Chips | `PHASE-03` | `FEAT-21-01`, `08-01` | `OD-007` | `transactions`, `categories`, `tags`, `accounts` | Filtered Ledger/Calendar/Export | **`COMPLETED`** |
| 20 | `FEAT-02-01` | Hero Net Balance Card & Privacy Mask | `PHASE-03` | `FEAT-05-01..02`, `15-03` | `OD-012`, `OD-016` (Approved Opt B) | `accounts`, `app_settings` | `SCR-007` top card | **`COMPLETED`** |
| 21 | `FEAT-02-02` | Period Cashflow Summary (`Home`) | `PHASE-03` | `FEAT-03-01..03`, `12-02` | `OD-016` (Approved Opt B) | `transactions`, `app_settings` | `SCR-007` KPI cards | **`COMPLETED`** |
| 22 | `FEAT-02-03` | Home Quick Actions & `+` FAB | `PHASE-03` | `FEAT-03-01..03` | `OD-006` | None (route dispatch) | Fast tx capture | **`COMPLETED`** |
| 23 | `FEAT-02-04` | Accounts Strip, Budgets & Recent Tx (`Home`) | `PHASE-03` | `FEAT-05-01`, `03-01..03` *(soft hook to `06-01`)* | `OD-006` | `accounts`, `transactions`, `budgets` | Complete `SCR-007` Home | **`COMPLETED`** |
| 24 | `FEAT-05-05` | Multi-Currency Accounts & Reporting (`FX`) | `PHASE-04` | `FEAT-05-01..02`, `03-01..03`, `02-01..02` | `OD-016` (Approved Opt B + 4 FX Contracts) | `accounts`, `transactions`, `app_settings`, `MIG-002` (`fx_rates`, `fx_rate_history`) | Consolidated `Home`, `Analysis`, `Net Worth`, Cross-ccy Transfers | **`COMPLETED`** *(Verified 2026-12-10 across Jest & `OPPO CPH2269`)* |
| 25 | `FEAT-03-04` | Split Expense | `PHASE-05` | `FEAT-03-01`, `03-05` | `OD-007`, `OD-016`, `OD-P5-01` | `transactions`, `transaction_splits`, `categories` | `FEAT-06-01`, `11-01` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-05`)* |
| 26 | `FEAT-03-06` | Partial & Full Expense Refunds | `PHASE-05` | `FEAT-03-01`, `03-05`, `05-05` | `OD-007`, `OD-016`, `OD-P5-02..04` | `transactions`, `accounts` | `FEAT-06-01`, `11-01` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-05`)* |
| 27 | `FEAT-05-03` | Account Balance Adjustment | `PHASE-05` | `FEAT-05-01`, `05-02` | `OD-007` | `accounts`, `transactions` | Statement reconciliation | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-05`)* |
| 28 | `FEAT-06-01` | Overall & Category Budgets CRUD | `PHASE-06` | `FEAT-03-04`, `03-06`, `07-01`, `05-05` | `OD-007`, `OD-013`, `OD-016`, `OD-P6-01` | `budgets`, `budget_categories`, `transactions`, `transaction_splits` | `FEAT-06-02`, `02-04` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 29 | `FEAT-06-02` | Budget Threshold Evaluation & Warnings | `PHASE-06` | `FEAT-06-01` | `OD-006` | `budgets`, `notifications` | `FEAT-13-01` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 30 | `FEAT-04-01` | Recurring Schedule CRUD, Pause & Skip | `PHASE-06` | `FEAT-03-01..03`, `05-01`, `07-01` | `OD-007`, `OD-008` | `scheduled_transactions` | `FEAT-04-02`, `10-01`, `19-01`, `13-02` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 31 | `FEAT-04-02` | Idempotent Auto-Post Scheduler | `PHASE-06` | `FEAT-04-01` | `OD-015` (Approved Opt A), `OD-P6-03` | `scheduled_transactions`, `transactions`, `accounts` | Auto-posted ledger entries | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 32 | `FEAT-09-01` | Local Contacts Directory | `PHASE-06` | `FEAT-01-01` | `OD-007` | `contacts` | `FEAT-09-02`, optional tx contact | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 33 | `FEAT-09-02` | Lending & Borrowing Ledger | `PHASE-06` | `FEAT-09-01`, `05-01`, `03-05`, `05-05` | `OD-007`, `OD-016`, `OD-P6-02` | `debts`, `transactions`, `accounts` | `FEAT-09-03`, `17-01`, `13-02` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 34 | `FEAT-09-03` | Partial & Full Debt Repayments | `PHASE-06` | `FEAT-09-02` | `OD-007`, `OD-016`, `OD-P6-02` | `debt_repayments`, `debts`, `transactions`, `accounts` | Accurate open receivables/liabilities | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 35 | `FEAT-10-01` | Monthly Calendar Grid & Activity Dots | `PHASE-06` | `FEAT-03-01..03`, `04-01`, `09-02` | `OD-006` | `transactions`, `scheduled_transactions`, `debts` | `FEAT-10-02` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 36 | `FEAT-10-02` | Chronological Day View Timeline | `PHASE-06` | `FEAT-10-01` | `OD-006` | `transactions` | Intra-day audit view | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 37 | `FEAT-19-01` | Subscription Catalog & Cost Normalization | `PHASE-06` | `FEAT-04-01`, `05-01`, `07-01` | `OD-007`, `OD-008`, `OD-P6-04` | `subscriptions`, `scheduled_transactions` | `FEAT-13-02` | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 38 | `FEAT-13-01` | In-App Notification Inbox | `PHASE-06` | `FEAT-06-02`, `04-01` | `OD-006` | `notifications` | `FEAT-13-02`, Home Bell badge | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 39 | `FEAT-13-02` | Local OS Reminder Scheduling | `PHASE-06` | `FEAT-13-01`, `04-01`, `05-02`, `09-02`, `19-01` | `OD-008` (Approved Opt A), `OD-P6-05` | `notifications`, `app_settings` | Proactive offline OS reminders | **`COMPLETED`** *(Verified 2026-12-10 in `PHASE-06`)* |
| 40 | `FEAT-18-01` | Receipt Attachments & Document Vault | `PHASE-07` | `FEAT-03-01..05` | `OD-006` | `attachments`, `transactions` | `FEAT-14-01` (optional archive bundle) | **`BLOCKED`** |
| 41 | `FEAT-16-01` | Savings Goals & Contributions | `PHASE-07` | `FEAT-05-01`, `05-05` | `OD-007`, `OD-016` | `savings_goals`, `goal_contributions` | Goal tracking on `SCR-029` & `SCR-031` | **`BLOCKED`** *(Awaiting `PHASE-07` auth; `PHASE-04` COMPLETE)* |
| 42 | `FEAT-17-01` | Net Worth Balance Sheet | `PHASE-07` | `FEAT-05-01..02`, `09-02`, `05-05` | `OD-016` (Approved Opt B) | `accounts`, `debts`, `MIG-002` | Holistic wealth screen `SCR-032` | **`BLOCKED`** *(Awaiting `PHASE-07` auth; `PHASE-06` COMPLETE)* |
| 43 | `FEAT-11-01` | Visual Analytics Charts (`Donut/Bar/Trend`) | `PHASE-07` | `FEAT-03-04`, `03-06`, `05-05` | `OD-014`, `OD-016` | `transactions`, `transaction_splits`, `categories` | `FEAT-11-02`, `FEAT-20-01` | **`BLOCKED`** *(Awaiting `PHASE-07` auth; `PHASE-05` COMPLETE)* |
| 44 | `FEAT-11-02` | Detailed Financial Summary & Report Export | `PHASE-07` | `FEAT-11-01`, `06-01`, `09-02` | `OD-014`, `OD-016` | `transactions`, `budgets`, `debts`, `accounts` | Portable PDF/`fflate` XLSX/CSV reports | **`BLOCKED`** *(Upstream: `FEAT-11-01`)* |
| 45 | `FEAT-20-01` | Deterministic Spending & Income Insights | `PHASE-07` | `FEAT-11-01` | `OD-014`, `OD-016` | `transactions`, `categories` | Analysis callout cards | **`BLOCKED`** |
| 46 | `FEAT-14-01` | Encrypted Google Drive & Local Backup | `PHASE-08` | `FEAT-01-01`, `FEAT-18-01` | `OD-008` (Approved Opt A) | `backup_history`, `attachments` | `FEAT-14-02` | **`BLOCKED`** *(Upstream: `FEAT-18-01`)* |
| 47 | `FEAT-14-02` | Crash-Safe Atomic Restore | `PHASE-08` | `FEAT-14-01`, `FEAT-01-02` | `OD-009` (Approved Opt A) | All `21+` tables + `backup_history` | Recovery diagnostics & onboarding restore | **`BLOCKED`** |
| 48 | `FEAT-14-03` | Filtered Data Export (`CSV/XLSX/PDF/JSON`) | `PHASE-08` | `FEAT-03-07`, `21-02`, `18-01` | `OD-014` (Approved Opt A) | `transactions`, `transaction_tags`, `attachments` | Portable data export | **`BLOCKED`** *(Upstream: `FEAT-18-01`)* |
| 49 | `FEAT-14-04` | Guided Import (`CSV/XLSX/JSON`) | `PHASE-08` | `FEAT-03-01..03`, `05-01`, `07-01`, `05-05` | `OD-014`, `OD-007`, `OD-016` | `transactions`, `accounts`, `categories` | Spreadsheet onboarding migration | **`BLOCKED`** *(Awaiting `PHASE-08` auth; `PHASE-04` COMPLETE)* |
| 50 | `FEAT-15-04` | Security Activity Log | `PHASE-08` | `FEAT-15-01`, `FEAT-14-01` | `OD-006` | `security_events` | `SCR-045` audit inspection | **`BLOCKED`** |
| 51 | `FEAT-01-03` | Help, Accounting Guide & Diagnostics | `PHASE-08` | `FEAT-01-01`, `FEAT-14-02` | `OD-006` | `app_settings` *(metadata only)* | Self-service diagnostics `SCR-043`/`044` | **`BLOCKED`** |
