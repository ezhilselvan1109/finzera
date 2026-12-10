# Finzera — `PHASE-03` Pre-Implementation Audit Report

> **Document ID:** `DOC-EXEC-004`  
> **Audit Date:** 2026-12-10  
> **Branch / Baseline:** `dev` @ `6f74015` + uncommitted verified `PHASE-02` working tree  
> **Target Scope:** `PHASE-03` (`FEAT-03-01`, `03-02`, `03-03`, `03-05`, `03-07`, `21-01`, `21-02`, `02-01..04`; `TSK-0301-01`–`TSK-0204-01`)  
> **Reference Foundation (`D:\learning\RUVILO`):** Strictly Read-Only (`0` modified files verified via `git status -s`)

---

## 1. Actual `PHASE-02` Completion Status

- **Verification State:** Uncommitted local `PHASE-02` deliverables on `dev` (not pushed to GitHub remote) match [PHASE_02_EXECUTION_REPORT.md](./PHASE_02_EXECUTION_REPORT.md):
  - `npm run typecheck`: PASS (`0` errors)
  - `npm run lint`: PASS (`0` errors, `0` warnings)
  - `npm test -- --verbose`: **`15/15` suites, `55/55` tests PASS**
  - Physical hardware verification on `OPPO CPH2269` (Android 12) confirmed SQLCipher `4.7.0 community`, offline onboarding, seeded & custom categories, Bank/Credit Card CRUD (`SBI Savings`, `HDFC Regalia`, `OD-012`, `Pay Now` prefill banner), custom tags, and `FLAG_SECURE`.
- **Conclusion:** All `PHASE-02` upstream dependencies (`Categories`, `Accounts`, `Credit Cards`, `Tags`, `Onboarding`) are **COMPLETE** and verified.

---

## 2. Existing Transaction-Related Database Schema (`MIG-001` v1)

Inspected [0001_initial_v1_schema.ts](../../src/database/migrations/0001_initial_v1_schema.ts). Schema `v1` already provisions all baseline tables required for `PHASE-03`:

1. **`transactions`:** `id TEXT PRIMARY KEY`, `tx_type` (`CHECK` across `EXPENSE`, `INCOME`, `TRANSFER`, `REFUND`, `ADJUSTMENT`, `DEBT_LEND`, `DEBT_BORROW`, `DEBT_REPAY_IN`, `DEBT_REPAY_OUT`), `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `signed_delta_minor INTEGER NULL`, `currency_code TEXT NOT NULL DEFAULT 'INR'`, `account_id -> accounts(id) ON DELETE RESTRICT`, `to_account_id -> accounts(id) ON DELETE RESTRICT`, `category_id -> categories(id) ON DELETE RESTRICT`, `subcategory_id -> categories(id) ON DELETE RESTRICT`, `parent_transaction_id`, `scheduled_transaction_id`, `occurrence_date`, `contact_id`, `debt_id`, `is_split`, `tx_date`, `tx_time`, `title`, `notes`, `deleted_at_utc`, `created_at_utc`, `updated_at_utc`, plus `CHECK (tx_type <> 'TRANSFER' OR (to_account_id IS NOT NULL AND to_account_id <> account_id))`.
2. **`transaction_tags`:** Composite PK `(transaction_id, tag_id)` with `ON DELETE CASCADE` on both FKs and index `idx_tx_tags_tag(tag_id, transaction_id)`.
3. **Existing Query Indexes on `transactions`:**
   - `idx_tx_active_date (deleted_at_utc, tx_date DESC, tx_time DESC)`
   - `idx_tx_account_date (account_id, deleted_at_utc, tx_date DESC)`
   - `idx_tx_to_account_date (to_account_id, deleted_at_utc, tx_date DESC)`
   - `idx_tx_category_date (category_id, deleted_at_utc, tx_date DESC)`
   - `idx_tx_type_date (tx_type, deleted_at_utc, tx_date DESC)`
   - `idx_tx_parent (parent_transaction_id) WHERE parent_transaction_id IS NOT NULL`
4. **Supporting Read-Only Tables for `Home` (`FEAT-02-04`):** `accounts`, `debts`, `notifications`, `budgets`, `contacts` already exist in `MIG-001`.
5. **Migration Decision:** **Zero schema migrations are needed for `PHASE-03`.** Completed `0001_initial_v1_schema.ts` remains untouched; `MIG-002` stays strictly reserved for `PHASE-04` multi-currency FX (`OD-016` Option B).

---

## 3. Existing Reusable Repositories, Infrastructure & UI Components

- **Database & Security:** `ExpoSQLiteClient`, `KeyManager`, `TransactionManager` (FIFO serialized `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`), `MigrationRunner`, `BaseRepository`, `useSessionStore` (`focusTick`, `preferences`, `hideBalancesSessionOverride`), `createLedgerContainer` DI wiring (`src/app/container.ts`).
- **Repositories:**
  - `AccountRepository`: provides `listAccounts`, `getById`, `getReferenceCounts`, `createAccount`, `updateAccount`, `archiveAccount`, `unarchiveAccount`, `deleteUnusedAccount`. Needs internal connection-scoped balance delta helper (`applyAccountBalanceDelta`) usable inside `TransactionManager` atomic transactions.
  - `CategoryRepository`: provides `listAll`, `getById`, `getReferenceCounts` (already checks `transactions` & `transaction_splits`), `seedDefaultCategories`.
  - `TagRepository`: provides `listAll`, `getById`, `findByName`, `createTag`, `renameTag`, `mergeTags`, `deleteTag`.
  - `ApplicationSettingsRepository`: manages regional preferences (`weekStartsOn`, `firstDayOfMonth`, `defaultTxView`, `defaultAnalysisPeriod`, `defaultTxDate`, `reportingCurrencyCode`).
- **Shared Components & Hooks:** `AmountInput`, `AppButton`, `AppIcon`, `AppInput`, `AppSwitch`, `BottomSheetModal`, `BottomTabBar`, `ConfirmationModal`, `CurrencyPickerSheet`, `DatePickerField`, `EmptyState`, `FilterChipGroup`, `FloatingActionButton`, `GradientHeader`, `GradientSurface`, `IconButton`, `KeyValueRow`, `ListCard`, `MetricCard`, `PageSurface`, `ProgressBar`, `SectionHeader`, `SegmentedControl`, `SelectDropdown`, `SettingsRow`, `StateBanner`, `StatusPill`, `TransactionRow`, `UndoSnackbar`, `AccountCard`, `AccountSelectorField`, `CategorySelectorSheet`, `TagSelectorSheet`, `useControlledForm`, `useKeyboardOverlap`.

---

## 4. Existing Financial Domain Utilities

- [`src/core/domain/MoneyMinorUnits.ts`](../../src/core/domain/MoneyMinorUnits.ts): safe-integer validators (`toMoneyMinorUnits`, `toPositiveMinorUnits`, `toNonNegativeMinorUnits`), `addMinorUnits`, `subtractMinorUnits`, `sumMinorUnits`, `parseAmountToMinorUnits`, `roundHalfUpBigInt`, `getCurrencyMinorUnitsDecimals`, `normalizeCurrencyCode`.
- [`src/core/domain/LocalDate.ts`](../../src/core/domain/LocalDate.ts): `parseLocalDate`, `todayLocalDate`, `nowUtcIso`, `addDaysToLocalDate`, `addMonthsToLocalDate`, `getMonthBounds`, `getWeekBounds`, `compareLocalDates`, `daysBetweenLocalDates`.
- [`src/shared/utils/uiFormatters.ts`](../../src/shared/utils/uiFormatters.ts): `MoneyFormatter.format`, `LocalDateFormatter.formatDate` (`timeFormat: '12h' | '24h'`, `hideBalances` masking).
- [`src/features/accounts/domain/AccountPolicy.ts`](../../src/features/accounts/domain/AccountPolicy.ts): `buildPayNowTransferPrefill` contract, `computeAvailableCreditMinor`, `computeCreditUtilizationPercent`, `isCreditCardOverLimit`.

---

## 5. Missing Implementation Items (`PHASE-03`)

1. **Shared Primitives:**
   - `TimePickerField` (`SCR-010` deterministic `HH:mm` selector supporting `12h` / `24h` display formatting).
   - `SearchField` reusable collapsible/inline keyword input (`SCR-008`, clear button + accessible controls).
2. **Core Ledger & Reversal (`src/features/transactions/`):**
   - Domain policies: `TransactionPolicy.ts` (`EXPENSE`, `INCOME`, `TRANSFER` Zod 4 validation, cross-currency conversion-unavailable guard, `BR-FIN-016` cash-advance & overpayment guards), `TransactionReversalPolicy.ts` (`BR-FIN-009` balance delta computation & inverse, `BR-FIN-015` `DEBT_*` lock, `BR-FIN-013` active refund parent deletion lock), `TransactionFilterPolicy.ts` (`BR-FIN-001` transfer KPI exclusion, LIKE wildcard escaping, `FilterSpec` validation `min <= max` & `from <= to`).
   - Repositories: `TransactionRepository.ts` (connection-scoped atomic write + tag replacement + soft-delete/undo), `TransactionQueryRepository.ts` (indexed sectioned ledger, search, multi-criteria filters, period cashflow KPIs, home recent 5, account ledger query).
   - Use Cases: `TransactionUseCases.ts` (`createExpense`, `createIncome`, `createTransfer`, `updateTransaction`, `softDeleteTransaction`, `restoreSoftDeletedTransaction`, `getTransactionDetails`, `queryLedger`, `queryCustomDateRange`, `getAccountTransactions`).
   - Screens & Sheets: `AddEditTransactionScreen.tsx` (`SCR-010`, create/edit/duplicate/`Pay Now`), `TransactionDetailsScreen.tsx` (`SCR-011`), `TransactionsListScreen.tsx` (`SCR-008`), `FilterTransactionsSheet.tsx` (`SCR-012`), `CustomDateViewScreen.tsx` (`SCR-014`).
3. **Home Dashboard (`src/features/home/`):**
   - `HomeDashboardUseCase.ts` (`OD-012` Net Cash/Card Balance with strict multi-currency isolation, Period Cashflow KPIs honoring `week_starts_on`, Accounts strip, Debt mini-card, Unread bell count, Recent 5).
   - `HomeScreen.tsx` (`SCR-007`) wired into `WorkspaceShellScreen.tsx` alongside `TransactionsListScreen.tsx`.
4. **Existing Screen Wiring:**
   - Wire `AccountDetailsScreen.tsx` (`SCR-016`) `Pay Now` button directly to `AddEditTransaction` (`SCR-010`) and render recent native-currency account transactions using `TransactionUseCases`.
   - Register `AddEditTransaction`, `TransactionDetails`, and `CustomDateView` routes in `RootNavigator.tsx` & `types.ts`.

---

## 6. Dependency Verification

| Dependency | Status | Evidence |
|---|---|---|
| Encrypted SQLite + `TransactionManager` (`FEAT-01-01`) | **READY** | Verified in `PHASE-01` (`MIG-001`, `4.7.0 community`) |
| Theme, Formatting Preferences & Privacy (`FEAT-12-01..02`, `15-03`) | **READY** | `useSessionStore`, `MoneyFormatter`, `LocalDateFormatter` active |
| Categories & Archiving (`FEAT-07-01..02`) | **READY** | Default seed + `CategoryRepository` + `CategorySelectorSheet` active |
| Accounts & Credit Cards (`FEAT-05-01..02`) | **READY** | `AccountRepository` + `AccountCard` + `AccountSelectorField` + `Pay Now` prefill active |
| Tags (`FEAT-08-01`) | **READY** | `TagRepository` + `TagSelectorSheet` active |
| Multi-Currency FX Engine (`FEAT-05-05`, `OD-016` Option B) | **PHASE-04** | Intentionally deferred; `PHASE-03` preserves currency isolation, never mixes raw currencies, and renders per-currency breakdowns + unavailable-FX state when >1 currency is active |

---

## 7. Risks & Guardrails

1. **Multi-Currency Leakage Risk:** Never call `addMinorUnits` across different `currency_code` values in `Home` Net Balance, `Home` Cashflow KPIs, `Transactions` KPI strip, or `Transfer`. Enforce per-currency bucketing in domain & SQL queries.
2. **Stale Account Balance Risk on Concurrent Writes:** All reads of current `account` / `transaction` state prior to mutation (`create`, `edit`, `softDelete`, `restoreSoftDeleted`) MUST happen *inside* `txManager.runInTransaction(async (conn) => ...)` (`BEGIN IMMEDIATE`), never outside the lock.
3. **Cross-Currency Transfer Premature Mocking:** Reject transfers where `fromAccount.currencyCode !== toAccount.currencyCode` cleanly in `PHASE-03` with `FxRateUnavailableError` / explicit conversion-unavailable UX until `PHASE-04` implements `MIG-002` dual-amount transfers.
4. **10,000-Row Performance (`TC-PERF-001`):** Avoid N+1 tag queries when rendering ledger pages (`batch fetch tags` via `WHERE transaction_id IN (...)` for the current result slice or joined aggregate) and verify `<= 100ms` ledger/search & `<= 150ms` write latency in Jest integration benchmarks.
5. **Debt-Linked Row Immutability (`BR-FIN-015`):** Block `Edit` and `SoftDelete` cleanly for `DEBT_LEND`, `DEBT_BORROW`, `DEBT_REPAY_IN`, `DEBT_REPAY_OUT` both in `TransactionReversalPolicy` (domain/use-case) and in `SCR-011` UI (`"Manage via Debt Details"` notice).

---

## 8. Approved Sequential Implementation Sequence

1. `TSK-0301-01` — Core Expense Domain, `TransactionRepository`, `AccountRepository` delta hook & `CreateExpenseUseCase` (`TC-TRN-001`, `TC-FIN-001`, `TC-FIN-003`, `TC-FIN-011`)
2. `TSK-0301-02` — Shared `TimePickerField` & Unified `SCR-010` Expense/Form Shell (`AddEditTransactionScreen`, `TC-TRN-001`, `TC-NAV-001`)
3. `TSK-0302-01` — `CreateIncomeUseCase` & `SCR-010` Income Variant (`TC-TRN-002`)
4. `TSK-0303-01` — `CreateTransferUseCase`, Credit Card `Pay Now`, `BR-FIN-016` Confirmations & Cross-Currency Guard (`TC-TRN-003`, `TC-FIN-002`, `TC-FIN-003`, `TC-FIN-011`, `TC-FIN-012`)
5. `TSK-0305-01` — `TransactionReversalPolicy`, Edit/Duplicate/Soft-Delete/Undo & `SCR-011` (`TC-TRN-005`, `TC-FIN-005`, `TC-FIN-012`)
6. `TSK-0307-01` — `TransactionQueryRepository`, `SCR-008` (`TransactionsListScreen`) & `SCR-014` (`CustomDateViewScreen`) + `10k` Benchmark (`TC-TRN-007`, `TC-PERF-001`)
7. `TSK-2101-01` — `SearchField` & Debounced Global Keyword Search (`SCR-008`, `TC-SRC-001`, `TC-PERF-001`)
8. `TSK-2102-01` — `TransactionFilterPolicy` & Multi-Criteria Filter Sheet (`SCR-012`, `TC-SRC-002`, `TC-TRN-007`)
9. `TSK-0201-01` — Home Net Cash/Card Balance & Privacy Mask (`SCR-007`, `TC-HOM-001`, `TC-FIN-014`)
10. `TSK-0202-01` — Home Period Cashflow Summary (`Today/Week/Month/Year`, `TC-HOM-002`)
11. `TSK-0203-01` — Home Quick Actions & `+` FAB (`TC-HOM-003`)
12. `TSK-0204-01` — Home Accounts Strip, Debts/Notifications/Budgets Snapshot & Recent 5 (`TC-HOM-004`)
