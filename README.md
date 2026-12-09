# Finzera — Personal Finance & Expense Management Application

> **Current Phase:** Step 01 — Architecture & Project Documentation (**No application implementation code has started yet.**)  
> **Target Branch:** `dev`  
> **Documentation Status:** Draft — Pending Owner Review & Sign-Off on Open Decisions  

---

## Overview

**Finzera** is a privacy-focused, local-first, offline-capable personal finance and expense management mobile application designed to run completely on-device without mandatory cloud accounts or proprietary servers.

### Project Objective
Deliver an exact, zero-drift personal ledger combining daily cashflow tracking, multi-account and credit card accounting, budgeting, debt/contact repayments, recurring schedules, visual analytics, and zero-knowledge encrypted backups.

### Main Capabilities (`21` Modules)
- **Core Ledger:** Expenses, Income, Inter-Account Transfers, Split Expenses, Partial Refunds, Tags, Receipt Attachments, Multi-Facet Search.
- **Accounts & Wealth:** Bank Accounts, Cash/Digital Wallets, Credit Cards (limits, statement/due dates, repayments), Opening Balances & Adjustments, Savings Goals, Net Worth.
- **Planning & Insights:** Overall & Category Budgets (with threshold alerts), Scheduled Transactions, Subscription Tracker, Monthly Calendar & Day Timeline, Financial Insights, PDF/CSV/XLSX Export & Import.
- **Security & Recovery:** SQLCipher database encryption, App Lock (PIN + Biometrics), `FLAG_SECURE` screen privacy, Hide Balances, and zero-knowledge AES-256-GCM backups to Google Drive `appDataFolder` or local storage.

---

## Technology & Foundation Status

- **Proposed Target Stack (Evaluated from Verified Reference Foundation `D:\learning\RUVILO`):**
  - **Verified in Reference Foundation (`RUVILO`):** Expo SDK `55.0.32`, React Native `0.83.10`, React `19.2.0`, TypeScript `~5.9.2` (`strict: true`), React Navigation `7.x`, Zustand `5.1.0`, Zod `4.6.7`, `expo-sqlite` `55.0.20` (SQLCipher), `react-native-quick-crypto`, `expo-secure-store`, `expo-local-authentication`, native Play Services Google Drive `drive.appdata` & `FLAG_SECURE` plugins, Jest `29.7.0`.
  - **Proposed / Pending Owner Decisions:** Android-first vs Android+iOS v1 (`OD-005`), Typed Repositories vs Drizzle ORM (`OD-006`), Controlled State vs React Hook Form (`OD-007`), `expo-notifications` integration (`OD-008`), SVG Charting & XLSX packages (`OD-014`).
- **Implementation Status:** **Not Started.** Repository currently contains brand assets (`application logo/`), UI/UX reference mockups (`reference image/`), license, and Step 01 documentation (`docs/`).

---

## Documentation Index

Start at the complete Step 01 documentation hub: **[docs/README.md](./docs/README.md)**

Key governance entry points:
- [Project Overview](./docs/00-project-overview/PROJECT_OVERVIEW.md)
- [Foundation Analysis (RUVILO)](./docs/04-technical-architecture/foundation-analysis.md)
- [Source Reconciliation Report](./docs/06-project-governance/SOURCE_RECONCILIATION_REPORT.md)
- [Open Decisions Register](./docs/06-project-governance/OPEN_DECISIONS.md)
- [Step 01 Exit Criteria & Step 02 Readiness](./docs/06-project-governance/STEP_01_EXIT_CRITERIA.md)
