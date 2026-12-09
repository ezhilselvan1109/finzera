# Feature Priority & Implementation Roadmap — Finzera

> **Document ID:** `DOC-CAT-003`  
> **Status:** Draft (Step 01 — Planning Baseline; Implementation Begins Only After Step 03/04 Approval)  
> **Last Updated:** 2026-12-09  

---

## 1. MoSCoW Classification

- **P0 — Must Have (MVP Core):** Non-negotiable core offline ledger, accounts/cards, transfers, budgets, debts, calendar, core analysis, security, encrypted backup/restore.
- **P1 — Should Have (Complete Personal Finance Suite):** Split expenses, partial refunds, balance adjustments, tags, scheduled transactions, subscriptions, savings goals, net worth, receipts gallery, import/export, notifications, theme/regional settings, search.
- **P2 — Could Have (Polish & Intelligence):** Deterministic spending insights (`Module 20`), security activity log (`SCR-045`), offline Help & FAQ (`SCR-043`).

---

## 2. Phased Delivery Waves

| Wave | Scope & Modules Included | Exit Gate / Value Delivered |
|---|---|---|
| **Wave 1 — Core Foundation, Security & Ledger** | `M01` App Foundation (SQLCipher, Migrations, Onboarding), `M15` Security & Privacy (`P0` PIN/Biometrics/FLAG_SECURE/Hide), `M12` Core Settings (Theme & Currency), `M05` Accounts & Cards (`P0`, including multi-currency v1 `FEAT-05-05`), `M07` Categories (`P0`), `M08` Tags, `M03` Transactions (`Expense`, `Income`, `Transfer`, `Edit/Delete`), `M02` Home Dashboard, `M21` Basic Filters. | Users can safely open Finzera offline, create accounts/cards, record/edit/delete transactions with 100% accurate minor-unit accounting, and lock the app. |
| **Wave 2 — Planning, Calendar, Debts & Alerts** | `M03` Split Expenses & Partial Refunds, `M05` Balance Adjustments, `M06` Budgets & Thresholds, `M04` Scheduled Transactions & Auto-Post, `M09` Debts & Contacts (Lending/Borrowing/Partial Repayments), `M10` Calendar & Day View, `M19` Subscription Tracker, `M13` Local Notifications. | Full daily planning & debt lifecycle: recurring bills, budgets with alerts, friend loans/repayments, and temporal calendar timeline. |
| **Wave 3 — Analytics, Wealth, Vault & Portability** | `M11` Analysis Charts & PDF/XLSX/CSV Reports, `M20` Financial Insights, `M16` Savings Goals, `M17` Net Worth, `M18` Receipt Management Gallery, `M14` Encrypted Google Drive & Local Backup/Restore + CSV/XLSX/JSON Import/Export, `M21` Full Multi-Facet Search, `M01` Help & Security Activity Log. | Complete 21-module product parity with charts, exports, zero-knowledge cloud recovery, and spreadsheet migration. |

---

## 3. Priority Table Across All 21 Modules

| Module | P0 Features | P1 Features | P2 Features |
|---|---|---|---|
| 01 App Foundation | `FEAT-01-01`, `FEAT-01-02` | — | `FEAT-01-03` |
| 02 Home | `FEAT-02-01..04` | — | — |
| 03 Transactions | `FEAT-03-01..03`, `05`, `07` | `FEAT-03-04`, `FEAT-03-06` | — |
| 04 Scheduled Transactions | — | `FEAT-04-01`, `FEAT-04-02` | — |
| 05 Accounts & Cards | `FEAT-05-01`, `FEAT-05-02`, `FEAT-05-05` | `FEAT-05-03` | — |
| 06 Budgets | `FEAT-06-01`, `FEAT-06-02` | — | — |
| 07 Categories | `FEAT-07-01`, `FEAT-07-02` | — | — |
| 08 Tags | — | `FEAT-08-01` | — |
| 09 Debts & Contacts | `FEAT-09-01..03` | — | — |
| 10 Calendar | `FEAT-10-01`, `FEAT-10-02` | — | — |
| 11 Analysis & Reports | `FEAT-11-01`, `FEAT-11-02` | — | — |
| 12 Settings | — | `FEAT-12-01`, `FEAT-12-02` | — |
| 13 Notifications | — | `FEAT-13-01`, `FEAT-13-02` | — |
| 14 Backup, Restore, Import & Export | `FEAT-14-01`, `FEAT-14-02` | `FEAT-14-03`, `FEAT-14-04` | — |
| 15 Security & Privacy | `FEAT-15-01..03` | — | `FEAT-15-04` |
| 16 Savings Goals | — | `FEAT-16-01` | — |
| 17 Net Worth | — | `FEAT-17-01` | — |
| 18 Receipt Management | — | `FEAT-18-01` | — |
| 19 Subscription Tracker | — | `FEAT-19-01` | — |
| 20 Financial Insights | — | — | `FEAT-20-01` |
| 21 Advanced Search | `FEAT-21-02` | `FEAT-21-01` | — |
