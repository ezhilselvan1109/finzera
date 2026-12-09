# Project Overview — Finzera

> **Document ID:** `DOC-OVR-001`  
> **Status:** Draft (Step 01 Complete; Pending Owner Review)  
> **Last Updated:** 2026-12-09  

---

## 1. Executive Summary

**Finzera** is a privacy-focused, local-first, offline-capable **Personal Finance & Expense Management** mobile application built with **React Native (Expo)** and **TypeScript**. It empowers individuals to record, organize, analyze, and safeguard their entire personal financial life—spanning daily expenses, income, inter-account transfers, bank accounts, wallets, credit cards, budgets, scheduled bills, subscriptions, lending/borrowing with contacts, savings goals, financial calendars, net worth tracking, receipt attachments, and encrypted Google Drive / local backups—without requiring cloud accounts, mandatory servers, or internet connectivity.

Finzera builds directly on the proven technical engineering patterns verified in the owner's reference foundation ([foundation-analysis.md](../04-technical-architecture/foundation-analysis.md), `D:\learning\RUVILO`), adapting its SQLCipher-encrypted SQLite persistence, pure-domain layered architecture, minor-unit integer currency arithmetic (`MoneyPaise`), PIN/biometric security, and zero-knowledge chunked AES-256-GCM Google Drive backup pipeline from a multi-tenant small-business payroll/ledger app into a rich single-user personal finance platform.

---

## 2. Problem Statement

Individuals managing personal finances face four recurring failures in existing tools:

1. **Cloud & Privacy Exposure:** Most popular finance apps force mandatory cloud sign-up, store unencrypted transaction histories on third-party servers, or monetize user spending profiles.
2. **Offline Unreliability:** Apps tied to remote APIs fail or stall when recording quick cash/card expenses on the go without reliable connectivity.
3. **Accounting Inaccuracy in Consumer Apps:** Many consumer trackers misclassify transfers as double-counted income/expense, double-count credit card purchases and card bill repayments, treat personal lending as expenses, or suffer floating-point rounding drift.
4. **Fragmented Tooling:** Users juggle separate apps for daily expense logs, credit card dues, split bills/debts with friends, recurring subscription reminders, receipt photos, and net worth calculations.

Finzera solves all four problems in one unified, encrypted, on-device ledger with deterministic financial accounting rules and user-owned backups.

---

## 3. Product Objectives

| Objective ID | Objective | Measurable Success Signal | Status |
|---|---|---|---|
| `OBJ-001` | **100% Offline-First Core Experience** | All 21 product modules operate without internet; only optional Google Drive backup/restore requires connectivity. | CONFIRMED |
| `OBJ-002` | **Zero Financial Drift** | 100% of monetary quantities stored and computed in integer minor currency units (`INTEGER`); zero floating-point arithmetic in domain/DB. | CONFIRMED |
| `OBJ-003` | **Strict Accounting Integrity** | Transfers, credit card repayments, lending/borrowing, partial repayments, and edits/deletions adhere strictly to `BR-FIN-001..018`. | CONFIRMED |
| `OBJ-004` | **Defense-in-Depth On-Device Security** | SQLCipher AES-256 encrypted local database, SecureStore key custody, optional 4–6 digit App PIN + Biometric lock, `FLAG_SECURE` screen privacy, balance masking. | PROPOSED (from RUVILO) |
| `OBJ-005` | **User-Controlled Encrypted Backups** | Client-side AES-256-GCM encrypted backup archives stored in user's own Google Drive `appDataFolder` or local device storage, with crash-safe atomic restore. | CONFIRMED |
| `OBJ-006` | **Clean 5-Tab Information Architecture** | Primary navigation organized into `Home`, `Transactions`, `Calendar`, `Analysis`, and `More` (housing secondary modules & settings). | CONFIRMED |

---

## 4. Core Capabilities Summary

Finzera spans **21 functional modules** organized cleanly around its 5-tab navigation:

