# Finzera — `PHASE-04` Pre-Implementation Audit

> **Document ID:** `DOC-AUDIT-004`  
> **Audit Date:** 2026-12-10  
> **Target Phase:** `PHASE-04` — Multi-Currency Engine, `MIG-002`, FX Conversion Policy & Cross-Currency Flows (`FEAT-05-05`; Tasks `TSK-0505-01`, `TSK-0505-02`, `TSK-0505-03`)  
> **Branch / Baseline Commit:** `dev` @ `892418e` (`origin/dev` synced; `0` uncommitted changes)  
> **Reference Project (`D:\learning\RUVILO`):** Strictly Read-Only (`0` modifications)  
> **Gate Status:** **APPROVED (`2026-12-10`)** *(Owner approved all four contracts `1A+1B`, `2A`, `3A + Rule 3H-ExactDate`, `4A` in [PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md](./PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md); authorized to execute `TSK-0505-01`–`TSK-0505-03`.)*

---

## 1. Repository, Git & Prior Phase Verification

| Item | Verification Finding | Status |
|---|---|---|
| **Git Branch & Sync** | Local workspace at `D:\learning\finzera` is on branch `dev` at commit `892418e` (`[origin/dev] feat: implement core ledger, accounts, categories, tags, and onboarding modules`), with `0` modified/untracked files prior to `PHASE-04` audit docs. | **PASS** |
| **Read-Only Guard (`RUVILO`)** | `git -C D:\learning\RUVILO status -s` returned `0` entries. | **PASS** |
| **`PHASE-00`..`03` Completion** | `PHASE-00` (Android scaffold + CNG plugins + primitives), `PHASE-01` (SQLCipher `MIG-001`, 5-tab `WorkspaceShell`, Light/Dark Violet theme, PIN/Biometric/`FLAG_SECURE`), `PHASE-02` (Categories + archiving, Accounts & Credit Cards + `Pay Now`, Tags, Onboarding), and `PHASE-03` (Expense/Income/Transfer CRUD, reversal, search, multi-criteria filters, `Home` dashboard + 10k-row perf) are implemented and documented in [PHASE_03_EXECUTION_REPORT.md](./PHASE_03_EXECUTION_REPORT.md). | **PASS** |
| **Baseline Static & Automated Checks** | Verified on `dev` @ `892418e`: `tsc --noEmit` (`0` errors), `eslint` (`0` errors / `0` warnings), and `jest` (`19/19` suites, `64/64` tests PASS). | **PASS** |

---

## 2. Current `MIG-001` Schema & Persistence Audit

Inspected [0001_initial_v1_schema.ts](../../src/database/migrations/0001_initial_v1_schema.ts) (`version: 1`, `21` tables) and [MigrationRunner.ts](../../src/database/MigrationRunner.ts):

