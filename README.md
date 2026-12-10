# Finzera — Personal Finance & Expense Management Application

> **Current Phase:** **Step 04 Execution — `PHASE-00`, `PHASE-01`, `PHASE-02`, `PHASE-03`, and `PHASE-04` COMPLETE**; awaiting explicit owner authorization for **`PHASE-05`**.  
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

All `16` product and technical decisions (`OD-001`–`OD-016`) are owner-approved (see [Open Decisions](./docs/06-project-governance/OPEN_DECISIONS.md)).

## Technology & Foundation

The RUVILO project at `D:\learning\RUVILO` is a strictly read-only reference foundation. Its verified Expo SDK `55` / React Native `0.83.10` / TypeScript `5.9` stack is documented in [foundation-analysis.md](./docs/04-technical-architecture/foundation-analysis.md). `PHASE-00` (Android scaffold, CNG plugins, pure domain primitives), `PHASE-01` (SQLCipher encrypted local DB `MIG-001`, modular DI containers & `useSessionStore`, 5-tab `WorkspaceShell`, Light/Dark Violet themes, PIN/PBKDF2 App Lock, Biometrics, `FLAG_SECURE`), `PHASE-02` (Categories & Subcategories with default seeding & `BR-FIN-010` archiving, Bank/Wallet Accounts & Credit Cards with `Pay Now` prefill, Custom Tags, and Offline Onboarding `SCR-002..005`), `PHASE-03` (Core Ledger Expense/Income/Transfer/Card Settlement CRUD with atomic balance reversal & debt protection, Ledger & Custom Date Views, Global Keyword Search, Multi-Criteria Filter Sheet, and Home Dashboard), and `PHASE-04` (Multi-Currency Engine `FEAT-05-05` with `MIG-002` v2 `fx_rates`/`fx_rate_history`, `0/2/3`-decimal `BigInt` FX engine `FxConversionPolicy`, immutable tx-date snapshots vs current valuation, Frankfurter v2 primary + `@fawazahmed0/currency-api` fallback, manual rate overrides, cross-currency transfers with source fees, and `Unavailable` fallback UX) are implemented and verified across Jest (`23/23` suites, `81/81` tests) and physical Android 12 hardware (`OPPO CPH2269`). Splits/refunds (`PHASE-05`), budgets/scheduled/debts/calendar (`PHASE-06`), analytics (`PHASE-07`), and backup/restore (`PHASE-08`) have not started.

## Documentation

Start at [docs/README.md](./docs/README.md). Key design & governance documents:

- [UI/UX Master Specification](./docs/02-product-design/UI_UX_MASTER_SPECIFICATION.md)
- [Screen Specifications (`SCR-001..045`)](./docs/02-product-design/SCREEN_SPECIFICATIONS.md)
- [Source UI Crosswalk (`123/123`)](./docs/02-product-design/SOURCE_UI_CROSSWALK.md)
- [Source Reconciliation Report](./docs/06-project-governance/SOURCE_RECONCILIATION_REPORT.md)
- [Open Decisions](./docs/06-project-governance/OPEN_DECISIONS.md)
- [Step 03 Implementation Master Plan](./docs/03-implementation-planning/STEP_03_IMPLEMENTATION_MASTER_PLAN.md)
- [Implementation Phases](./docs/03-implementation-planning/IMPLEMENTATION_PHASES.md)
- [Implementation Task Breakdown](./docs/03-implementation-planning/IMPLEMENTATION_TASK_BREAKDOWN.md)

**Current status:** Step 01, Step 02, and Step 03 (`61` Markdown planning/design docs + `4` visual plates under `docs/`) are **COMPLETE**, and Step 04 **`PHASE-00` (`TSK-0000-01`–`TSK-0000-03`), `PHASE-01` (`TSK-0101-01`–`TSK-1503-01`), `PHASE-02` (`TSK-0701-01`–`TSK-0102-01`), `PHASE-03` (`TSK-0301-01`–`TSK-0204-01`), and `PHASE-04` (`TSK-0505-01`–`TSK-0505-03`) are COMPLETE**. **`PHASE-05`+ implementation awaits explicit owner authorization.**