1. **App Foundation:** Onboarding, currency/locale setup, theme system (Light/Dark), error boundaries, database migrations.
2. **Home:** Greeting header, total balance card with privacy hide toggle, period summary (Income/Expense/Savings), quick actions, accounts strip, budget progress, recent transactions.
3. **Transactions:** Expense, Income, Transfer recording; split transactions; tags; contact linking; receipt attachments; edit/duplicate/delete; multi-criteria filtering; Day/Calendar/Custom views.
4. **Scheduled Transactions:** Recurring income/expense/transfers, custom intervals, reminder-only vs auto-post modes, pause/resume/skip.
5. **Accounts & Cards:** Bank accounts, cash/digital wallets, credit cards (statement/due dates, credit limit, outstanding balance), opening balance, balance adjustments, archiving.
6. **Budgets:** Overall and category-scoped budgets across weekly/monthly/yearly/custom periods, threshold alerts (50%/75%/90%/100%), rollover support (proposed).
7. **Categories:** Hierarchical income and expense categories + subcategories with custom icons/colors and safe archiving for historical integrity.
8. **Tags:** Cross-cutting multi-tag labeling across transactions and analytical filtering.
9. **Debts & Contacts:** Contact directory, money lent (receivables), money borrowed (liabilities), partial/full repayments linked to accounts.
10. **Calendar:** Monthly color-dot grid (Income/Expense/Transfer/Scheduled), daily summary cards, chronological day timeline.
11. **Analysis & Reports:** Income vs Expense bar/line charts, category donut breakdown, spending trend comparisons, PDF/CSV/XLSX report exports.
12. **Settings:** Theme, accent color, currency/number/date/time formatting, week start day, default transaction view, profile preferences.
13. **Notifications:** Local alerts for budget thresholds, scheduled bills, credit card due dates, debt due dates, and daily expense reminders.
14. **Backup, Restore, Import & Export:** Encrypted Google Drive & local backup/restore, automatic backup scheduling, CSV/XLSX/JSON transaction import with column mapping & duplicate detection, filtered export.
15. **Security & Privacy:** App Lock (PIN + Biometrics), auto-lock timeout, hide balances, app-switcher privacy (`FLAG_SECURE`), security activity log.
16. **Savings Goals:** Target amount, target date, goal contributions linked to accounts, progress tracking.
17. **Net Worth:** Assets (Bank + Wallets + Lending Receivables + Savings) minus Liabilities (Credit Card Outstanding + Borrowing Liabilities).
18. **Receipt Management:** Receipt/document gallery, attachment integrity verification, file preview, orphan cleanup.
19. **Subscription Tracker:** Recurring subscription catalog, monthly/annual cost normalization, renewal alerts.
20. **Financial Insights:** Deterministic rule-based spending comparisons, category spikes, savings rate insights.
21. **Advanced Search:** Full-text + multi-facet search across descriptions, notes, amounts, categories, tags, accounts, and contacts.

---

## 5. High-Level Architecture Snapshot

| Layer / Concern | Target Recommendation | Basis |
|---|---|---|
| Runtime & Language | React Native `0.83.x` + Expo SDK `55.x` + TypeScript (`strict: true`) | RUVILO Reference (`package.json`) |
| Navigation | `@react-navigation/native` + `@react-navigation/native-stack` + Custom 5-Tab Shell | RUVILO Reference + Finzera 5-Tab Spec |
| State Management | Zustand (ephemeral UI/session state) + Repository/Use-Case read models | RUVILO Reference (`SessionStore.ts`) |
| Local Persistence | `expo-sqlite` with SQLCipher (`useSQLCipher: true`), typed repositories, `TransactionManager` | RUVILO Reference (`ADR-003`, `ADR-004`) |
| Validation | Zod schemas + pure TypeScript domain policies | RUVILO Reference (`zod ^4.6.7`) |
| Monetary Precision | Branded integer minor units (`MoneyMinorUnits` / `BigInt` rounding) | Master Prompt + RUVILO `MoneyPaise.ts` |
| Cloud Backup | Optional Google Drive `appDataFolder` via AES-256-GCM chunked `.fzbak` stream | RUVILO Reference (`ADR-010`, `ADR-011`) |
| Backend Dependency | **None** — purely local-first; no Finzera backend server | Master Prompt + RUVILO Reference |

---

## 6. Document Cross-References

- Product Vision & Users: [PRODUCT_VISION.md](./PRODUCT_VISION.md)
- Boundaries & Exclusions: [PROJECT_SCOPE.md](./PROJECT_SCOPE.md)
- Governance & Open Items: [OPEN_DECISIONS.md](../06-project-governance/OPEN_DECISIONS.md)
- RUVILO Foundation Audit: [foundation-analysis.md](../04-technical-architecture/foundation-analysis.md)
