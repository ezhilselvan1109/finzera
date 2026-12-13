# Implementation Phases & Execution Sequence — Finzera

> **Document ID:** `DOC-IMP-002`  
> **Step:** Step 03 — Dependency-Aware Implementation Sequencing  
> **Coverage:** `PHASE-00` through `PHASE-08` covering all `51` features (`FEAT-01-01`–`FEAT-21-02`)  
> **Governance Rule:** All `OD-006`–`OD-009`, `OD-013`–`OD-016`, `PHASE-04` FX contracts (`1A+1B`, `2A`, `3A + Rule 3H-ExactDate`, `4A`), `PHASE-05` (`OD-P5-01`–`04` Option A), `PHASE-06` (`OD-P6-01`–`05`), and `PHASE-07` (`OD-P7-01`–`OD-P7-04` + `Rule 15`) owner decisions are **CLOSED — OWNER APPROVED**. `PHASE-00` through `PHASE-07` are **`COMPLETED`**; `PHASE-08` remains **`BLOCKED`** pending explicit owner `PHASE-08` authorization. No downstream feature is marked `READY` prematurely.  
> **Last Updated:** 2026-12-11  

---

## 1. End-to-End Phase Dependency Graph (Mermaid)

```mermaid
flowchart TD
    P0["PHASE-00: Expo SDK 55 Bootstrap, Plugins, Money/Date Primitives & ESLint"] --> P1["PHASE-01: SQLCipher DB, MIG-001, Theme/Prefs, Nav Shell & App Lock (FEAT-01-01, 12-01..02, 15-01..03)"]
    P1 --> P2["PHASE-02: Categories, Tags, Accounts/Cards & Onboarding (FEAT-07-01..02, 05-01..02, 08-01, 01-02)"]
    P2 --> P3["PHASE-03: Core Transactions, Search/Filters & Home Dashboard (FEAT-03-01..03, 03-05, 03-07, 21-01..02, 02-01..04)"]
    P3 --> P4["PHASE-04: Multi-Currency Engine & MIG-002 (OD-016 Option B Approved)"]
    P3 --> P5["PHASE-05: Split Expenses, Partial Refunds & Adjustments (FEAT-03-04, 03-06, 05-03)"]
    P4 --> P5
    P5 --> P6["PHASE-06: Budgets, Scheduled, Debts, Calendar, Subscriptions & Notifications (FEAT-06, 04, 09, 10, 19, 13)"]
    P4 --> P7["PHASE-07: Receipts, Savings Goals, Net Worth, Analytics & Insights (FEAT-18, 16, 17, 11, 20)"]
    P6 --> P7
    P7 --> P8["PHASE-08: Encrypted Drive Backup/Restore, Import/Export & Security Log/Help (FEAT-14, 15-04, 01-03)"]
```

---

## 2. Phase Specifications (`PHASE-00` – `PHASE-08`)

### `PHASE-00` — Project Bootstrap, Build Tooling & Pure Domain Primitives *(Pre-Feature Foundation)*
- **Status:** **`COMPLETED`** *(Verified: `npm run typecheck`, `npm run lint`, `5` Jest suites / `23` tests pass, and `npx expo prebuild --platform android --clean` succeeds; zero `PHASE-01+` code started)*
- **Entry Criteria:** `OD-006` (`CLOSED — OWNER APPROVED`), `OD-005` (`Android-only v1`), and explicit product-owner authorization to begin Step 04.
- **Scope Included:**
  - Expo SDK `55` + RN `0.83` + TS `~5.9.2` (`strict: true`, path aliases) scaffold (`app.json`, `tsconfig.json`, `eslint.config.mjs` pure-domain & screen-isolation gates, `jest.config.js` + Node SQLite harness).
  - Android-only CNG config plugins (`withSqlCipherOpenSsl.js`, `withFlagSecure.js`, `withGoogleDriveAuth.js`, `allowBackup: false`).
  - Core framework-free domain primitives: `MoneyMinorUnits.ts` (`roundHalfUpBigInt`, multi-currency decimal formatter), `LocalDate.ts`, `AppError.ts`, `Logger.ts` (secret/PRAGMA redaction).
