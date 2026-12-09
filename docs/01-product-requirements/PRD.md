# Product Requirements Document (PRD) — Finzera

> **Document ID:** `DOC-REQ-001`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Product Purpose & Problem Framing

Finzera gives individuals a single, private, offline-first mobile application to capture daily cashflows, manage multiple bank/wallet/credit-card accounts, enforce spending budgets, track personal loans and shared bills with contacts, monitor subscriptions and savings goals, and inspect real Net Worth—all without surrendering data to third-party servers.

---

## 2. Product Requirements Register (`PR-001` – `PR-026`)

| Product Req ID | Title | Description | Target Persona(s) | Priority | Source Ref | Governance Status |
|---|---|---|---|---|---|---|
| `PR-001` | Local-First Offline Operation | All core finance, budgeting, analytics, calendar, and settings features must work 100% offline with zero mandatory backend. | `PER-001`, `PER-002` | Must Have | `SRC-MP`, `SRC-IMG-15` | CONFIRMED |
| `PR-002` | Exact Minor-Unit Financial Arithmetic | Store and compute all currency values in integer minor units (e.g., paise/cents) so zero rounding drift occurs across balances, splits, or reports. | All | Must Have | `SRC-MP`, `SRC-RUV` | CONFIRMED |
| `PR-003` | First-Run Onboarding & Privacy Setup | Guide new users through welcome intro, primary currency selection, optional 4–6 digit PIN + Biometric enrollment, and optional "Restore from Backup" entry. | `PER-001`, `PER-002` | Must Have | `SRC-IMG-01`, `SRC-RUV` | CONFIRMED (Restore onboarding `PROPOSED`) |
| `PR-004` | 5-Tab Primary Navigation Shell | Organize app navigation into `Home`, `Transactions`, `Calendar`, `Analysis`, and `More` (housing Accounts, Budgets, Categories, Tags, Scheduled, Debts, Goals, Subscriptions, Receipts, Notifications, Data Management, Settings, Security, Help). | All | Must Have | `SRC-MP`, `SRC-IMG-01` | CONFIRMED (Supersedes `Settings` tab in `SRC-IMG-02..19`) |
| `PR-005` | Unified Home Dashboard | Provide immediate greeting, total balance with privacy eye toggle, period-filtered Income/Expense/Savings summary, quick-add actions, account cards, budget progress, and recent transactions. | `PER-001` | Must Have | `SRC-IMG-01`, `SRC-IMG-02` | CONFIRMED |
| `PR-006` | Multi-Type Transaction Management | Record, edit, duplicate, split, filter, search, and delete Expenses, Income, and Transfers with categories, subcategories, accounts, date/time, tags, contacts, attachments, and notes. | `PER-001`, `PER-003` | Must Have | `SRC-MP`, `SRC-IMG-03..08` | CONFIRMED |
| `PR-007` | Multi-Account & Credit Card Accounting | Support Bank Accounts, Wallets (Cash/Digital), and Credit Cards (limit, statement date, due date, outstanding tracking) with opening balances, adjustments, and card bill repayments. | `PER-001` | Must Have | `SRC-MP`, `SRC-IMG-11` | CONFIRMED |
| `PR-008` | Strict Financial Accounting Rules | Enforce non-counting of transfers, single-counting of credit card expenses (not repayments), receivable/liability tracking for lending/borrowing, partial repayments, and atomic reversal on edit/delete. | All | Must Have | `SRC-MP` | CONFIRMED |
| `PR-009` | Hierarchical Categories & Custom Tags | Provide default and customizable Expense/Income categories & subcategories with icons/colors, safe archiving, and cross-cutting multi-tag labeling. | `PER-001` | Must Have | `SRC-MP`, `SRC-IMG-01` | CONFIRMED |
| `PR-010` | Budget Planning & Threshold Alerts | Enable overall and category-scoped budgets across weekly/monthly/yearly/custom periods with progress visualization and alerts at 50%, 75%, 90%, and 100%. | `PER-001`, `PER-004` | Must Have | `SRC-IMG-09` | CONFIRMED |
| `PR-011` | Scheduled & Recurring Transactions | Manage recurring income/expense/transfers (Daily/Weekly/Monthly/Yearly/Custom) with Auto-Post or Reminder-Only modes, pause/resume, and skip occurrence. | `PER-001` | Must Have | `SRC-IMG-13` | CONFIRMED |
| `PR-012` | Contacts, Lending & Borrowing Ledger | Maintain local contacts and track money lent (receivables), money borrowed (liabilities), due dates, and full/partial repayments linked to accounts. | `PER-003` | Must Have | `SRC-MP`, `SRC-IMG-01` | CONFIRMED |
| `PR-013` | Financial Calendar & Day Timeline | Display monthly calendar grid with color-coded activity dots (Income/Expense/Transfer/Scheduled), daily totals, and chronological day timeline view. | `PER-001` | Must Have | `SRC-IMG-05`, `SRC-IMG-06` | CONFIRMED |
| `PR-014` | Visual Analytics, Reports & Insights | Provide Day/Week/Month/Year/Custom analytics, category donut charts, Income vs Expense bar charts, trend line charts, deterministic spending insights, and PDF/CSV/XLSX export. | `PER-001`, `PER-004` | Must Have | `SRC-IMG-10`, `SRC-IMG-14`, `SRC-IMG-18` | CONFIRMED |
| `PR-015` | Savings Goals Tracking | Allow users to define savings targets with target amounts, target dates, linked contributions, and completion progress. | `PER-004` | Should Have | `SRC-MP`, `SRC-IMG-01` | CONFIRMED |
| `PR-016` | Subscription Tracker | Provide dedicated tracking of recurring subscriptions, renewal dates, active/paused status, and monthly/annual subscription cost summaries. | `PER-001`, `PER-004` | Should Have | `SRC-MP`, `SRC-IMG-01` | CONFIRMED |
| `PR-017` | Net Worth Computation | Compute real-time Net Worth from Bank/Wallet assets + Lending receivables minus Credit Card outstandings + Borrowing liabilities. | `PER-004` | Should Have | `SRC-MP`, `SRC-IMG-01` | CONFIRMED |
| `PR-018` | Receipt & Document Management | Support attaching images/PDFs to transactions with app-private encrypted/verified storage, centralized gallery browsing, preview, and orphan cleanup. | `PER-001` | Should Have | `SRC-MP`, `SRC-IMG-04`, `SRC-RUV` | CONFIRMED |
| `PR-019` | Local Notifications & Reminders | Trigger local alerts for budget thresholds, scheduled bills, credit card due dates, debt due dates, and optional daily logging reminders. | `PER-001` | Should Have | `SRC-MP`, `SRC-IMG-12` | CONFIRMED (Package `OD-008`) |
| `PR-020` | Encrypted Backup & Atomic Restore | Provide password/recovery-key encrypted Google Drive `appDataFolder` and local file backups (optionally including attachments) with crash-safe atomic restore and backup history. | `PER-002` | Must Have | `SRC-IMG-16`, `SRC-RUV` | CONFIRMED |
| `PR-021` | Data Import & Export | Support filtered export to CSV/XLSX/PDF/JSON and guided CSV/XLSX/JSON import with column mapping, duplicate detection, and validation preview. | `PER-001`, `PER-004` | Should Have | `SRC-IMG-17` | CONFIRMED |
| `PR-022` | Defense-in-Depth Security & Privacy | Encrypt DB at rest via SQLCipher, protect access via 4–6 digit PIN + Biometrics, configurable auto-lock, hide balances, `FLAG_SECURE` app-switcher privacy, and security activity log. | `PER-002` | Must Have | `SRC-IMG-15`, `SRC-RUV` | CONFIRMED |
| `PR-023` | Theme & Regional Personalization | Support Light, Dark, and System themes, accent color selection, currency display, date/time format, number/decimal grouping, week start day, and default transaction view. | All | Should Have | `SRC-IMG-12`, `SRC-RUV` | CONFIRMED |
| `PR-024` | Advanced Multi-Facet Search | Enable fast keyword + multi-criteria filtering across descriptions, notes, amounts, accounts, categories, tags, dates, and scheduled inclusion. | `PER-001` | Should Have | `SRC-MP`, `SRC-IMG-08` | CONFIRMED |
| `PR-025` | Help, Diagnostics & About | Provide offline FAQ/accounting guide, app version/license info, privacy commitment, and recovery diagnostics screen. | All | Could Have | `SRC-MP`, `SRC-RUV` | CONFIRMED |
| `PR-026` | Multi-Currency Accounts & Reporting | Support account-specific and transaction-original currencies, preserve historical minor-unit amounts, and provide consolidated reporting in a user-selected reporting currency using explicit FX snapshots. Never sum different currencies without conversion. | All | Must Have | `SRC-B1`, `SRC-B3`, Owner Decision `OD-011` | OWNER APPROVED 2026-12-09 |

