# Finzera — Personal Finance & Expense Management Application

> **Current Phase:** Step 01 & Step 02 complete; **Step 03 implementation planning awaits owner sign-off on Step 03 decisions (`OD-006..009`, `OD-014`, `OD-016`)**.  
> **Target Branch:** `dev`  
> **V1 Platform:** Android-only  
> **Product Direction:** Local-first, offline-capable, multi-currency personal finance application

## Overview

Finzera is a privacy-focused personal finance and expense management application for recording income, expenses, transfers, accounts, credit cards, budgets, scheduled transactions, lending, borrowing, reports, and encrypted backups.

Core financial data is stored locally. Google Drive is used for backup and restore, not live cloud synchronization. A mandatory online account or backend is not part of v1.

## Main Capabilities

- Income, expense, transfer, split transactions, refunds, search and filters.
- Bank accounts, wallets, credit cards, account-specific currencies and outstanding balances.
- Budgets, categories, tags and scheduled transactions.
- Lending, borrowing, contacts and partial repayments.
- Day, calendar and custom date views.
- Weekly, monthly, yearly and custom analysis, reports and net worth.
- Multi-currency accounts and transactions with a user-selected reporting currency.
- Local notifications, security controls, encrypted local storage, backup and restore.
- Savings goals, subscriptions, receipts and financial insights.

## Approved Product Decisions

- Navigation: **Home | Transactions | Calendar | Analysis | More**; Settings is inside More.
- Branding: official Finzera pin-F emblem and wordmark.
- Primary accent: violet/purple in Light and Dark themes.
- V1 platform: Android-only; iOS is deferred.
- Local-first: no Log Out or live Data Sync; Google Drive connection is for backup/restore.
- Currency: multi-currency included in v1.
- Home balance card: Net Cash/Card Balance = converted Bank + Wallet balances − converted Credit Card outstanding, displayed in reporting currency.

FX rate source, rate timestamps, cross-currency transfer rules, fees and rounding are tracked as OD-016 for Step 03.

## Technology & Foundation

The RUVILO project at `D:\learning\RUVILO` is a read-only reference foundation. Its verified Expo/React Native stack is documented in [foundation-analysis.md](./docs/04-technical-architecture/foundation-analysis.md). Reuse choices remain subject to the decisions register; no application implementation code has started.

## Documentation

Start at [docs/README.md](./docs/README.md). Key design & governance documents:

- [UI/UX Master Specification](./docs/02-product-design/UI_UX_MASTER_SPECIFICATION.md)
- [Screen Specifications (`SCR-001..045`)](./docs/02-product-design/SCREEN_SPECIFICATIONS.md)
- [Source UI Crosswalk (`123/123`)](./docs/02-product-design/SOURCE_UI_CROSSWALK.md)
- [Source Reconciliation Report](./docs/06-project-governance/SOURCE_RECONCILIATION_REPORT.md)
- [Open Decisions](./docs/06-project-governance/OPEN_DECISIONS.md)
- [Step 02 Exit Criteria & Quality Gates](./docs/06-project-governance/STEP_02_EXIT_CRITERIA.md)

**Current status:** Step 01 and Step 02 (UI/UX Design & Design System) are **COMPLETE** (`51` Markdown docs + `4` visual plates under `docs/`). No React Native application code has been created; waiting for owner approval before Step 03.