- **Dependencies:** None (root foundation).
- **Tasks Summary:** Scaffold configs, configure ESLint layer barriers, port & adapt RUVILO core domain primitives, configure Android branding icon/splash (`OD-004`).
- **Testing Requirements:** `npx tsc --noEmit`, `npm run lint`, pure unit tests for `MoneyMinorUnits`, `LocalDate`, `Logger` redaction (`TC-FIN-001`, `TC-MNT-001`).
- **Exit Criteria:** Typecheck, lint, and unit primitives pass 100%; Android prebuild generates cleanly (`--platform android`).

---

### `PHASE-01` — Encrypted Persistence (`MIG-001`), Theme, Navigation Shell & App Lock (`6` Features)
- **Status:** **`COMPLETED`** *(2026-12-09 — All `12` tasks `TSK-0101-01`–`TSK-1503-01` verified via TypeScript, ESLint, `10/10` Jest suites [`42/42` tests], and physical Android 12 device verification on `OPPO CPH2269`; see [PHASE_01_EXECUTION_REPORT.md](../08-execution-reports/PHASE_01_EXECUTION_REPORT.md))*
- **Entry Criteria:** `PHASE-00` `COMPLETED` (`OD-006` Option A & `OD-009` Option A ratified).
- **Features Included:** `FEAT-01-01`, `FEAT-12-01`, `FEAT-12-02`, `FEAT-15-01`, `FEAT-15-02`, `FEAT-15-03`.
- **Dependencies:** `PHASE-00`; `OD-006` (repository layer), `OD-009` (Forgot-PIN recovery/reset), `OD-002` (5-tab `WorkspaceShell`), `OD-003` (Violet light/dark tokens), `OD-004` (Finzera splash/emblem).
- **Tasks Summary:**
  - Implement `KeyManager`, `ExpoSQLiteClient` (SQLCipher fail-closed), `TransactionManager`, `MigrationRunner` (`MIG-001` all 21 tables).
  - Implement `ApplicationSettingsRepository` (with `FORBIDDEN_SECRET_PATTERNS`), `ThemeProvider` (`Light`/`Dark`/`System`), locale formatters, `useSessionStore` (Zustand).
  - Implement 5-tab `WorkspaceShell` + `RootNavigator` + `BottomSheetPortalProvider` + Local-First feedback primitives (`StateBanner`, `ConfirmationModal`, `UndoSnackbar`, `ProgressBar`).
  - Implement `QuickCryptoProvider` (`600,000` iter PBKDF2), `AppPinPolicy` lockout (`30s..300s`), `BiometricAuthService`, `FlagSecureService`, `SCR-001`, `SCR-006`, `SCR-033`, `SCR-041`, `SCR-042`.
- **Testing Requirements:** `TC-FND-001..003`, `TC-SEC-001..005`, `TC-SET-001..002`, `TC-NAV-001`.
- **Exit Criteria:** Encrypted DB opens & migrates; App Lock gates routes & sheets; `FLAG_SECURE` toggles cleanly; Light/Dark themes and Android Back rules pass tests.

---

