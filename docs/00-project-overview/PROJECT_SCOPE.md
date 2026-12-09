# Project Scope — Finzera

> **Document ID:** `DOC-OVR-003`  
> **Status:** Draft (Step 01)  
> **Last Updated:** 2026-12-09  

---

## 1. Scope Governance Principles

Every capability is classified into one of five governance states:
- **CONFIRMED**: Mandated by the Master Prompt and/or verified UI reference mockups.
- **PROPOSED**: Recommended architectural or operational capability aligned with RUVILO foundation.
- **ASSUMED**: Baseline operational expectation explicitly stated for completeness.
- **PENDING APPROVAL**: Requires owner sign-off due to conflict or scope choice (`OPEN_DECISIONS.md`).
- **OUT OF SCOPE**: Explicitly excluded from Finzera v1.

---

## 2. In-Scope Capabilities (By Module)

| Module # | Module Name | Core In-Scope Features | Governance Status |
|---|---|---|---|
| 01 | **App Foundation** | Splash/init, Onboarding (welcome, currency, PIN/biometric opt-in, restore entry), Light/Dark/System themes, SQLCipher DB migrations, ErrorBoundary. | CONFIRMED (Onboarding restore/SQLCipher PROPOSED from RUVILO) |
| 02 | **Home** | Greeting & date header, Notification bell, Total Balance card + Hide toggle, Period selector (`Today`/`Week`/`Month`/`Year`), Income/Expense/Savings cards, Quick Actions, Accounts strip, Budgets preview, Recent Transactions, FAB. | CONFIRMED |
| 03 | **Transactions** | Add/Edit/Duplicate/Delete Expense, Income, Transfer; Split Expense; Category & Subcategory selection; Account linking; Tags; Contact linking; Receipt attachments; Notes; Type tabs (`All`/`Expense`/`Income`/`Transfer`); View modes (`Day`/`Calendar`/`Custom`); Multi-criteria Filter bottom sheet. | CONFIRMED (Split Expense CONFIRMED by Master Prompt) |
| 04 | **Scheduled Transactions** | Create/Edit/Delete recurring rules (Daily/Weekly/Monthly/Yearly/Custom), Start & End dates, Auto-post vs Reminder-only mode, Pause/Resume/Skip occurrence, Due alerts, Scheduled summary strip. | CONFIRMED |
| 05 | **Accounts & Cards** | Bank Accounts, Cash/Digital Wallets, Credit Cards (limit, statement day, due day, outstanding tracking), Opening Balance, Balance Adjustments, Archive/Unarchive, Pay Credit Card flow. | CONFIRMED |
| 06 | **Budgets** | Overall & Category budgets, Weekly/Monthly/Yearly/Custom periods, Progress bars & % alerts (50%/75%/90%/100%), Over-budget warnings, Edit/Delete budget. | CONFIRMED (Rollover PROPOSED `OD-013`) |
| 07 | **Categories** | Default seeded Expense & Income categories, Custom Category & Subcategory CRUD, Icon & color picker, Archive category (preserving historical transactions). | CONFIRMED |
| 08 | **Tags** | Tag CRUD, multi-tag assignment on transactions, tag-based filtering & analytics. | CONFIRMED |
| 09 | **Debts & Contacts** | Contacts CRUD, Money Lent (Receivables), Money Borrowed (Liabilities), Partial & Full Repayments linked to payment accounts, Due dates, Settled/Open status. | CONFIRMED |
| 10 | **Calendar** | Monthly grid with color dots (Income green, Expense red, Transfer blue, Scheduled indicator), Selected-day summary cards, Chronological day timeline, Month navigation, Today shortcut, Filter integration. | CONFIRMED |
| 11 | **Analysis & Reports** | Period selector (`Day`/`Week`/`Month`/`Year`/`Custom`), Overview/Income/Expense/Category tabs, Spending by Category donut chart, Income vs Expense bar chart, Monthly Trend line chart, Financial Summary (Net Savings, CC Due, Lent, Borrowed), Export PDF/XLSX/CSV. | CONFIRMED |
| 12 | **Settings** | Appearance (Theme Light/Dark/System, Accent color), Regional Preferences (Currency, Date format, Time format, Decimal/Number format, Week start day), General Preferences (Default Transaction View), Local Profile Display Name, Help & About. | CONFIRMED |
| 13 | **Notifications** | Local notification center & device reminders: Budget threshold alerts, Scheduled transaction due reminders, Credit card due reminders, Debt due reminders, Daily expense logging reminder. | CONFIRMED (Device scheduling package PENDING `OD-008`) |
| 14 | **Backup, Restore, Import & Export** | Encrypted Google Drive `appDataFolder` backup & restore, Local device encrypted backup file export/restore, Automatic scheduled backup toggle & frequency, Include Attachments toggle, Backup History, Import CSV/XLSX/JSON with Column Mapping & Duplicate Detection, Filtered Export CSV/XLSX/PDF/JSON. | CONFIRMED (Zero-knowledge `.fzbak` pipeline PROPOSED from RUVILO) |
| 15 | **Security & Privacy** | App Lock (4–6 digit PIN), Biometric unlock (Fingerprint/Face ID), Auto-lock timer, Hide Balances toggle, App Switcher Privacy (`FLAG_SECURE`), Security Activity audit log. | CONFIRMED |
| 16 | **Savings Goals** | Create/Edit/Archive goals, Target amount & deadline, Link contributions/withdrawals to accounts, Progress bar & % completion. | CONFIRMED |
| 17 | **Net Worth** | Computed Net Worth summary & breakdown (Assets: Bank + Wallets + Lending Receivables + Goal Reserves vs Liabilities: Credit Card Outstanding + Borrowing Liabilities). | CONFIRMED |
| 18 | **Receipt Management** | Centralized Receipts & Documents gallery, attach photos/PDFs to transactions, integrity verification (SHA-256), preview & delete/unlink. | CONFIRMED |
| 19 | **Subscription Tracker** | Track recurring subscriptions (e.g., Netflix, Spotify), billing cycle, next renewal date, monthly annualized equivalent, active/paused toggle, renewal reminders. | CONFIRMED |
| 20 | **Financial Insights** | Automated deterministic comparisons (e.g., "+22% on Shopping vs last month", "+12% income growth", top spending category, savings rate). | CONFIRMED |
| 21 | **Advanced Search** | Global/ledger keyword search + compound filter sheet (Type, Date range, Account(s), Category(ies), Tag(s), Amount min/max, Include scheduled). | CONFIRMED |