---

## 3. Release Strategy & Phasing Summary

- **Wave 1 (Core Ledger & Security Foundation):** Modules 01, 02, 03 (Expense/Income/Transfer + Split), 05 (Accounts & Cards), 07 (Categories), 08 (Tags), 12 (Core Settings), 15 (Security & SQLCipher).
- **Wave 2 (Planning, Calendar & Debts):** Modules 04 (Scheduled), 06 (Budgets), 09 (Debts & Contacts), 10 (Calendar), 13 (Local Notifications).
- **Wave 3 (Analytics, Wealth & Portability):** Modules 11 (Analysis & Reports), 14 (Backup/Restore + Import/Export), 16 (Savings Goals), 17 (Net Worth), 18 (Receipts), 19 (Subscriptions), 20 (Insights), 21 (Advanced Search).

See [FEATURE_PRIORITY.md](../05-feature-catalog/FEATURE_PRIORITY.md) for detailed prioritization and dependency ordering.


## 4. Approved V1 Scope Amendments

- **Platform:** Android-only v1; iOS deferred (OD-005).
- **Navigation:** Home / Transactions / Calendar / Analysis / More; Settings inside More (OD-002).
- **Brand:** Official Finzera pin-F logo and wordmark; violet/purple primary accent in both themes (OD-003, OD-004).
- **Local-first:** No Log Out or live Data Sync. Google Drive is used for backup/restore only (OD-010).
- **Currency:** Multi-currency is a v1 Must Have (PR-026). Original account and transaction currencies are preserved; consolidated totals use a selected reporting currency and explicit FX snapshots (OD-011, OD-016).
- **Home KPI:** Net Cash/Card Balance in reporting currency, with liquid and card-outstanding breakdown (OD-012).