### `PHASE-02` — Classification Taxonomy, Liquidity Containers & Onboarding (`6` Features)
- **Status:** **`COMPLETED`** *(2026-12-09 — All `8` tasks `TSK-0701-01`–`TSK-0102-01` across all `6` features verified via TypeScript, ESLint, `15/15` Jest suites [`55/55` tests], and physical Android 12 device verification on `OPPO CPH2269`; see [PHASE_02_EXECUTION_REPORT.md](../08-execution-reports/PHASE_02_EXECUTION_REPORT.md))*
- **Entry Criteria:** `PHASE-01` `COMPLETED` (`OD-007` Option A Controlled State + Zod 4 ratified).
- **Features Included:** `FEAT-07-01`, `FEAT-07-02`, `FEAT-05-01`, `FEAT-05-02`, `FEAT-08-01`, `FEAT-01-02`.
- **Dependencies:** `PHASE-01`; `OD-007` (forms for Add/Edit Account, Category, Tag, Onboarding).
- **Tasks Summary:**
  - Implement Categories (`SCR-021`, `SCR-022`), default seeded Expense/Income tree, 2-level hierarchy checks, safe archiving (`BR-FIN-010`).
  - Implement Accounts & Credit Cards (`SCR-015`, `SCR-016`, `SCR-017`), unique active names, credit limit/statement/due days, available credit formula (`BR-FIN-002/003`).
  - Implement Tags CRUD (`SCR-023`) and multi-step Onboarding (`SCR-002`–`SCR-005`) atomic completion + category seeding.
- **Testing Requirements:** `TC-CAT-001..002`, `TC-ACC-001..002`, `TC-TAG-001`, `TC-FND-004`, `TC-FIN-010`.
- **Exit Criteria:** Onboarding creates local profile, seeds categories, optionally sets PIN/biometrics, and user can create/archive Bank, Wallet, Credit Card, Categories, and Tags offline.

---

### `PHASE-03` — Core Ledger Operations, Search/Filters & Home Dashboard (`11` Features)
- **Status:** **`COMPLETED`** *(Verified across unit, integration, `TC-PERF-001` 10k-row benchmark, and physical Android 12 hardware on `OPPO CPH2269`; see [PHASE_03_EXECUTION_REPORT.md](../08-execution-reports/PHASE_03_EXECUTION_REPORT.md))*
- **Entry Criteria:** `PHASE-02` `COMPLETED`; Home/Ledger multi-currency display consumes `OD-016` Option B boundaries implemented in `PHASE-04`.
- **Features Included:** `FEAT-03-01`, `FEAT-03-02`, `FEAT-03-03`, `FEAT-03-05`, `FEAT-03-07`, `FEAT-21-01`, `FEAT-21-02`, `FEAT-02-01`, `FEAT-02-02`, `FEAT-02-03`, `FEAT-02-04`.
- **Dependencies:** `PHASE-02` (Accounts, Categories, Tags).
- **Tasks Summary:**
  - Implement core Transaction Use Cases (`EXPENSE`, `INCOME`, `TRANSFER`, `Pay Now` card bill settlement, Edit reversal, Soft-Delete reversal, Duplicate) inside serialized `TransactionManager` (`BR-FIN-001`, `002`, `003`, `009`, `016`).
  - Build `SCR-008`, `SCR-010`, `SCR-011`, `SCR-012` (Filter Sheet), `SCR-014` (Custom Date View), and Home Dashboard `SCR-007` (`OD-012`, Hide Balances eye toggle, Quick Actions, Recent 5).
  - Enforce local-first feedback: instant SQLite list/card rendering without skeletons, inline `StateBanner`, `ConfirmationModal` on delete, optional `UndoSnackbar` on ledger list.
- **Testing Requirements:** `TC-TRN-001..003`, `TC-TRN-005`, `TC-TRN-007`, `TC-SRC-001..002`, `TC-HOM-001..004`, `TC-FIN-001..003`, `TC-FIN-005`, `TC-FIN-011..013`.
- **Exit Criteria:** Zero-drift Expense/Income/Transfer accounting passes all reversal & rollback vectors; Home KPIs reflect exact SQLite state offline.

---