---

## 3. Out-of-Scope Items (Finzera v1)

| Out-of-Scope ID | Excluded Item | Rationale | Source / Governance |
|---|---|---|---|
| `OOS-001` | Mandatory Cloud User Account / Email-Password Login / Remote Backend Sync | Finzera is strictly local-first and offline-first; Screen 19's `Log Out` & `Data Sync` mockup elements conflict with privacy-first local architecture (`OD-010`). | Master Prompt + Security Mockup (`OUT OF SCOPE`) |
| `OOS-002` | Open Banking / Direct Live Bank API Integration (Plaid / Account Aggregator) | Requires remote servers, third-party aggregator contracts, and regulatory compliance outside local-first v1. | Master Prompt (`OUT OF SCOPE`) |
| `OOS-003` | Multi-User / Team / Payroll / Employee Attendance Management | Business/payroll capabilities from RUVILO (`employees`, `attendance`, `payroll`, `salary_templates`, `owners`) are explicitly excluded. | Master Prompt (`OUT OF SCOPE`) |
| `OOS-004` | Stock / Crypto / Mutual Fund Live Market Portfolio Tracking | Investment brokerage live tickers are outside personal expense/cashflow v1 scope. | ASSUMED (`OUT OF SCOPE`) |
| `OOS-005` | Automated SMS / Email Notification Scraping | Android `READ_SMS` permissions introduce Play Store policy risk and false positives; deferred post-v1. | PROPOSED (`OUT OF SCOPE`) |
| `OOS-006` | Peer-to-Peer Real-Time Cloud Splitwise Sync | Debt & split tracking is single-user local ledger only (no remote invite/sync with other users). | ASSUMED (`OUT OF SCOPE`) |
| `OOS-007` | Automated Tax Filing / GST / Income Tax Computation | Tax compliance engines are outside personal expense management. | ASSUMED (`OUT OF SCOPE`) |
| `OOS-008` | Web App / Desktop Electron Client | Mobile-first React Native application; Android-only v1 is owner-approved and iOS is deferred. | Master Prompt + owner decision `OD-005` (`OUT OF SCOPE`) |

---

## 4. Product Boundaries

- **Single-User Local Ledger:** All data belongs to the local device user profile (`app_settings` + local SQLite/SQLCipher database). Multi-owner / multi-business workspace switching from RUVILO is **not** part of Finzera's product domain.
- **No Remote Server:** Finzera never transmits telemetry, analytics, crash logs, or financial rows to any Finzera-owned server.
- **User-Initiated Cloud Storage Only:** The sole network integration is optional Google Drive `appDataFolder` backup/restore authenticated directly from the user's device to Google's API using their own Google account.


## 5. Owner-Approved V1 Scope Decisions (2026-12-09)

- **Platform:** Android-only v1; iOS is deferred. All v1 acceptance criteria and test gates are Android-specific (OD-005).
- **Navigation:** Home / Transactions / Calendar / Analysis / More; Settings inside More (OD-002).
- **Brand:** Official Finzera pin-F logo/wordmark and violet/purple primary accent in both themes (OD-003, OD-004).
- **Local-first:** No mandatory sign-in, Log Out, or live Data Sync. Google Drive is optional backup/restore only (OD-010).
- **Currency:** Multi-currency is in v1. Accounts preserve their currencies, transactions preserve original currencies and minor-unit amounts, and consolidated totals use the selected reporting currency with explicit FX snapshots (PR-026 / OD-011 / BR-FIN-019).
- **Home balance:** Net Cash/Card Balance = converted Bank + Wallet − converted Credit Card Outstanding, in reporting currency (OD-012).
- **FX policy:** Rate provider, timestamp/effective-date rules, cross-currency transfer, fee, refund, and rounding details remain OD-016 for Step 03; this does not block Step 02 UI/UX specifications.
