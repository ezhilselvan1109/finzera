# Finzera — Personal Finance & Expense Management Application

> **Current Phase:** **Step 04 Execution — `PHASE-00` through `PHASE-08` `COMPLETED` (`51/51` Features · `67/67` Tasks)** · **`PHASE-09` Production Readiness & Security Audit Active**  
> **Target Branch:** `dev`  
> **V1 Platform:** Android-only  
> **Product Direction:** Local-first, offline-capable, multi-currency personal finance application

## Overview

Finzera is a privacy-focused personal finance and expense management application for recording income, expenses, transfers, accounts, credit cards, budgets, scheduled transactions, lending, borrowing, savings goals, receipts, reports, and encrypted backups.

Core financial data is stored locally in encrypted SQLCipher SQLite (`MIG-001`–`MIG-003`, schema `v3`). Google Drive (`https://www.googleapis.com/auth/drive.appdata`) is used exclusively for encrypted `.fzbak` backup and restore, not live cloud synchronization. A mandatory online account or backend is not part of v1.

## Main Capabilities

- Income, expense, transfer, split expenses, partial/full refunds, balance adjustments, global search, and multi-criteria filters.
- Bank accounts, wallets, credit cards, account-specific currencies, billing/due dates, and `Pay Now` repayments.
- Multi-level categories, tags, budgets with non-rollover threshold alerts, recurring schedules, subscriptions, lending/borrowing debts & contacts.
- Day timeline, monthly calendar, custom date range, interactive SVG charts (`Donut`, `Bar`, `Trend`), weekly/monthly/yearly/custom detailed reports, deterministic insights, and Net Worth balance sheet.
- Multi-currency engine (`0/2/3`-decimal ISO-4217 currencies, `BigInt` half-up FX rounding, immutable historical FX snapshots, separate current balance valuation, optional Frankfurter v2 + `@fawazahmed0/currency-api` refresh).
- Receipt & document vault (camera/gallery/PDF, SHA-256 verification, 15 MiB cap, orphan cleanup), Savings Goals, local `expo-notifications`, App Lock (4–6 digit PIN, 600k PBKDF2, Biometrics, `FLAG_SECURE`), comprehensive privacy masking (`Hide Balances`), and Security Activity Log (`500` events).
- Encrypted `.fzbak` (`FZBAK1` 600k PBKDF2 + AES-256-GCM DEK/KEK) backup & crash-safe atomic restore (`Local File` & `Google Drive AppData`), WorkManager `"Preferred Window (Best-Effort)"` scheduler, filtered export (`CSV`, `XLSX`, `JSON`, `PDF` + attachments `.zip`), guided spreadsheet import (`CSV`, `XLSX`, `JSON`), offline accounting guide, and Vault & Recovery Diagnostics.

## Approved Product & Technical Decisions

- Navigation: **Home | Transactions | Calendar | Analysis | More**; Settings is inside More (`OD-002`).
- Branding: official Finzera pin-F emblem and wordmark (`OD-004`), Violet/Purple Light & Dark themes (`OD-003`).
- V1 platform: Android-only (`OD-005`).
- Local-first: no Log Out or live Data Sync; Google Drive AppData connection is strictly for backup/restore (`OD-010`).
- Persistence & Forms: handwritten typed repositories + serialized `TransactionManager` (`OD-006`); controlled React state + Zod 4 (`OD-007`).
- Currency & Home balance: multi-currency in v1 (`OD-011`, `OD-016` Opt B); Net Cash/Card Balance = converted Bank + Wallet − converted Credit Card outstanding (`OD-012`).

All `16` core product/technical decisions (`OD-001`–`OD-016`), plus phase decisions (`OD-P5-01..04`, `OD-P6-01..05`, `OD-P7-01..04` + `Rule 15`), are owner-approved (see [Open Decisions](./docs/06-project-governance/OPEN_DECISIONS.md)).

## Technology & Architecture

- **Stack:** Expo SDK `55` · React Native `0.83.10` · TypeScript `5.9` · SQLCipher (`expo-sqlite`) · `react-native-quick-crypto` · `expo-secure-store` · `expo-local-authentication` · `expo-notifications` · `expo-background-task` · `fflate` · `zustand` `5` · `zod` `4`.
- **Reference Foundation:** `D:\learning\RUVILO` (strictly read-only; documented in [foundation-analysis.md](./docs/04-technical-architecture/foundation-analysis.md)).
- **Environment Setup:** Copy `.env.example` to `.env` and set `EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` (public Android OAuth 2.0 Client ID only; never add a Client Secret).

## Documentation

Start at [docs/README.md](./docs/README.md). Key documents:

- [UI/UX Master Specification](./docs/02-product-design/UI_UX_MASTER_SPECIFICATION.md)
- [Screen Specifications (`SCR-001..045`)](./docs/02-product-design/SCREEN_SPECIFICATIONS.md)
- [Implementation Phases (`PHASE-00`–`PHASE-08` `COMPLETED`)](./docs/03-implementation-planning/IMPLEMENTATION_PHASES.md)
- [Implementation Task Breakdown (`67/67` Tasks)](./docs/03-implementation-planning/IMPLEMENTATION_TASK_BREAKDOWN.md)
- [Feature Traceability Matrix (`51/51` Features)](./docs/06-project-governance/FEATURE_TRACEABILITY_MATRIX.md)
- [`PHASE-08` Execution & Release Report](./docs/08-execution-reports/PHASE_08_EXECUTION_REPORT.md)
- [`PHASE-09` Production Readiness Report](./docs/09-production-readiness/PHASE_09_PRODUCTION_READINESS_REPORT.md)

**Current status:** Step 01, Step 02, Step 03, and Step 04 **`PHASE-00` through `PHASE-08` (`51/51` features, `67/67` tasks, `MIG-001`–`MIG-003`) are `COMPLETED`**. `PHASE-09` production hardening, security & privacy audit, CI/CD, Android release `.aab` prep, and Play readiness verification are underway.