### `PHASE-04` — Multi-Currency Engine & FX Settlement (`1` Primary Feature + Cross-Cutting Conversion)
- **Status:** **`COMPLETED`** *(2026-12-10 — All `3` tasks `TSK-0505-01`–`TSK-0505-03`, `MIG-002` v2 upgrade, and all four ratified FX contracts [`1A+1B`, `2A`, `3A + Rule 3H-ExactDate`, `4A`] verified via TypeScript, ESLint, `23/23` Jest suites [`81/81` tests], and physical Android 12 device verification on `OPPO CPH2269`; see [PHASE_04_EXECUTION_REPORT.md](../08-execution-reports/PHASE_04_EXECUTION_REPORT.md))*
- **Entry Criteria:** `PHASE-03` `COMPLETED` AND pre-coding FX contracts ratified (`PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md`).
- **Features Included:** `FEAT-05-05` (+ `MIG-002`, dual-valuation FX conversion integration into Home `OD-012`, Transactions, Transfers, Analysis).
- **Dependencies:** `PHASE-03`, `DATABASE_MIGRATION_PLAN.md` (`MIG-002`), `OD-016` (Approved Option B).
- **Tasks Summary:**
  - Execute `MIG-002` adding local `fx_rates` store, immutable tx-date FX snapshot columns, and dual-amount cross-currency transfer columns.
  - Implement pure-domain `FxConversionPolicy.ts` (`BigInt` fixed-point half-up rounding, separate transaction-date snapshot vs current account-balance valuation, manual override, optional user-triggered refresh cache, original-snapshot refund locking, missing-rate fallback).
  - Integrate `FxConversionBanner`, `CurrencyPickerSheet`, `FxRateDetailSheet`, per-currency subtotals + `OD-012` reporting total across `SCR-007`, `SCR-008`, `SCR-010`, `SCR-011`, `SCR-015`–`017`.
- **Testing Requirements:** `TC-CUR-001`, `TC-CUR-002`, `TC-FIN-013`, `TC-FIN-014`, `MIG-002` upgrade verification (covering historical vs current valuation, manual override, missing historical/current rates, `0/2/3`-decimal rounding, transfers & fees).
- **Exit Criteria:** Multi-currency accounts/transactions/cross-currency transfers never mix currencies raw; unavailable FX rate cleanly shows per-currency breakdown + unavailable indicator; historical tx snapshots never rewrite when current rates change.

---