- **Existing Multi-Currency Columns (`MIG-001`):**
  - `accounts`: `currency_code TEXT NOT NULL DEFAULT 'INR'`, `currency_minor_units INTEGER NOT NULL DEFAULT 2`.
  - `transactions`: `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `signed_delta_minor INTEGER NULL`, `currency_code TEXT NOT NULL DEFAULT 'INR'`.
  - `app_settings`: key-value JSON storing `reportingCurrencyCode`, `defaultAccountCurrencyCode` (`preferences.regional`).
  - `budgets`, `debts`, `savings_goals`: **do NOT yet store `currency_code`** (`MIG-001` assumed account-derived or future `MIG-002` extension). Note: `MIG-002` specification ([DATABASE_MIGRATION_PLAN.md](../04-technical-architecture/DATABASE_MIGRATION_PLAN.md)) calls for additive `currency_code` readiness where needed for fixed-point isolation (`BR-FIN-019`).
- **Missing Multi-Currency Schema Capabilities (Scoped to `TSK-0505-01` / `MIG-002`):**
  1. No `fx_rates` local store table yet (rate numerator/scale, base/quote ISO-4217 codes, effective date, retrieval timestamp, `MANUAL` vs `CACHED_REFRESH` source classification, uniqueness/indexes).
  2. `transactions` has no `to_amount_minor`, `fee_minor`, `fee_currency_code`, or immutable historical FX snapshot columns (`applied_fx_numerator`, `applied_fx_scale`, `fx_effective_date`, `fx_retrieved_utc`, `fx_source`, `reporting_currency_at_post`, `converted_reporting_minor`).
- **Migration Runner Readiness:** [MigrationRunner.ts](../../src/database/MigrationRunner.ts) already enforces sequential version numbers, creates `VACUUM INTO` pre-migration snapshots when `currentVersion > 0`, runs each `migration.up(conn)` inside `TransactionManager.runInTransaction()` (`BEGIN IMMEDIATE`), validates `PRAGMA foreign_key_check === 0`, inserts into `schema_migrations`, and updates `PRAGMA user_version`. **`MIG-001` does not need edits; `MIG-002` plugs cleanly into `src/database/migrations/index.ts` once contracts are approved.**

---

## 3. Existing Codebase Multi-Currency & Domain Infrastructure Audit

### Already Present & Reusable (`PHASE-00`–`03`)
1. **Pure BigInt Precision Primitives ([MoneyMinorUnits.ts](../../src/core/domain/MoneyMinorUnits.ts)):**
   - `normalizeCurrencyCode`, `getCurrencyMinorUnitsDecimals` (`0`-decimal `JPY/KRW/VND/...`, `2`-decimal default `INR/USD/EUR/...`, `3`-decimal `BHD/IQD/JOD/KWD/LYD/OMR/TND`).
   - `roundHalfUpBigInt(numerator, denominator)` exact half-up `BigInt` rounding with safe-integer bounds check.
   - `parseMajorAmountToMinorUnits`, `parseExchangeRateString` (up to 12 decimal digits -> `{ numerator: bigint, denominator: bigint }`), `convertMinorUnitsByRate(amountMinor, srcDecimals, dstDecimals, rate)` — already implemented and unit-tested!
2. **Typed Errors ([AppError.ts](../../src/core/errors/AppError.ts)):** `FxRateUnavailableError(fromCurrency, toCurrency, message)` already exists with redaction-safe `Logger` compatibility.
3. **Currency Catalog & Picker ([currencies.ts](../../src/shared/constants/currencies.ts), [CurrencyPickerSheet.tsx](../../src/shared/components/CurrencyPickerSheet.tsx)):** `20` curated ISO-4217 currencies with `code`, `name`, `symbol`, and `minorUnits`, plus searchable modal bottom sheet (`CurrencyPickerSheet`).
4. **Cross-Currency Guardrails Already Active in `PHASE-03`:**
   - [TransactionPolicy.ts](../../src/features/transactions/domain/TransactionPolicy.ts) (`assertTransferEligibility` lines 303–309) explicitly throws `FxRateUnavailableError` when `fromAccount.currencyCode !== toAccount.currencyCode`.
   - [TransactionQueryRepository.ts](../../src/features/transactions/repositories/TransactionQueryRepository.ts) groups ledger/period cashflow strictly by `t.currency_code` and filters out non-ledger types (`TRANSFER`, `ADJUSTMENT`, `DEBT_*`).
   - [HomeDashboardUseCase.ts](../../src/features/home/use-cases/HomeDashboardUseCase.ts) builds `balanceBuckets` per currency (`OD-012`), filters `nonReportingBuckets`, sets `cashflowFxUnavailable`, and never adds mixed currencies raw.
   - [AddEditAccountScreen.tsx](../../src/features/accounts/screens/AddEditAccountScreen.tsx) locks account `currencyCode` cleanly once `res.currencyLocked` is true (`existing transactions > 0`).

### Gaps Scoped for `PHASE-04` (`TSK-0505-01..03`)
1. **No `FxConversionPolicy` domain module, `FxRateRepository`, `FxUseCases`, or `FxRateProviderPort` / adapter in `src/infrastructure/fx/`.**
2. **Settings (`SCR-041`):** [SettingsScreen.tsx](../../src/features/settings/screens/SettingsScreen.tsx) lines 43–52 use a static `8`-item `CURRENCY_OPTIONS` dropdown instead of integrating `CurrencyPickerSheet` (which supports `20` currencies including `BHD`, `OMR`, `SAR`, `QAR`, `AUD`, `CAD`, `CHF`, `CNY`, `HKD`, `MYR`, `KRW`, `THB`) and lacks the `FX Rate Status` / manual entry / optional refresh entry point (`SCR-041`).
3. **Home (`SCR-007`):** [HomeScreen.tsx](../../src/features/home/screens/HomeScreen.tsx) shows per-currency buckets when non-reporting accounts exist, but cannot yet convert them into `reportingCurrencyCode` using current valuation rates (`fx_rates`) or render `FxConversionBanner` / `FxRateDetailSheet`.
4. **Ledger & Transaction Details (`SCR-008`, `SCR-011`):** [TransactionRecord](../../src/features/transactions/domain/TransactionPolicy.ts) does not yet carry immutable FX snapshot fields, historical reporting equivalent, or dual transfer destination amounts (`toAmountMinor`) / transfer fees.
5. **Transaction Form (`SCR-010`):** [AddEditTransactionScreen.tsx](../../src/features/transactions/screens/AddEditTransactionScreen.tsx) shows an error banner for cross-currency transfers and has no cross-currency `toAmount` / manual rate override / fee UI or transaction-date FX snapshot capture when an account currency differs from `reportingCurrencyCode`.
6. **Accounts (`SCR-015`, `SCR-016`, `SCR-017`):** [AccountsOverviewScreen.tsx](../../src/features/accounts/screens/AccountsOverviewScreen.tsx) & [AccountDetailsScreen.tsx](../../src/features/accounts/screens/AccountDetailsScreen.tsx) group by currency cleanly but lack reporting-currency converted equivalents, `FxConversionBanner`, and `FxRateDetailSheet`.
7. **Missing Shared FX UI Components:** `FxConversionBanner` and `FxRateDetailSheet` (plus manual FX entry/override screen/sheet and optional user-triggered refresh control) do not yet exist in `src/shared/components/` or `src/features/fx/`.

---

## 4. Document Consistency & Blocker Check

- Inspected [TECHNICAL_DECISION_REGISTER.md](../06-project-governance/TECHNICAL_DECISION_REGISTER.md), [DATABASE_MIGRATION_PLAN.md](../04-technical-architecture/DATABASE_MIGRATION_PLAN.md), [FINANCIAL_BUSINESS_RULES.md](../04-technical-architecture/FINANCIAL_BUSINESS_RULES.md), [FEATURE_IMPLEMENTATION_PLAN.md](../03-implementation-planning/FEATURE_IMPLEMENTATION_PLAN.md), [FINANCIAL_VALIDATION_TESTS.md](../07-testing-and-quality/FINANCIAL_VALIDATION_TESTS.md), and [FEATURE_TEST_STRATEGY.md](../07-testing-and-quality/FEATURE_TEST_STRATEGY.md).
- **`OD-016` Governance Gate Confirmed:** Although `OD-016` Option B (*Hybrid Local FX Store with separated transaction-date vs current valuation*) was approved on `2026-12-09`, four explicit implementation contracts remain unresolved and **block `TSK-0505-01..03` coding**:
  1. **Contract 1:** Optional public FX provider and endpoint selection.
  2. **Contract 2:** Current-balance refresh cadence and local cache validity policy.
  3. **Contract 3:** Deterministic precedence between manual rates, cached provider rates, and reverse pairs.
  4. **Contract 4:** Missing-rate and stale/unavailable-rate UX precedence across `Home`, `Ledger`, `Details`, `Accounts`, and `Transfer`.
- **Execution Order Validated:** Stage A (`this audit`) -> Stage B ([PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md](./PHASE_04_FX_IMPLEMENTATION_CONTRACTS.md) — **STOP FOR OWNER APPROVAL**) -> Stage C (`TSK-0505-01`) -> Stage D (`TSK-0505-02`) -> Stage E (`TSK-0505-03`) -> Stage F (Full verification + OPPO hardware test) -> Stage G (Docs & Final Report).