### `PHASE-05` — Extended Ledger Integrity (`3` Features)
- **Status:** **`COMPLETED`** *(2026-12-10 — All `3` tasks `TSK-0304-01`, `TSK-0306-01`, `TSK-0503-01` under ratified `OD-P5-01`–`04` Option A verified via TypeScript, ESLint, `26/26` Jest suites [`92/92` tests], Gradle Android debug build `app-debug.apk`, and physical Android 12 verification on `OPPO CPH2269`; see [PHASE_05_EXECUTION_REPORT.md](../08-execution-reports/PHASE_05_EXECUTION_REPORT.md))*
- **Entry Criteria:** `PHASE-03` and `PHASE-04` `COMPLETED`.
- **Features Included:** `FEAT-03-04` (Split Expense), `FEAT-03-06` (Partial & Full Refunds), `FEAT-05-03` (Account Balance Adjustments).
- **Dependencies:** `FEAT-03-01`, `FEAT-03-05`, `FEAT-05-01`, `FEAT-05-05`.
- **Tasks Summary:** Implement `SplitExpenseEditor` (`SUM(splits) === parent`, `BR-FIN-014`), `RecordRefundSheet` (`cumulative <= parent`, preserves parent's original FX snapshot per `OD-016`/`BR-FIN-013`), and `BalanceAdjustmentSheet` (`ADJUSTMENT` signed delta preserving `opening_balance_minor`, `BR-FIN-012`).
- **Testing Requirements:** `TC-TRN-004`, `TC-TRN-006`, `TC-ACC-003`, `TC-FIN-004`, `TC-FIN-006`, `TC-FIN-009`, `TC-CUR-002`.
- **Exit Criteria:** Splits, refunds, and adjustments reconcile 100% with account balance invariant checks.

---

### `PHASE-06` — Planning, Debts, Calendar, Subscriptions & Local Notifications (`12` Features)
- **Status:** **`COMPLETED`** *(2026-12-10 — All `13` tasks `TSK-0601-01`–`TSK-1302-01` across all `12` features under `OD-P6-01`–`05` verified via TypeScript, ESLint, `36/36` Jest suites [`113/113` tests], `expo prebuild --platform android --clean`, Gradle Android debug build `app-debug.apk`, and cold-start verification on physical Android 12 device `OPPO CPH2269`; see [PHASE_06_EXECUTION_REPORT.md](../08-execution-reports/PHASE_06_EXECUTION_REPORT.md))*
- **Entry Criteria:** `PHASE-05` `COMPLETED`.
- **Features Included:** `FEAT-06-01`, `FEAT-06-02`, `FEAT-04-01`, `FEAT-04-02`, `FEAT-09-01`, `FEAT-09-02`, `FEAT-09-03`, `FEAT-10-01`, `FEAT-10-02`, `FEAT-19-01`, `FEAT-13-01`, `FEAT-13-02`.
- **Dependencies:** `PHASE-05` (splits & refunds needed for accurate Budgets), `OD-008` (Approved Option A: `expo-notifications` SDK 55 local-only), `OD-013` (Approved Option A: non-rollover), `OD-015` (Approved Option A: auto-post <=12, confirm >12).
- **Tasks Summary:**
  - Build Budgets (`SCR-018`–`020`) reading `EXPENSE + splits - REFUND` with strict per-period reset (`OD-013`) + deduplicated 50/75/90/100% threshold evaluator (`BR-FIN-013/014`).
  - Build Contacts & Debts (`SCR-026`–`028`) with Lending/Borrowing ledger protection (`BR-FIN-004..008`, `BR-FIN-015`) & partial repayment state machine.
  - Build Scheduled Transactions (`SCR-024`, `SCR-025`) with idempotent `ux_tx_scheduled_occurrence` engine (`<=12` silent catch-up cap per `OD-015`), Subscription Tracker (`SCR-034`, `BigInt` monthly/annual normalization), Monthly Calendar & Day Timeline (`SCR-009`, `SCR-013`), Notification Inbox + `expo-notifications` local-only scheduler (`SCR-036`, zero FCM).
- **Testing Requirements:** `TC-BUD-001..002`, `TC-SCH-001..002`, `TC-DBT-001..003`, `TC-FIN-007..008`, `TC-FIN-012`, `TC-CAL-001..002`, `TC-SUB-001`, `TC-NOT-001..002`.
- **Exit Criteria:** Budgets update reactively across splits/refunds; overdue schedules respect catch-up cap & never double-post; partial debt repayments transition `OPEN <-> PARTIALLY_REPAID <-> SETTLED`; OS alerts degrade gracefully if permission denied.

---

### `PHASE-07` — Receipts, Savings Goals, Net Worth, Visual Analytics & Insights (`6` Features)
- **Status:** **`COMPLETED`** *(2026-12-11 — All `6` tasks `TSK-1801-01`–`TSK-2001-01` across all `6` features + `Rule 15` OS reminder resync under ratified `OD-P7-01`–`OD-P7-04` verified via TypeScript, ESLint, `41/41` Jest suites [`126/126` tests], `npx expo prebuild --platform android --clean`, Gradle debug APK build `app-debug.apk` [`229,122,334` bytes], and cold-start installation & execution on physical Android 12 device `OPPO CPH2269` [`PID 8016`]; see [PHASE_07_EXECUTION_REPORT.md](../08-execution-reports/PHASE_07_EXECUTION_REPORT.md))*
- **Entry Criteria:** `PHASE-06` `COMPLETED`.
- **Features Included:** `FEAT-18-01`, `FEAT-16-01`, `FEAT-17-01`, `FEAT-11-01`, `FEAT-11-02`, `FEAT-20-01`.
- **Dependencies:** `PHASE-03` (`Transactions`), `PHASE-04` (`OD-016` separated historical tx-date vs current Net Worth FX), `PHASE-06` (`Debts`/`Budgets`), `OD-014` (Approved Option A: custom `react-native-svg` + `fflate` OOXML `.xlsx` adapter).
- **Tasks Summary:**
  - Build Receipt Vault & gallery (`SCR-035`, `15 MiB` cap, SHA-256 checksum verify & missing-file banner).
  - Build Savings Goals (`SCR-029`, `BR-FIN-017`) and Net Worth balance sheet (`SCR-032`, `BR-FIN-018` + `OD-016` current valuation rates).
  - Build custom `react-native-svg` Donut/Grouped Bar/Trend Line charts (`SCR-030`), Multi-Tab Detailed Reports (`SCR-031`), `BigInt` Deterministic Insights (`FEAT-20-01`), and Report Exports (`PDF` via `expo-print`, `CSV`, `fflate` OOXML `XLSX` per `OD-014`, formula neutralization).
- **Testing Requirements:** `TC-RCP-001`, `TC-SAV-001`, `TC-NW-001`, `TC-ANA-001..002`, `TC-INS-001`, `TC-FIN-009`, `TC-PERF-001` (250ms chart budget).
- **Exit Criteria:** Charts match SQLite totals with accessible tabular legends; exports neutralize spreadsheet formulas; Net Worth & Insights handle zero/missing FX cleanly.

---

### `PHASE-08` — Encrypted Backup/Restore, Import/Export, Diagnostics & Audit (`6` Features)
- **Status:** **`COMPLETED`** *(Verified 2026-12-13 across Jest, `10k`/`50k` perf, clean prebuild, standalone `app-release.apk`, and physical `OPPO CPH2269` device; see [`PHASE_08_EXECUTION_REPORT.md`](../08-execution-reports/PHASE_08_EXECUTION_REPORT.md))*
- **Entry Criteria:** All core domain & attachment structures (`MIG-001`, `MIG-002`, `FEAT-18-01`) `COMPLETED`.
- **Features Included:** `FEAT-14-01`, `FEAT-14-02`, `FEAT-14-03`, `FEAT-14-04`, `FEAT-15-04`, `FEAT-01-03`.
- **Dependencies:** `FEAT-01-01`, `FEAT-18-01`, `FEAT-03-07`, `FEAT-15-01`, `OD-008` (WorkManager `"Preferred Window (Best-Effort)"` copy), `OD-009` (independent passphrase reset & restore), `OD-014` (`fflate` OOXML `.xlsx` import/export security tests).
- **Tasks Summary:**
  - Build `.fzbak` streaming archive pipeline (`VACUUM INTO`, `fflate` + `QuickCryptoProvider` AES-256-GCM, `drive.appdata` resumable upload with plaintext SQLite guard, WorkManager `"Preferred Window"` background task, local share export, contextual offline `StateBanner` on `SCR-038`).
  - Build Crash-Safe Atomic Restore (`SCR-039`, independent passphrase unwrap, preview counts, `safety.db` + `restore_state.json`, forward migration, auto-rollback on startup crash).
  - Build Guided Import (`SCR-040` column mapping, duplicate detection, validation preview, `fflate` OOXML security/ZIP-bomb/oversized-sheet bounds, atomic batch commit) and Filtered Export (`CSV/XLSX/PDF/JSON`).
  - Complete Security Activity Log (`SCR-045`), Offline Help/FAQ (`SCR-043`), and Recovery Diagnostics (`SCR-044`).
- **Testing Requirements:** `TC-BAK-001..008`, `TC-BAK-009` (`OD-014` XLSX malformed/ZIP-bomb/oversized/compat), `TC-SEC-006`, `TC-FND-005`, Gate 3 Physical Android Release Smoke (`PREBUILD`, `SQLCipher`, `FLAG_SECURE`, Drive backup/restore/rollback, Airplane mode, `10,000`-row benchmark `TC-PERF-001`).
- **Exit Criteria:** Tampered `.fzbak` rejected; crash mid-restore rolls back cleanly; XLSX security & compatibility tests pass; Airplane Mode keeps all offline features working; Release APK passes Gate 3.
