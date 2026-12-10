# Feature-Wise Implementation Plan — Finzera (`FEAT-01-01` – `FEAT-21-02`)

> **Document ID:** `DOC-IMP-004`  
> **Step:** Step 03 — Feature-by-Feature Implementation Blueprint (`51` Features Across `21` Modules)  
> **Attribute Schema:** Every feature specifies all `23` mandatory blueprint attributes plus required architecture layers & tracking status (**`24`** features across `PHASE-01`–`PHASE-04` are **`COMPLETED`**; **`27`** downstream features across `PHASE-05`–`PHASE-08` remain **`BLOCKED`** pending explicit phase authorization and sequential upstream prerequisites; `0` features remain `OWNER_APPROVAL_REQUIRED` after **2026-12-09** / **2026-12-10** owner ratifications).  
> **Last Updated:** 2026-12-10  

---

## Module 01 — App Foundation

### `FEAT-01-01` — Encrypted Local Runtime & Migrations
- **Feature ID & Name:** `FEAT-01-01` — Encrypted Local Runtime & Migrations *(Phase: `PHASE-01` · Layers: `App, Domain, Data, Platform` · Status: **`COMPLETED` [`PHASE-01`, `MIG-001` Verified]**)*
- **Business Objective:** Guarantee zero-plaintext SQLCipher encryption at rest, KeyStore custody, and crash-safe schema evolution across app upgrades.
- **User Workflow:** App cold starts (`SCR-001`) -> splash displays pin-`F` emblem while `AppContainer` verifies recovery marker, unlocks SQLCipher, runs migrations -> routes cleanly to Onboarding, App Lock, or Home.
- **PRD / Functional Req:** `PR-001`, `PR-002` / `FR-FND-001` (`NFR-SEC-001`, `NFR-REL-003`)
- **Screens & UI Components:** `SCR-001`, `SCR-044` / `GradientSurface`, `LoadingScreen`, `AppIcon`, `StateBanner`, `AppButton`
- **Business Rules:** None (`NFR-SEC-001`, `NFR-REL-003`)
- **DB Entities:** `schema_migrations`, `app_settings` *(bootstraps `MIG-001` all 21 tables)*
- **Repository Responsibilities:** `ExpoSQLiteClient` (single keyed connection, `PRAGMA key`, `PRAGMA cipher_version`, `WAL`, `foreign_keys = ON`), `TransactionManager` (`BEGIN IMMEDIATE` queue, never `withExclusiveTransactionAsync`), `MigrationRunner` (`VACUUM INTO` snapshot + `foreign_key_check`), `ApplicationSettingsRepository` (`FORBIDDEN_SECRET_PATTERNS`).
- **Service/Use-Case Responsibilities:** `InitializeAppUseCase` (reconcile `restore_state.json` first -> fetch/provision 64-hex key via `KeyManager` -> open DB -> migrate -> build modular DI containers).
- **State Management:** `useSessionStore` sets `dbStatus` (`IDLE` -> `INITIALIZING` -> `READY` | `ERROR`), `schemaVersion`, `rolledBackOnStartup`.
- **Navigation Integration:** `RootNavigator` reads `dbStatus` & `onboardingCompleted` to switch deterministically between `SCR-001`, `SCR-002`, `SCR-006`, `SCR-007`, and `SCR-044`.
- **Validation Rules:** 64-char hex `/^[0-9a-f]{64}$/` master key; `PRAGMA cipher_version` non-empty; schema version `<= SUPPORTED_VERSION`.
- **Error Handling:** Malformed/missing SQLCipher fails closed to `EncryptionKeyError` -> routes `SCR-044` (never opens plaintext SQLite).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Master key kept only in `expo-secure-store`; `Logger` redacts `PRAGMA key`.
- **Test Scenarios & AC:** `TC-FND-001`, `TC-FND-002`, `TC-FND-003` / `AC-FND-001`
- **Dependencies:** `PHASE-00` (`OD-006`)
- **Implementation Tasks:** `TSK-0101-01..07`
- **Completion Definition:** SQLCipher verified via fail-closed test, `MIG-001` passes `foreign_key_check=0`, `SCR-001` transitions cleanly, `tsc`/`lint`/`jest` pass.

### `FEAT-01-02` — Onboarding Wizard & Restore Entry
- **Feature ID & Name:** `FEAT-01-02` — Onboarding Wizard & Restore Entry *(Phase: `PHASE-02` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-02` Verified]**)*
- **Business Objective:** Guide first-time users through local currency choice, optional PIN/Biometric setup, or direct `.fzbak` backup restore offline.
- **User Workflow:** Welcome (`SCR-002`) -> `Restore Existing Backup` (`SCR-039`) OR `Get Started` -> Currency & Display Name (`SCR-003`) -> Optional PIN (`SCR-004`) -> Optional Biometric (`SCR-005`) -> Lands on `Home` (`SCR-007`).
- **PRD / Functional Req:** `PR-003`, `PR-026` / `FR-FND-002`
- **Screens & UI Components:** `SCR-002`, `SCR-003`, `SCR-004`, `SCR-005` / `PageSurface`, `AppInput`, `AppButton`, `AppIcon`, `StateBanner`
- **Business Rules:** `BR-FIN-011` (`ASM-003`, `OD-010`, `OD-011`)
- **DB Entities:** `app_settings`, `categories` (atomic default seed)
- **Repository Responsibilities:** Batch insert default Expense/Income categories + commit initial preferences in single `txManager.runInTransaction`.
- **Service/Use-Case Responsibilities:** `CompleteOnboardingUseCase` (saves `reporting_currency`, `default_account_currency`, optional `display_name`, sets `onboarding_completed = 1`, seeds categories).
- **State Management:** Local wizard step state + updates `useSessionStore.onboardingCompleted`.
- **Navigation Integration:** `RootNavigator` resets stack to `WorkspaceShell` (`SCR-007`) on finish so Back doesn't re-enter onboarding.
- **Validation Rules:** Valid ISO-4217 currency; optional name trimmed `<= 40` chars; PIN `/^\d{4,6}$/`.
- **Error Handling:** Seed transaction failure rolls back cleanly without setting `onboarding_completed = 1`.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Displays non-recoverable PIN notice (`OD-009`) on `SCR-004`.
- **Test Scenarios & AC:** `TC-FND-004` / `AC-FND-002`
- **Dependencies:** `FEAT-01-01`, `FEAT-07-01`, `FEAT-12-02`, `FEAT-15-01`
- **Implementation Tasks:** `TSK-0102-01..06`
- **Completion Definition:** Clean first run offline seeds categories, persists currency, optionally configures PIN/biometrics, and enters `Home`.

### `FEAT-01-03` — Help, Accounting Guide & Diagnostics
- **Feature ID & Name:** `FEAT-01-03` — Help, Accounting Guide & Diagnostics *(Phase: `PHASE-08` · Layers: `App, Data` · Status: **`BLOCKED` [`OD-006`]**)*
- **Business Objective:** Give offline users self-service accounting documentation, app info, and restore diagnostics.
- **User Workflow:** `More -> Help & About` (`SCR-043`) to read local FAQ/accounting rules & MIT license, or navigate to `Recovery Diagnostics` (`SCR-044`) to inspect SQLCipher & `restore_state.json` health.
- **PRD / Functional Req:** `PR-025` / `FR-FND-001` (`NFR-OFF-001`)
- **Screens & UI Components:** `SCR-043`, `SCR-044` / `PageSurface`, `ListCard`, `SettingsRow`, `KeyValueRow`, `StateBanner`, `AppButton`
- **Business Rules:** Summarizes `BR-FIN-001`–`019` cleanly.
- **DB Entities:** `app_settings` (read-only status probe), `restore_state.json`
- **Repository Responsibilities:** Read SQLCipher `cipher_version`, `user_version`, DB file size.
- **Service/Use-Case Responsibilities:** `DiagnosticsUseCase.inspectSystemHealth()` + sanitize any captured boot exception via `Logger.redactText`.
- **State Management:** Local diagnostic query state.
- **Navigation Integration:** Push from `SCR-033`, `SCR-041`, `SCR-001` (fatal error), `SCR-038`; action links to `SCR-039` restore.
- **Validation Rules:** Read-only JSON marker parsing guarded against corrupt file.
- **Error Handling:** If DB closed, still renders diagnostics banner and `Restore from Backup` CTA.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero secrets/keys printed (`NFR-SEC-004`).
- **Test Scenarios & AC:** `TC-FND-005` / `AC-FND-001`
- **Dependencies:** `FEAT-01-01`, `FEAT-14-02`
- **Implementation Tasks:** `TSK-0103-01..04`
- **Completion Definition:** Diagnostics and static offline guide pass unit & offline render checks.

---

## Module 02 — Home

### `FEAT-02-01` — Hero Balance Card & Privacy Mask
- **Feature ID & Name:** `FEAT-02-01` — Hero Balance Card & Privacy Mask *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified; `PHASE-04` FX Enhanced]**)*
- **Business Objective:** Show consolidated Net Cash/Card Balance (`OD-012`) with liquid vs card-due breakdown and shoulder-surfing eye toggle.
- **User Workflow:** User opens `Home` (`SCR-007`) -> views Net Cash/Card Balance + `Liquid Cash` vs `Card Due` pills -> taps Eye icon to mask/unmask -> taps FX pill if multi-currency (`FxRateDetailSheet`).
- **PRD / Functional Req:** `PR-005`, `PR-026` / `FR-HOM-001`, `FR-CUR-001`
- **Screens & UI Components:** `SCR-007` / `GradientSurface`, `IconButton`, `MetricCard`, `FxConversionBanner`
- **Business Rules:** `BR-FIN-018` (`OD-012` scope), `BR-FIN-019`
- **DB Entities:** `accounts`, `app_settings` *(plus `MIG-002` FX store via `OD-016`)*
- **Repository Responsibilities:** `AccountRepository.getActiveCurrencyBuckets()` grouped by `(account_type, currency_code)`.
- **Service/Use-Case Responsibilities:** `GetHomeBalanceSummaryUseCase` applies `OD-012` (`Bank + Wallet - Credit Card Outstanding`) after `OD-016` FX conversion; returns per-currency breakdown + unavailable status if FX missing.
- **State Management:** Reads persistent `hideBalances` + ephemeral `hideBalancesSessionOverride` from `useSessionStore`; refreshes on `focusTick`.
- **Navigation Integration:** Tab 1 `SCR-007`; opens `FxRateDetailSheet` on currency badge tap.
- **Validation Rules:** Overflow-safe integer sums; missing FX rate never returns `1:1` consolidated total.
- **Error Handling:** Inline `StateBanner` with `Retry` on DB read failure (never skeletons).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** `••••••` mask never alters DB values.
- **Test Scenarios & AC:** `TC-HOM-001`, `TC-CUR-001`, `TC-FIN-014` / `AC-HOM-001`, `AC-CUR-001`
- **Dependencies:** `FEAT-05-01..02`, `FEAT-15-03`, `FEAT-05-05` (`OD-016` for multi-currency)
- **Implementation Tasks:** `TSK-0201-01..05`
- **Completion Definition:** Single-currency formula passes `OD-012`, eye mask toggles cleanly, multi-currency waits on `OD-016`.

### `FEAT-02-02` — Period Cashflow Summary (`Today/Week/Month/Year`)
- **Feature ID & Name:** `FEAT-02-02` — Period Cashflow Summary (`Today/Week/Month/Year`) *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified; `PHASE-04` FX Enhanced]**)*
- **Business Objective:** Give instant Income, Expense, and Net Savings metrics for the selected window without transfer/debt distortion.
- **User Workflow:** User taps `Today | Week | Month | Year` pill on `SCR-007` -> KPI cards update instantly from local SQLite.
- **PRD / Functional Req:** `PR-005` / `FR-HOM-002`
- **Screens & UI Components:** `SCR-007` / `SegmentedControl`, `MetricCard`, `FxConversionBanner`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-004`, `BR-FIN-005`, `BR-FIN-013`, `BR-FIN-019`
- **DB Entities:** `transactions`, `app_settings` (`week_starts_on`, `default_analysis_period`)
- **Repository Responsibilities:** `TransactionQueryRepository.getPeriodCashflowTotals(startDate, endDate)` grouped by `currency_code` filtering `tx_type IN ('EXPENSE','INCOME','REFUND')`.
- **Service/Use-Case Responsibilities:** `GetPeriodCashflowUseCase` resolves local calendar bounds (`week_starts_on` & `first_day_of_month`), nets refunds out of Expense (`BR-FIN-013`), computes `Net = Income - Expense` (via `OD-016` when mixed currencies).
- **State Management:** Local selected period pill initialized from `app_settings`; refreshes on `focusTick`.
- **Navigation Integration:** Inline within `SCR-007`.
- **Validation Rules:** Inclusive local `YYYY-MM-DD` bounds; `0` toasts on pill tap.
- **Error Handling:** Inline `StateBanner` on query failure; zero-state `$0` values when no tx exist.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Parameterized SQL bindings only.
- **Test Scenarios & AC:** `TC-HOM-002`, `TC-CUR-001` / `AC-HOM-002`
- **Dependencies:** `FEAT-03-01..03`, `FEAT-12-02`, `FEAT-05-05` (`OD-016`)
- **Implementation Tasks:** `TSK-0202-01..04`
- **Completion Definition:** Switching periods updates Income/Expense/Net accurately excluding transfers/debts/adjustments.

### `FEAT-02-03` — Quick Actions & `+` FAB
- **Feature ID & Name:** `FEAT-02-03` — Quick Actions & `+` FAB *(Phase: `PHASE-03` · Layers: `App` · Status: **`COMPLETED` [`PHASE-03` Verified]**)*
- **Business Objective:** Minimize taps from launch to logging Expense, Income, or Transfer.
- **User Workflow:** Tap `Add Expense`, `Add Income`, `Transfer`, or global `+` FAB -> opens `SCR-010` with `initialType` pre-selected.
- **PRD / Functional Req:** `PR-005` / `FR-HOM-002`
- **Screens & UI Components:** `SCR-007` -> `SCR-010` / `AppButton`, `FloatingActionButton`, `AppIcon`
- **Business Rules:** `BR-FIN-001`–`003` *(downstream)*
- **DB Entities:** `accounts` (read-only count check before Transfer / Expense prompt)
- **Repository Responsibilities:** None directly (uses account count flag from Home summary).
- **Service/Use-Case Responsibilities:** Guard navigation if `activeAccountsCount === 0` (inline prompt to `SCR-017 Add Account`).
- **State Management:** Stateless route param dispatch.
- **Navigation Integration:** Pushes `AddEditTransaction` (`SCR-010`) onto `RootNavigator` stack.
- **Validation Rules:** Valid `initialType: 'EXPENSE' | 'INCOME' | 'TRANSFER'`.
- **Error Handling:** Graceful prompt if zero accounts exist instead of broken empty picker.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Respects `isLocked` App Lock modal priority (`BottomSheetPortal` / stack gated).
- **Test Scenarios & AC:** `TC-HOM-003` / `AC-TRN-001`
- **Dependencies:** `FEAT-03-01..03`, `FEAT-05-01`
- **Implementation Tasks:** `TSK-0203-01..03`
- **Completion Definition:** All 3 quick actions and FAB navigate with correct `initialType` and pass `TC-HOM-003`.

### `FEAT-02-04` — Accounts Strip, Budgets Snapshot & Recent Transactions
- **Feature ID & Name:** `FEAT-02-04` — Accounts Strip, Budgets Snapshot & Recent Transactions *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified]**)*
- **Business Objective:** Surface active accounts, budget health, debt summary, and last 5 transactions on `Home` with clean drilldowns.
- **User Workflow:** Scroll Home -> inspect `AccountCard` strip (`View All` -> `SCR-015`), top `BudgetProgressCard`s (`View All` -> `SCR-018`), Debt mini card (`SCR-026`), and Recent 5 `TransactionRow`s (`View All` -> Tab 2 `Transactions`).
- **PRD / Functional Req:** `PR-005` / `FR-HOM-002`
- **Screens & UI Components:** `SCR-007` / `SectionHeader`, `AccountCard`, `BudgetProgressCard`, `TransactionRow`, `EmptyState`
- **Business Rules:** `BR-FIN-010` (exclude archived zero-balance accounts from strip), `BR-FIN-001`–`005`
- **DB Entities:** `accounts`, `transactions`, `budgets`, `debts`
- **Repository Responsibilities:** Top N dashboard queries with `deleted_at_utc IS NULL`.
- **Service/Use-Case Responsibilities:** `GetHomeSnapshotUseCase` returns batched snapshot in single parallel query pass; renders immediately without `LoadingSkeleton`.
- **State Management:** Refreshes automatically on screen `focus` + `useSessionStore.focusTick`.
- **Navigation Integration:** Dispatches Tab switch (`Transactions`) vs Stack push (`SCR-011`, `SCR-015`, `SCR-016`, `SCR-018`, `SCR-019`, `SCR-026`, `SCR-036` bell).
- **Validation Rules:** Excludes soft-deleted rows.
- **Error Handling:** First-run onboarding `EmptyState` prompts when empty; inline `StateBanner` on DB error.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Respects `hideBalances` masking across account cards & transaction rows.
- **Test Scenarios & AC:** `TC-HOM-004` / `AC-HOM-002`
- **Dependencies:** `FEAT-05-01`, `FEAT-03-01..03` *(progressive attachment for `FEAT-06-01` & `FEAT-09-02`)*
- **Implementation Tasks:** `TSK-0204-01..05`
- **Completion Definition:** Immediate refresh after any CRUD mutation and clean navigation across all `View All` links.

---

## Module 03 — Transactions

### `FEAT-03-01` — Expense Recording
- **Feature ID & Name:** `FEAT-03-01` — Expense Recording *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified; `PHASE-04` FX Enhanced]**)*
- **Business Objective:** Capture expenses from Bank, Wallet, or Credit Card with category, subcategory, tags, contact, attachment, and note atomically.
- **User Workflow:** Open `SCR-010` (`Expense`) -> type amount -> pick Category/Subcategory -> pick Account -> adjust Date/Time -> add optional Tags/Contact/Attachment/Note -> `Save Expense` -> updates DB & `goBack()`.
- **PRD / Functional Req:** `PR-006`, `PR-008` / `FR-TRN-001`
- **Screens & UI Components:** `SCR-010` / `AmountInput`, `CategorySelectorSheet`, `AccountSelectorField`, `DatePickerField`, `TimePickerField`, `TagSelectorSheet`, `AppInput`, `AppButton`, `FxConversionBanner`
- **Business Rules:** `BR-FIN-002`, `BR-FIN-011`, `BR-FIN-010`, `BR-FIN-019` (`OD-016` if foreign currency)
- **DB Entities:** `transactions`, `accounts`, `transaction_tags`, `attachments`
- **Repository Responsibilities:** `TransactionRepository.insert`, `AccountRepository.adjustBalanceOrOutstanding`, `TagRepository.linkTags`, `AttachmentRepository.insert`.
- **Service/Use-Case Responsibilities:** `CreateExpenseUseCase` validates rules -> wraps insert + balance/card update + threshold alert check (`FEAT-06-02` hook) in `TransactionManager.runInTransaction`.
- **State Management:** Form state via `OD-007` decision; increments `useSessionStore.focusTick` on save.
- **Navigation Integration:** Returns via `goBack()` cleanly with zero routine save toast.
- **Validation Rules:** `amount_minor > 0` safe integer; active non-archived account & `EXPENSE` category; title `<= 200` chars.
- **Error Handling:** Inline field errors beneath invalid inputs; inline `StateBanner` + clean rollback + staged attachment cleanup on failure.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Parameterized SQL; attachment `<= 15 MiB` allowlisted MIME.
- **Test Scenarios & AC:** `TC-TRN-001`, `TC-FIN-001`, `TC-FIN-003` / `AC-TRN-001`
- **Dependencies:** `FEAT-05-01`, `FEAT-05-02`, `FEAT-07-01`, `FEAT-08-01`
- **Implementation Tasks:** `TSK-0301-01..07`
- **Completion Definition:** Bank expense decrements balance, CC expense increments `outstanding_minor`, zero float drift, atomic rollback verified.

### `FEAT-03-02` — Income Recording
- **Feature ID & Name:** `FEAT-03-02` — Income Recording *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified; `PHASE-04` FX Enhanced]**)*
- **Business Objective:** Log salary, freelance, interest, or cashback inflows into Bank, Wallet, or Credit Card statement credits accurately.
- **User Workflow:** Open `SCR-010` (`Income`) -> enter amount -> pick `INCOME` Category -> pick destination Account -> Save.
- **PRD / Functional Req:** `PR-006` / `FR-TRN-002`
- **Screens & UI Components:** `SCR-010` / `AmountInput`, `CategorySelectorSheet`, `AccountSelectorField`, `DatePickerField`, `TimePickerField`, `AppButton`
- **Business Rules:** `BR-FIN-011`, `BR-FIN-019` (`OD-016`)
- **DB Entities:** `transactions`, `accounts`, `transaction_tags`, `attachments`
- **Repository Responsibilities:** Shared ledger insert + `BANK`/`WALLET` `+= amount` or `CREDIT_CARD` `outstanding_minor -= amount`.
- **Service/Use-Case Responsibilities:** `CreateIncomeUseCase` inside `TransactionManager`.
- **State Management:** Form state (`OD-007`) + `focusTick` bump.
- **Navigation Integration:** Pushes onto Root Stack; `goBack()` on commit.
- **Validation Rules:** `amount_minor > 0`; active `INCOME` category (`parent`/`child` type validated).
- **Error Handling:** Inline validation errors + atomic rollback on DB failure.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero float arithmetic; parameterized SQL.
- **Test Scenarios & AC:** `TC-TRN-002` / `AC-TRN-002`
- **Dependencies:** `FEAT-05-01`, `FEAT-07-01`, `FEAT-08-01`
- **Implementation Tasks:** `TSK-0302-01..05`
- **Completion Definition:** Income updates account balance & Calendar green activity state without touching Expense totals.

### `FEAT-03-03` — Inter-Account Transfer & Credit Card Bill Pay
- **Feature ID & Name:** `FEAT-03-03` — Inter-Account Transfer & Credit Card Bill Pay *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified; `PHASE-04` Cross-Currency Enhanced]**)*
- **Business Objective:** Move liquidity between user accounts or pay credit card bills atomically without creating duplicate income or expenses.
- **User Workflow:** Open `SCR-010` (`Transfer` or `Pay Now` from `SCR-016`) -> select `From` & `To` accounts -> enter amount (or dual FX amounts once `OD-016` resolves) -> confirm cash-advance or card-overpayment modal if triggered -> Save.
- **PRD / Functional Req:** `PR-006`, `PR-007`, `PR-008` / `FR-TRN-003`, `FR-ACC-002`
- **Screens & UI Components:** `SCR-010`, `SCR-016` / `AccountSelectorField`, `AmountInput`, `FxConversionBanner`, `ConfirmationModal`, `AppButton`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-003`, `BR-FIN-016`, `BR-FIN-019` (`OD-016`)
- **DB Entities:** `transactions`, `accounts`, `transaction_tags`
- **Repository Responsibilities:** Single `TRANSFER` row + atomic source/destination updates (`AccountRepository`).
- **Service/Use-Case Responsibilities:** `CreateTransferUseCase` enforces `from !== to`, cash-advance check (`BR-FIN-016`), card overpayment confirm (`BR-FIN-003`), and `OD-016` cross-currency policy when currencies differ.
- **State Management:** Form state (`OD-007`) + `focusTick` bump.
- **Navigation Integration:** Returns to caller (`SCR-007`, `SCR-008`, or `SCR-016`).
- **Validation Rules:** `fromAccountId !== toAccountId`, `amount_minor > 0`, `DB CHECK` parity.
- **Error Handling:** Step-2 failure triggers full SQLite `ROLLBACK` (`TC-FIN-011`); cross-currency transfer disabled/guided per `OD-016`.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Atomic single-transaction guard.
- **Test Scenarios & AC:** `TC-TRN-003`, `TC-FIN-002`, `TC-FIN-003`, `TC-FIN-011`, `TC-FIN-012` / `AC-TRN-003`
- **Dependencies:** `FEAT-05-01`, `FEAT-05-02`, `OD-016` *(cross-currency)*
- **Implementation Tasks:** `TSK-0303-01..06`
- **Completion Definition:** Both accounts update atomically; Income/Expense/Budgets remain unchanged; rollback vector `TC-FIN-011` passes.

### `FEAT-03-04` — Split Expense
- **Feature ID & Name:** `FEAT-03-04` — Split Expense *(Phase: `PHASE-05` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [Awaiting `PHASE-05` auth; Upstream `PHASE-03` & `PHASE-04` COMPLETE; `OD-007`, `OD-016` Approved]**)*
- **Business Objective:** Divide one purchase receipt across 2+ expense categories accurately for budgets and analytics while debiting the payment account once.
- **User Workflow:** Toggle `Split across categories` in `SCR-010` -> add `>=2` category rows in `SplitExpenseEditor` until `Remaining = 0` -> Save.
- **PRD / Functional Req:** `PR-006` / `FR-TRN-004`
- **Screens & UI Components:** `SCR-010`, `SCR-011` / `SplitExpenseEditor`, `AmountInput`, `CategorySelectorSheet`, `AppSwitch`
- **Business Rules:** `BR-FIN-014`
- **DB Entities:** `transactions` (`is_split = 1`), `transaction_splits`, `accounts`
- **Repository Responsibilities:** `TransactionSplitRepository.replaceSplits(txId, splits)` inside parent `TransactionManager` block.
- **Service/Use-Case Responsibilities:** `CreateSplitExpenseUseCase` validates `splits.length >= 2`, `split.amount_minor > 0`, `SUM(splits) === parent.amount_minor`; debits account once.
- **State Management:** Dynamic split array state + live remaining/over-allocated delta calculation.
- **Navigation Integration:** Inline within `SCR-010`; split breakdown displayed cleanly on `SCR-011`.
- **Validation Rules:** Blocks save whenever sum diff `!== 0`.
- **Error Handling:** Inline summary delta error (`"Split amounts must equal total"`).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** `BigInt`/safe-integer sum check prevents overflow.
- **Test Scenarios & AC:** `TC-TRN-004`, `TC-FIN-004` / `AC-TRN-004`
- **Dependencies:** `FEAT-03-01`, `FEAT-03-05`, `FEAT-07-01`
- **Implementation Tasks:** `TSK-0304-01..05`
- **Completion Definition:** Multi-category split writes parent + child rows atomically and budget/report queries read `transaction_splits`.

### `FEAT-03-05` — Transaction Details, Edit, Duplicate & Delete
- **Feature ID & Name:** `FEAT-03-05` — Transaction Details, Edit, Duplicate & Delete *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified; `PHASE-04` FX Enhanced]**)*
- **Business Objective:** Inspect full audit metadata, duplicate entries quickly, or safely edit/soft-delete with exact balance & budget reversal.
- **User Workflow:** Tap `TransactionRow` -> `SCR-011` renders immediately -> tap `Duplicate` (`SCR-010` draft), `Edit` (`SCR-010` edit), or `Delete` (`ConfirmationModal` showing exact balance reversal -> soft-delete + optional `UndoSnackbar` on ledger list).
- **PRD / Functional Req:** `PR-006`, `PR-008` / `FR-TRN-005`
- **Screens & UI Components:** `SCR-011`, `SCR-010`, `SCR-008` / `MetricCard`, `KeyValueRow`, `StatusPill`, `ConfirmationModal`, `UndoSnackbar`, `StateBanner`, `AppButton`
- **Business Rules:** `BR-FIN-009`, `BR-FIN-015`, `BR-FIN-013`, `BR-FIN-019 §6` (`OD-016`)
- **DB Entities:** `transactions`, `transaction_splits`, `transaction_tags`, `attachments`, `accounts`
- **Repository Responsibilities:** `TransactionRepository.getByIdWithDetails`, `softDelete`, `updateAndReplaceChildren`, `undoSoftDelete`.
- **Service/Use-Case Responsibilities:** `TransactionReversalPolicy` computes exact inverse account deltas (`BR-FIN-009`), blocks direct mutation of `DEBT_*` rows (`BR-FIN-015`), guards parent Expenses with active child `REFUND`s (`BR-FIN-013`), preserves original FX snapshot (`OD-016`).
- **State Management:** Increments `focusTick`; triggers optional `UndoSnackbar` payload for soft-delete reversal.
- **Navigation Integration:** Pushes `SCR-011`; `Edit`/`Duplicate` pushes `SCR-010`; `Delete` calls `goBack()`.
- **Validation Rules:** Cannot mutate already-deleted tx; edit re-runs create validation.
- **Error Handling:** Missing row renders inline `StateBanner`; rollback guarantees zero partial reversal.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Debt ledger guard enforces referential accounting integrity.
- **Test Scenarios & AC:** `TC-TRN-005`, `TC-FIN-005`, `TC-FIN-012` / `AC-TRN-005`
- **Dependencies:** `FEAT-03-01..03`
- **Implementation Tasks:** `TSK-0305-01..07`
- **Completion Definition:** Edit changing amount + category + account + Soft-Delete + Undo all reconcile to 0 paise/cents discrepancy.

### `FEAT-03-06` — Partial & Full Expense Refunds
- **Feature ID & Name:** `FEAT-03-06` — Partial & Full Expense Refunds *(Phase: `PHASE-05` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [Awaiting `PHASE-05` auth; Upstream `PHASE-03` & `PHASE-04` COMPLETE; `OD-007`, `OD-016` Approved]**)*
- **Business Objective:** Link merchant refunds directly to the original expense so net category spend, budgets, and card balances stay accurate without inflating income.
- **User Workflow:** On Expense `SCR-011` -> tap `... -> Record Refund` -> enter `<= refundable_remaining`, account, date -> confirm -> returns & updates detail view.
- **PRD / Functional Req:** `PR-006`, `PR-008` / `FR-TRN-006`
- **Screens & UI Components:** `SCR-011` (`RecordRefundSheet`) / `BottomSheetModal`, `AmountInput`, `AccountSelectorField`, `StateBanner`
- **Business Rules:** `BR-FIN-013`, `BR-FIN-019 §6` (`OD-016`)
- **DB Entities:** `transactions` (`tx_type='REFUND'`, `parent_transaction_id`), `accounts`
- **Repository Responsibilities:** Sum sibling active refunds per `parent_transaction_id`; insert `REFUND` + credit account / decrement card `outstanding_minor`.
- **Service/Use-Case Responsibilities:** `CreateExpenseRefundUseCase` asserts `refund_amount <= parent.amount - prior_refunds`; uses parent's original FX snapshot under `OD-016`.
- **State Management:** Local sheet state + `focusTick` bump.
- **Navigation Integration:** Modal bottom sheet over `SCR-011`.
- **Validation Rules:** `0 < refund_minor <= remaining_refundable_minor`.
- **Error Handling:** Over-refund rejected inline displaying exact remaining refundable amount (`TC-FIN-006`).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Integer overflow & parent status guards.
- **Test Scenarios & AC:** `TC-TRN-006`, `TC-FIN-006` / `AC-TRN-006`
- **Dependencies:** `FEAT-03-01`, `FEAT-03-05`, `FEAT-05-05` (`OD-016`)
- **Implementation Tasks:** `TSK-0306-01..05`
- **Completion Definition:** Partial refund reduces card outstanding and net category/budget spend while keeping gross Income = 0.

### `FEAT-03-07` — Ledger Views (`All/Expense/Income/Transfer`, `Day/Calendar/Custom`)
- **Feature ID & Name:** `FEAT-03-07` — Ledger Views (`All/Expense/Income/Transfer`, `Day/Calendar/Custom`) *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified; `PHASE-04` FX Enhanced]**)*
- **Business Objective:** Browse date-grouped transactions cleanly across type tabs and period modes with zero skeleton delays.
- **User Workflow:** Open Tab 2 `Transactions` (`SCR-008`) -> toggle `All|Expense|Income|Transfer`, switch `Day|Calendar|Custom` or `< Month >` -> scroll grouped `SectionList` -> tap row for `SCR-011`.
- **PRD / Functional Req:** `PR-004`, `PR-006` / `FR-TRN-007`
- **Screens & UI Components:** `SCR-008`, `SCR-014` / `SegmentedControl`, `MetricCard`, `TransactionRow`, `EmptyState`, `FloatingActionButton`, `UndoSnackbar`
- **Business Rules:** `BR-FIN-001` (transfers displayed in `All`/`Transfer`, excluded from Income/Expense KPIs), `BR-FIN-019`
- **DB Entities:** `transactions`, `categories`, `accounts`, `transaction_tags`
- **Repository Responsibilities:** Indexed range query (`idx_tx_active_date`) + sectioned grouping + KPI aggregation SQL.
- **Service/Use-Case Responsibilities:** `QueryLedgerUseCase` enforces `deleted_at_utc IS NULL`, sorts `tx_date DESC, tx_time DESC`, formats date headers cleanly.
- **State Management:** Ephemeral tab/view/period state synced with `app_settings.default_tx_view`; refreshes via `focusTick`.
- **Navigation Integration:** Tab 2 root (`SCR-008`); dispatches `SCR-010`, `SCR-011`, `SCR-012`, `SCR-013`, `SCR-014`.
- **Validation Rules:** `from_date <= to_date` on Custom Date View (`SCR-014`).
- **Error Handling:** Immediate empty state (`"No transactions yet"`); inline `StateBanner` on DB error (zero `LoadingSkeleton` or tab-switch toasts).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** `hideBalances` support on rows & KPI strip; parameterized SQL.
- **Test Scenarios & AC:** `TC-TRN-007`, `TC-PERF-001` (`<=100ms` @ `10k` rows) / `AC-TRN-007`
- **Dependencies:** `FEAT-03-01..03`, `FEAT-12-02`
- **Implementation Tasks:** `TSK-0307-01..06`
- **Completion Definition:** All view modes & KPI exclusions verified at `<=100ms` on 10,000-row benchmark.

---

## Module 04 — Scheduled Transactions

### `FEAT-04-01` — Recurring Rule CRUD, Pause/Resume & Skip
- **Feature ID & Name:** `FEAT-04-01` — Recurring Rule CRUD, Pause/Resume & Skip *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-03-01..03`, `OD-007`, `OD-008`]**)*
- **Business Objective:** Create, inspect, pause/resume, and skip recurring rules for rent, salary, bills, or reminders.
- **User Workflow:** Open `More -> Scheduled Transactions` (`SCR-024`) -> tap `+` (`SCR-025`) -> set Type, Amount, Account(s), Category, Cadence, Mode (`AUTO_POST`/`REMINDER_ONLY`) -> Save -> manage via Detail Sheet (`Pause/Resume/Skip/Delete`).
- **PRD / Functional Req:** `PR-011` / `FR-SCH-001`
- **Screens & UI Components:** `SCR-024`, `SCR-025`, `SCR-011` (`Add to Schedule`) / `ListCard`, `SegmentedControl`, `AppInput`, `AmountInput`, `SelectDropdown`, `DatePickerField`, `AppSwitch`, `StatusPill`, `ConfirmationModal`
- **Business Rules:** `BR-FIN-001`–`003` (inherited on execution)
- **DB Entities:** `scheduled_transactions`, `transactions` (history tab)
- **Repository Responsibilities:** `ScheduledTransactionRepository` CRUD + `setStatus`, `advanceNextDueDate`.
- **Service/Use-Case Responsibilities:** `RecurrencePolicy.computeNextDueDate(rule, fromDate)` (handles month-end clamping e.g. Jan 31 -> Feb 28/29 cleanly); validates archived account reassignment on resume.
- **State Management:** Form state (`OD-007`) + refreshes OS reminders (`FEAT-13-02` hook).
- **Navigation Integration:** Push stack `SCR-024 -> SCR-025` + detail `BottomSheetModal`.
- **Validation Rules:** `amount_minor > 0`, `interval_count >= 1`, `end_date >= start_date`, active account/category.
- **Error Handling:** Prompts reassignment inline if resuming a rule tied to an archived account/category.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero secrets; parameterized SQL.
- **Test Scenarios & AC:** `TC-SCH-001` / `AC-SCH-001`
- **Dependencies:** `FEAT-03-01..03`, `FEAT-05-01`, `FEAT-07-01`
- **Implementation Tasks:** `TSK-0401-01..06`
- **Completion Definition:** All 5 cadences (`DAILY..CUSTOM`), Pause, Resume, and Skip compute accurate `next_due_date` without double-stepping.

### `FEAT-04-02` — Idempotent Auto-Post Scheduler
- **Feature ID & Name:** `FEAT-04-02` — Idempotent Auto-Post Scheduler *(Phase: `PHASE-06` · Layers: `Domain, Data, App` · Status: **`BLOCKED` [`FEAT-04-01`, `OD-006`, `OD-015`]**)*
- **Business Objective:** Automatically post due `AUTO_POST` occurrences on launch/foreground without ever double-posting or blocking indefinitely on stale rules.
- **User Workflow:** App opens or resumes to foreground -> scheduler evaluates due rules (`next_due_date <= today`) silently up to catch-up threshold (`OD-015`) -> creates real ledger transactions + inbox notices.
- **PRD / Functional Req:** `PR-011` / `FR-SCH-002`
- **Screens & UI Components:** `SCR-024`, `SCR-007` (Catch-up Modal if `>12` overdue under `OD-015` rec) / `ConfirmationModal`, `StateBanner`
- **Business Rules:** `BR-FIN-001`–`003`, `OD-015`
- **DB Entities:** `scheduled_transactions`, `transactions` (`ux_tx_scheduled_occurrence`), `accounts`, `notifications`
- **Repository Responsibilities:** Check/insert with partial unique `(scheduled_transaction_id, occurrence_date)` inside serialized `TransactionManager`.
- **Service/Use-Case Responsibilities:** `ProcessDueSchedulesUseCase` (reuses `CreateExpense/Income/Transfer` inner DB steps, updates `next_due_date` or `status='COMPLETED'` past `end_date`, enforces `OD-015` catch-up guard).
- **State Management:** Runs post-unlock in `DatabaseProvider` / `AppState` foreground listener; bumps `focusTick` if >=1 occurrence posted.
- **Navigation Integration:** Optional modal when `>12` overdue occurrences require confirmation (`OD-015`).
- **Validation Rules:** Unique `(scheduled_transaction_id, occurrence_date)` enforced both in code and SQLite index.
- **Error Handling:** Archived target skips auto-post, pauses rule, and emits an in-app notification (`"Schedule paused — account archived"`).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Runs strictly after App Lock unlock or safely via background-unlocked DB container without leaking amounts on locked UI.
- **Test Scenarios & AC:** `TC-SCH-002` / `AC-SCH-002`
- **Dependencies:** `FEAT-04-01` (`OD-015`)
- **Implementation Tasks:** `TSK-0402-01..05`
- **Completion Definition:** Concurrent double-invocation posts exactly once (`TC-SCH-002`); catch-up guard passes tests.

---

## Module 05 — Accounts & Cards

### `FEAT-05-01` — Bank & Wallet Accounts CRUD + Archiving
- **Feature ID & Name:** `FEAT-05-01` — Bank & Wallet Accounts CRUD + Archiving *(Phase: `PHASE-02` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-02` Verified; `PHASE-04` Currency Picker Enhanced]**)*
- **Business Objective:** Create, organize, edit, and safely archive Bank Accounts and Cash/Digital Wallets with exact opening and running balances.
- **User Workflow:** Open `More -> Accounts & Cards` (`SCR-015`) -> tap `+` (`SCR-017`) -> select Bank/Wallet, Name, Currency, Opening Balance -> Save; inspect ledger in `SCR-016`; archive when retired.
- **PRD / Functional Req:** `PR-007`, `PR-026` / `FR-ACC-001`
- **Screens & UI Components:** `SCR-015`, `SCR-016`, `SCR-017` / `AccountCard`, `ListCard`, `SegmentedControl`, `AppInput`, `AmountInput`, `CurrencyPickerSheet`, `ConfirmationModal`, `AppButton`
- **Business Rules:** `BR-FIN-010`, `BR-FIN-012`, `BR-FIN-019`
- **DB Entities:** `accounts`, `transactions` (referenced history)
- **Repository Responsibilities:** `AccountRepository` CRUD, case-insensitive active uniqueness check, reference count check, archive/unarchive.
- **Service/Use-Case Responsibilities:** `ManageAccountsUseCase`: locks `accountType` on edit, locks `currencyCode` once transactions exist, blocks hard delete when linked tx exist, warns on non-zero archive.
- **State Management:** Form state (`OD-007`) + `focusTick` bump.
- **Navigation Integration:** `SCR-015 <-> SCR-016 <-> SCR-017`.
- **Validation Rules:** Trimmed name 1–50 chars unique among active accounts; `opening_balance_minor >= 0`.
- **Error Handling:** Inline duplicate-name error; confirmation dialog when archiving non-zero balance.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero float storage; `hideBalances` masking respected.
- **Test Scenarios & AC:** `TC-ACC-001`, `TC-FIN-010` / `AC-ACC-001`
- **Dependencies:** `FEAT-01-01`
- **Implementation Tasks:** `TSK-0501-01..06`
- **Completion Definition:** Accounts CRUD + archive preserve all historical transactions and exclude archived accounts from creation pickers.

### `FEAT-05-02` — Credit Card Management & Pay Now
- **Feature ID & Name:** `FEAT-05-02` — Credit Card Management & Pay Now *(Phase: `PHASE-02` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-02` Verified]**)*
- **Business Objective:** Track card credit limit, billing statement/due days, current `outstanding_minor`, available credit, and one-tap bill settlement.
- **User Workflow:** Add Credit Card in `SCR-017` -> view utilization & billing cycle in `SCR-015`/`SCR-016` -> tap `Pay Now` -> opens `SCR-010` Transfer pre-filled `toAccount = Card, amount = outstanding_minor`.
- **PRD / Functional Req:** `PR-007`, `PR-008` / `FR-ACC-002`
- **Screens & UI Components:** `SCR-015`, `SCR-016`, `SCR-017`, `SCR-010` / `AccountCard`, `MetricCard`, `ProgressBar` (utilization bar), `AppButton`
- **Business Rules:** `BR-FIN-002`, `BR-FIN-003`, `BR-FIN-016`
- **DB Entities:** `accounts` (`account_type='CREDIT_CARD'`), `transactions`
- **Repository Responsibilities:** Stores `credit_limit_minor`, `outstanding_minor`, `statement_day`, `due_day` with `current_balance_minor = 0`.
- **Service/Use-Case Responsibilities:** Computes `availableCredit = MAX(0, creditLimit - outstanding)`, `utilizationPct = roundHalfUpBigInt`, builds Pay Now transfer pre-fill params.
- **State Management:** Local card form & detail state; synced via `focusTick`.
- **Navigation Integration:** `SCR-016 Pay Now -> SCR-010` (`initialType='TRANSFER', presetToAccountId=card.id`).
- **Validation Rules:** `credit_limit_minor > 0`; `opening_outstanding_minor >= 0`; `statement_day`/`due_day` in `1..31`.
- **Error Handling:** Non-blocking over-limit warning badge (`outstanding > limit`); overpayment confirmation in `FEAT-03-03`.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Card numbers strictly limited to optional `last_4_digits` (never full PAN/CVV!).
- **Test Scenarios & AC:** `TC-ACC-002`, `TC-FIN-003` / `AC-ACC-002`
- **Dependencies:** `FEAT-05-01`, `FEAT-03-03` (for Pay Now commit)
- **Implementation Tasks:** `TSK-0502-01..05`
- **Completion Definition:** Card outstanding increments on spend, decreases on Transfer repayment without duplicate expense, available credit matches exact formula.

### `FEAT-05-03` — Account Balance Adjustment
- **Feature ID & Name:** `FEAT-05-03` — Account Balance Adjustment *(Phase: `PHASE-05` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [Awaiting `PHASE-05` auth; Upstream `PHASE-02`–`04` COMPLETE; `OD-007` Approved]**)*
- **Business Objective:** Reconcile real-world bank/cash/card statement balances cleanly with an auditable `ADJUSTMENT` record that never distorts Income/Expense reports.
- **User Workflow:** Open `SCR-016` -> tap `Adjust Balance` -> enter actual `Target Balance` + optional note -> preview live signed delta -> Confirm.
- **PRD / Functional Req:** `PR-007` / `FR-ACC-003`
- **Screens & UI Components:** `SCR-016` (`BalanceAdjustmentSheet`) / `BottomSheetModal`, `AmountInput`, `AppInput`, `KeyValueRow`, `AppButton`
- **Business Rules:** `BR-FIN-012`, `BR-FIN-009`
- **DB Entities:** `accounts`, `transactions` (`tx_type='ADJUSTMENT'`, `signed_delta_minor`)
- **Repository Responsibilities:** Atomic insert `ADJUSTMENT` tx + update `current_balance_minor` (or `outstanding_minor`).
- **Service/Use-Case Responsibilities:** `ReconcileAccountBalanceUseCase` computes `delta = target - current`, rejects `delta === 0`, leaves `opening_balance_minor` untouched.
- **State Management:** Sheet local state + `focusTick` refresh.
- **Navigation Integration:** Modal bottom sheet over `SCR-016`.
- **Validation Rules:** `target_balance_minor !== current_balance_minor`.
- **Error Handling:** Inline error `"Target balance already matches current balance."` on zero delta.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Full auditability; adjustments appear cleanly labeled in ledger & can be reversed if deleted (`BR-FIN-009`).
- **Test Scenarios & AC:** `TC-ACC-003`, `TC-FIN-009` / `AC-ACC-003`
- **Dependencies:** `FEAT-05-01`, `FEAT-05-02`
- **Implementation Tasks:** `TSK-0503-01..04`
- **Completion Definition:** Adjustment reconciles balance, leaves `opening_balance_minor` unchanged, and stays excluded from Expense/Income totals.

### `FEAT-05-05` — Multi-Currency Accounts & Reporting Currency (`FX Engine`)
- **Feature ID & Name:** `FEAT-05-05` — Multi-Currency Accounts & Reporting Currency *(Phase: `PHASE-04` · Layers: `App, Domain, Data, Platform [Optional Refresh]` · Status: **`COMPLETED` [`TSK-0505-01..03`, `MIG-002` v2, `OD-016` Opt B + 4 FX Contracts Verified 2026-12-10]**)*
- **Business Objective:** Support accounts and transactions in multiple ISO-4217 currencies while computing consolidated Home, Analysis, and Net Worth totals safely in the selected reporting currency.
- **User Workflow:** Select `Reporting Currency` (`SCR-003`/`SCR-041`), assign per-account currency (`SCR-017`), enter transaction currency & optional manual FX rate/override (`SCR-010`, `SCR-011`, `FxRateDetailSheet`), trigger optional manual rate cache refresh, and inspect converted totals + per-currency subtotals (`SCR-007`, `SCR-030`, `SCR-032`).
- **PRD / Functional Req:** `PR-026`, `PR-002` / `FR-CUR-001`
- **Screens & UI Components:** `SCR-003`, `SCR-007`, `SCR-008`, `SCR-010`, `SCR-011`, `SCR-015`–`017`, `SCR-030`–`032`, `SCR-041` / `CurrencyPickerSheet`, `FxConversionBanner`, `FxRateDetailSheet`, `StateBanner`
- **Business Rules:** `BR-FIN-019`, `BR-FIN-011`, `OD-011`, `OD-012`, `OD-016` (Approved Option B)
- **DB Entities:** `accounts`, `transactions`, `app_settings` + **`MIG-002` (`fx_rates`, immutable tx-date FX snapshots, dual cross-currency transfer amounts)**
- **Repository Responsibilities:** Persist currency metadata, store & lookup separate **transaction-date FX snapshots** vs **current valuation rates** (`fx_rates` with effective date, retrieval timestamp & source metadata), group ledger/balance queries by `currency_code` (never cross-currency `SUM(amount_minor)` in SQL!).
- **Service/Use-Case Responsibilities:** `FxConversionService` (`OD-016` Option B): fixed-point `BigInt` half-up conversion (`0/2/3`-decimal ISO-4217 precision), dual-amount cross-currency transfers (`from_amount_minor` + `to_amount_minor`), original-snapshot locking for edits/refunds/reversals, manual entry/override, optional user-triggered refresh, and explicit missing-rate fallback. *(Exact refresh frequency, multi-rate precedence & unavailable-rate UX precedence finalized as pre-coding specs before `PHASE-04` coding.)*
- **State Management:** `useSessionStore.reportingCurrency` triggers view-model recalculation cleanly without mutating stored DB integers or historical snapshots.
- **Navigation Integration:** `CurrencyPickerSheet` & `FxRateDetailSheet` accessible across Account/Transaction/Settings/Home/Analysis.
- **Validation Rules:** Valid ISO-4217 code, currency minor-unit precision (`0/2/3`), `rate > 0`, never add mixed currencies directly.
- **Error Handling:** Missing current or historical FX rate transitions consolidated UI cleanly to per-currency breakdown + `"Conversion rate unavailable"` state (`StateBanner`/`FxConversionBanner`); never fabricates `1:1`.
- **Offline Behavior:** 100% offline ledger & conversion using persisted/manual FX snapshots; optional online refresh is strictly user-triggered and non-blocking.
- **Security Considerations:** Zero silent rate fabrication or float math (`NFR-REL-001`).
- **Test Scenarios & AC:** `TC-CUR-001`, `TC-CUR-002`, `TC-FIN-013`, `TC-FIN-014` / `AC-CUR-001`
- **Dependencies:** `FEAT-05-01..02`, `FEAT-03-01..03` (`OD-016` Approved Opt B)
- **Implementation Tasks:** `TSK-0505-01..03` *(Upstream: `PHASE-03`)*
- **Completion Definition:** Multi-currency accounts, separated historical vs current valuations, dual-amount transfers, missing-rate fallbacks, and rounding boundaries pass `TC-CUR-001`, `TC-CUR-002`, `TC-FIN-013`, and `TC-FIN-014`.

---

## Module 06 — Budgets

### `FEAT-06-01` — Overall & Category Budgets CRUD
- **Feature ID & Name:** `FEAT-06-01` — Overall & Category Budgets CRUD *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-03-04`, `03-06`, `07-01`, `05-05`, `OD-007`, `OD-013`, `OD-016`]**)*
- **Business Objective:** Create and track Overall or category-scoped spending budgets across Weekly/Monthly/Yearly/Custom windows.
- **User Workflow:** Open `More -> Budgets` (`SCR-018`) -> tap `+` (`SCR-020`) -> enter Name, Limit, Period, Scope (Overall or Category multi-select), Alert Thresholds -> Save -> inspect matching expenses in `SCR-019`.
- **PRD / Functional Req:** `PR-010` / `FR-BUD-001`
- **Screens & UI Components:** `SCR-018`, `SCR-019`, `SCR-020` / `GradientSurface`, `BudgetProgressCard`, `MetricCard`, `TransactionRow`, `EmptyState`, `ConfirmationModal`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-011`, `BR-FIN-013`, `BR-FIN-014`, `BR-FIN-019`, `OD-013`
- **DB Entities:** `budgets`, `budget_categories`, `transactions`, `transaction_splits`
- **Repository Responsibilities:** Dynamic SQL aggregating `EXPENSE` (`is_split=0`) + `transaction_splits` minus `REFUND` per `[period_start, period_end]` & category scope.
- **Service/Use-Case Responsibilities:** `BudgetUtilizationUseCase` (`roundHalfUpBigInt` percentage, color threshold `<75 / 75–89 / 90–99 / >=100`, overlap warning).
- **State Management:** Form state (`OD-007`) + refreshes reactively via `focusTick` whenever transactions mutate.
- **Navigation Integration:** `SCR-018 -> SCR-019 -> SCR-020`; tapping matching tx opens `SCR-011`.
- **Validation Rules:** `limit_minor > 0`, `end_date >= start_date`, non-empty name.
- **Error Handling:** Over-budget displays `"Exceeded by ₹X"` clearly without blocking expense creation.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Parameterized SQL; zero float percentages.
- **Test Scenarios & AC:** `TC-BUD-001`, `TC-FIN-004`, `TC-FIN-006` / `AC-BUD-001`
- **Dependencies:** `FEAT-03-04`, `FEAT-03-06`, `FEAT-07-01`, `FEAT-05-05`
- **Implementation Tasks:** `TSK-0601-01..06`
- **Completion Definition:** Overall & category budgets update accurately across regular, split, refunded, edited, and deleted expenses.

### `FEAT-06-02` — Budget Threshold Evaluation & Warnings
- **Feature ID & Name:** `FEAT-06-02` — Budget Threshold Evaluation & Warnings *(Phase: `PHASE-06` · Layers: `Domain, Data` · Status: **`BLOCKED` [`FEAT-06-01`, `OD-006`]**)*
- **Business Objective:** Detect 50%, 75%, 90%, and 100% budget crossings immediately upon expense posting/editing and emit deduplicated alerts cleanly.
- **User Workflow:** Automatic evaluation inside/right after expense save -> creates at most 1 notification per `(budget_id, period_key, threshold)` in `notifications` -> shows amber/red state on `BudgetProgressCard`.
- **PRD / Functional Req:** `PR-010`, `PR-019` / `FR-BUD-001`, `FR-NOT-001`
- **Screens & UI Components:** `SCR-018`, `SCR-019`, `SCR-007`, `SCR-036` / `BudgetProgressCard`, `StatusPill`
- **Business Rules:** `BR-FIN-011`
- **DB Entities:** `budgets`, `notifications` (`dedup_key UNIQUE`)
- **Repository Responsibilities:** Insert alert row with `INSERT OR IGNORE` on `dedup_key = "BUDGET:<id>:<period>:<pct>"`.
- **Service/Use-Case Responsibilities:** `EvaluateBudgetThresholdsUseCase` guards `limit_minor > 0`, checks highest crossed enabled threshold, calls `NotificationService` (`FEAT-13-01` & `FEAT-13-02` hook).
- **State Management:** Background domain trigger after expense commit.
- **Navigation Integration:** Tapping alert notification routes directly to `SCR-019`.
- **Validation Rules:** Guard division by zero (`limit_minor > 0`).
- **Error Handling:** Deleted/inactive budgets skipped cleanly without throwing into tx commit.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Notification body respects privacy preferences (`OD-008`).
- **Test Scenarios & AC:** `TC-BUD-002` / `AC-BUD-001`
- **Dependencies:** `FEAT-06-01`, `FEAT-13-01`
- **Implementation Tasks:** `TSK-0602-01..04`
- **Completion Definition:** Crossing 75%/90%/100% emits exact 1 alert per period key without duplicate spam on edits/views.

---

## Module 07 — Categories

### `FEAT-07-01` — Default Seed & Custom Category/Subcategory CRUD
- **Feature ID & Name:** `FEAT-07-01` — Default Seed & Custom Category/Subcategory CRUD *(Phase: `PHASE-02` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-02` Verified]**)*
- **Business Objective:** Provide a curated starter taxonomy plus customizable 2-level (`Category -> Subcategory`) icons and colors.
- **User Workflow:** Open `More -> Categories` (`SCR-021`) -> switch `Expense | Income` -> tap `+` (`SCR-022`) -> pick Parent (optional), Icon, Color, Name -> Save.
- **PRD / Functional Req:** `PR-009` / `FR-CAT-001`
- **Screens & UI Components:** `SCR-021`, `SCR-022` / `SegmentedControl`, `ListCard`, `AppInput`, `SelectDropdown`, `AppIcon`, `AppButton`
- **Business Rules:** `BR-FIN-010`
- **DB Entities:** `categories`
- **Repository Responsibilities:** Hierarchical query (`parent_id`), sort order, unique active constraint `(tx_type, COALESCE(parent_id,'ROOT'), lower(trim(name)))`.
- **Service/Use-Case Responsibilities:** `CategoryService` enforces max depth = 2 (subcategory cannot have children) and `child.tx_type === parent.tx_type`; seeds starter catalog atomically.
- **State Management:** Form state (`OD-007`) + `focusTick`.
- **Navigation Integration:** `SCR-021 <-> SCR-022`; `CategorySelectorSheet` consumes active categories.
- **Validation Rules:** Type parity with parent, unique active name, valid color hex & icon token.
- **Error Handling:** Inline error on duplicate active name or depth/type violation.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** System flags (`is_system`) handled safely.
- **Test Scenarios & AC:** `TC-CAT-001` / `AC-CAT-001`
- **Dependencies:** `FEAT-01-01`
- **Implementation Tasks:** `TSK-0701-01..05`
- **Completion Definition:** Seeding, parent/child creation, type-mismatch blocking, and picker tree display pass `TC-CAT-001`.

### `FEAT-07-02` — Safe Category Archiving
- **Feature ID & Name:** `FEAT-07-02` — Safe Category Archiving *(Phase: `PHASE-02` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-02` Verified]**)*
- **Business Objective:** Hide retired categories from new forms without breaking historical transactions, budgets, or reports (`BR-FIN-010`).
- **User Workflow:** Tap Archive on category (`SCR-021`) -> `ConfirmationModal` warns if linked to active schedules -> sets `is_archived = 1`; toggle `"Show Archived"` to inspect/unarchive.
- **PRD / Functional Req:** `PR-009` / `FR-CAT-001`
- **Screens & UI Components:** `SCR-021`, `SCR-012` / `ConfirmationModal`, `UndoSnackbar`, `StatusPill` (`(Archived)`)
- **Business Rules:** `BR-FIN-010`
- **DB Entities:** `categories`, `transactions`, `budgets`, `scheduled_transactions`
- **Repository Responsibilities:** Reference count probe (`transactions + splits + budgets + schedules`); hard-delete allowed ONLY when ref count = 0, otherwise soft-archive (`is_archived = 1`).
- **Service/Use-Case Responsibilities:** `ArchiveCategoryUseCase` preserves parent/subcategory intact on historical joins; alerts if active schedules reference it.
- **State Management:** Triggers `focusTick` + optional `UndoSnackbar`.
- **Navigation Integration:** In-place action on `SCR-021`; historical filter pills remain in `SCR-012`.
- **Validation Rules:** Reject hard delete whenever `refCount > 0`.
- **Error Handling:** Prompt to reassign active scheduled rule if archiving its category.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Protects FK integrity (`ON DELETE RESTRICT`).
- **Test Scenarios & AC:** `TC-CAT-002`, `TC-FIN-010` / `AC-CAT-001`
- **Dependencies:** `FEAT-07-01`
- **Implementation Tasks:** `TSK-0702-01..04`
- **Completion Definition:** Archiving hides category from `SCR-010` picker while keeping Jan 2026 reports & tx details intact (`TC-FIN-010`).

---

## Module 08 — Tags

### `FEAT-08-01` — Custom Tags CRUD & Multi-Tagging
- **Feature ID & Name:** `FEAT-08-01` — Custom Tags CRUD & Multi-Tagging *(Phase: `PHASE-02` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-02` Verified]**)*
- **Business Objective:** Allow cross-cutting multi-tag labeling (`#Essential`, `#Trip2026`) independent of strict categories.
- **User Workflow:** Open `More -> Tags` (`SCR-023`) to create/rename/colorize/merge/delete tags, or select multiple chips via `TagSelectorSheet` inside `SCR-010`; tap a tag in `SCR-023` to view filtered transactions in `SCR-008`.
- **PRD / Functional Req:** `PR-009` / `FR-TAG-001`
- **Screens & UI Components:** `SCR-023`, `SCR-010`, `SCR-012` / `TagSelectorSheet`, `FilterChipGroup`, `ConfirmationModal`, `ListCard`
- **Business Rules:** None (`FR-TAG-001` invariants)
- **DB Entities:** `tags`, `transaction_tags`
- **Repository Responsibilities:** Case-insensitive unique tag upsert, usage count query (`GROUP BY tag_id`), cascade unlink on tag delete.
- **Service/Use-Case Responsibilities:** `ManageTagsUseCase` handles create/rename/merge/delete cleanly.
- **State Management:** Sheet chip selection state + `focusTick`.
- **Navigation Integration:** `SCR-023` tap -> switches/pushes `SCR-008` filtered by `tagId`.
- **Validation Rules:** Trimmed name 1–32 chars, unique case-insensitively.
- **Error Handling:** Duplicate name warns inline or offers merge.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Deleting tag removes `transaction_tags` rows only (never deletes transactions).
- **Test Scenarios & AC:** `TC-TAG-001` / `AC-TAG-001`
- **Dependencies:** `FEAT-01-01` (`transaction_tags` wired in `FEAT-03-01..03`)
- **Implementation Tasks:** `TSK-0801-01..05`
- **Completion Definition:** Multi-tagging, tag spend count, and tag deletion preserving transactions pass `TC-TAG-001`.

---

## Module 09 — Debts & Contacts

### `FEAT-09-01` — Local Contacts Directory
- **Feature ID & Name:** `FEAT-09-01` — Local Contacts Directory *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-01-01`, `OD-007`]**)*
- **Business Objective:** Manage personal counterparties locally without needing Android OS contact-book upload or cloud sync.
- **User Workflow:** Open `More -> Debts & Contacts -> Contacts` (`SCR-026`) -> add/edit contact (`AddContactSheet`) -> tap contact to view person net balance & ledger (`SCR-028`).
- **PRD / Functional Req:** `PR-012` / `FR-DBT-001`
- **Screens & UI Components:** `SCR-026`, `SCR-028`, `SCR-010` (`ContactPickerSheet`) / `ListCard`, `SearchField`, `AppInput`, `ConfirmationModal`
- **Business Rules:** `BR-FIN-004`–`008` (person net summary)
- **DB Entities:** `contacts`, `debts`, `transactions`
- **Repository Responsibilities:** `ContactRepository` CRUD, net lent vs borrowed aggregation per contact, debt-reference guard on delete.
- **Service/Use-Case Responsibilities:** Blocks hard delete if any `debts` row references contact (offers `Archive` instead).
- **State Management:** Local list & sheet state + `focusTick`.
- **Navigation Integration:** `SCR-026` Contacts tab <-> `SCR-028 ContactDetails`.
- **Validation Rules:** Trimmed `name` non-empty.
- **Error Handling:** Duplicate name/phone non-blocking inline notice; hard delete blocked cleanly.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero automatic upload of personal phone/email data.
- **Test Scenarios & AC:** `TC-DBT-001` / `AC-DBT-001`
- **Dependencies:** `FEAT-01-01`
- **Implementation Tasks:** `TSK-0901-01..04`
- **Completion Definition:** Contact CRUD, per-person net balance, and hard-delete protection pass `TC-DBT-001`.

### `FEAT-09-02` — Lending & Borrowing Ledger
- **Feature ID & Name:** `FEAT-09-02` — Lending & Borrowing Ledger *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-09-01`, `05-01`, `03-05`, `05-05`, `OD-007`, `OD-016`]**)*
- **Business Objective:** Track Money Lent (Receivables) and Money Borrowed (Liabilities) linked to real Bank/Wallet cash movements without distorting Income/Expense.
- **User Workflow:** Open `SCR-026` -> tap `+` (`Lending` or `Borrowing`) -> pick Contact, Principal, Account, Date, Optional Due Date -> Save -> account balance adjusts & protected ledger link is recorded.
- **PRD / Functional Req:** `PR-008`, `PR-012` / `FR-DBT-002`
- **Screens & UI Components:** `SCR-026`, `SCR-027`, `SCR-028` / `SegmentedControl`, `FilterChipGroup`, `MetricCard`, `AmountInput`, `DatePickerField`, `ConfirmationModal`
- **Business Rules:** `BR-FIN-004`, `BR-FIN-005`, `BR-FIN-009`, `BR-FIN-015`, `BR-FIN-019` (`OD-016`)
- **DB Entities:** `debts`, `transactions` (`DEBT_LEND`/`DEBT_BORROW`), `accounts`
- **Repository Responsibilities:** Atomic write inserting principal `transactions` row, `debts` row (`remaining_minor = principal_minor`), and updating account `current_balance_minor`.
- **Service/Use-Case Responsibilities:** `ManageDebtsUseCase` enforces Bank/Wallet linkage, zero Expense/Income distortion, and protected delete reversal (cascade reverses open debt/repayments after confirmation).
- **State Management:** Tab & filter state (`All/Open/Partial/Settled`) + `focusTick`.
- **Navigation Integration:** `SCR-026 -> SCR-027 DebtDetails`; links to `SCR-011` (`BR-FIN-015` read-only ledger guard).
- **Validation Rules:** `principal_minor > 0`, active Bank/Wallet, valid contact, `due_date >= debt_date` if set.
- **Error Handling:** Atomic rollback on DB error; attempts to edit `DEBT_LEND` directly in `SCR-011` show `"Manage via Debt Details"`.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Enforces strict ledger protection (`BR-FIN-015`).
- **Test Scenarios & AC:** `TC-DBT-002`, `TC-FIN-007`, `TC-FIN-012` / `AC-DBT-002`
- **Dependencies:** `FEAT-09-01`, `FEAT-05-01`, `FEAT-03-05`, `FEAT-05-05`
- **Implementation Tasks:** `TSK-0902-01..06`
- **Completion Definition:** Lending decreases cash + creates receivable; Borrowing increases cash + creates liability; zero Expense/Income distortion.

### `FEAT-09-03` — Partial & Full Debt Repayments
- **Feature ID & Name:** `FEAT-09-03` — Partial & Full Debt Repayments *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-09-02`, `OD-007`, `OD-016`]**)*
- **Business Objective:** Record, edit, and delete installment repayments updating `remaining_minor`, debt lifecycle status, and settlement account atomically.
- **User Workflow:** Open `SCR-027` -> tap `Record Repayment` (pre-filled with `remaining_minor`, editable for partial amount) -> pick Account & Date -> Save -> Debt transitions `OPEN -> PARTIALLY_REPAID -> SETTLED`; deleting a repayment reverses status cleanly.
- **PRD / Functional Req:** `PR-008`, `PR-012` / `FR-DBT-002`
- **Screens & UI Components:** `SCR-027` (`RecordRepaymentSheet`) / `BottomSheetModal`, `AmountInput`, `AccountSelectorField`, `StatusPill`, `ConfirmationModal`
- **Business Rules:** `BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`, `BR-FIN-009`, `BR-FIN-015`, `BR-FIN-019`
- **DB Entities:** `debt_repayments`, `debts`, `transactions` (`DEBT_REPAY_IN`/`DEBT_REPAY_OUT`), `accounts`
- **Repository Responsibilities:** Atomic write: insert ledger tx + repayment row, update `debts.remaining_minor` & `status`, update account balance.
- **Service/Use-Case Responsibilities:** `DebtRepaymentUseCase` recomputes `remaining = principal - SUM(active repayments)` inside `BEGIN IMMEDIATE` so concurrent/partial edits never go `< 0` or `> principal`.
- **State Management:** Sheet validation + `focusTick` refresh.
- **Navigation Integration:** Sheet over `SCR-027`; repayment row links to `SCR-011` (`read-only` via `BR-FIN-015`).
- **Validation Rules:** `0 < repayment_minor <= remaining_minor`.
- **Error Handling:** Over-repayment rejected inline (`"Cannot exceed remaining ₹X"`).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Atomic state machine transitions (`OPEN <-> PARTIALLY_REPAID <-> SETTLED`).
- **Test Scenarios & AC:** `TC-DBT-003`, `TC-FIN-008` / `AC-DBT-002`
- **Dependencies:** `FEAT-09-02`
- **Implementation Tasks:** `TSK-0903-01..06`
- **Completion Definition:** Partial repayments settle incrementally; deleting final repayment re-opens debt and reverses account balance identically (`TC-FIN-008`).

---

## Module 10 — Calendar

### `FEAT-10-01` — Monthly Calendar Grid & Activity Dots
- **Feature ID & Name:** `FEAT-10-01` — Monthly Calendar Grid & Activity Dots *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-03-01..03`, `04-01`, `09-02`, `OD-006`]**)*
- **Business Objective:** Visualize daily Income, Expense, Transfer, Scheduled, and Debt Due cadence across a monthly grid with fast date selection.
- **User Workflow:** Open Tab 3 `Calendar` (`SCR-009`) -> view month grid with 4 color dots -> tap any day -> inspect daily KPI triplet + transaction/upcoming cards (`Today` pill jumps back).
- **PRD / Functional Req:** `PR-013` / `FR-CAL-001`
- **Screens & UI Components:** `SCR-009` / `CalendarMonthGrid`, `MetricCard`, `TransactionRow`, `EmptyState`, `FloatingActionButton`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-019`, `ASM-004` (local `YYYY-MM-DD`)
- **DB Entities:** `transactions`, `scheduled_transactions`, `debts`, `app_settings` (`week_starts_on`)
- **Repository Responsibilities:** Single month-range query (`GROUP BY tx_date`) returning boolean flags `hasIncome/hasExpense/hasTransfer` + due schedule/debt indicators + selected-day rows.
- **Service/Use-Case Responsibilities:** `CalendarMatrixPolicy` computes 6x7 weekday grid respecting `Monday`/`Sunday` start (`app_settings`); separates Transfer dots cleanly from KPI Expense sums.
- **State Management:** Selected `YYYY-MM-DD` & visible `YYYY-MM` local state; refreshes on `focusTick`.
- **Navigation Integration:** Tab 3 (`SCR-009`) -> `SCR-013` (`See All`), `SCR-010` (`+` preset to `selectedDate`), `SCR-011`, `SCR-012` (Filter Sheet), `SCR-024`.
- **Validation Rules:** Valid local calendar bounds; leap-year safe.
- **Error Handling:** Empty day renders `"No transactions on this date"` + quick `Add Transaction` button.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Respects `hideBalances`.
- **Test Scenarios & AC:** `TC-CAL-001`, `TC-PERF-001` (`<=100ms`) / `AC-CAL-001`
- **Dependencies:** `FEAT-03-01..03`, `FEAT-04-01`, `FEAT-09-02`, `FEAT-12-02`
- **Implementation Tasks:** `TSK-1001-01..05`
- **Completion Definition:** Color dots, `week_starts_on` alignment, midnight boundary integrity, and daily KPIs pass `TC-CAL-001`.

### `FEAT-10-02` — Chronological Day View Timeline
- **Feature ID & Name:** `FEAT-10-02` — Chronological Day View Timeline *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-10-01`, `OD-006`]**)*
- **Business Objective:** Inspect a single date's intra-day timestamped sequence of financial activity with instant `<` / `>` day stepping.
- **User Workflow:** Tap `Day` pill (`SCR-008`) or `See All` (`SCR-009`) -> open `SCR-013` -> step `< Date >`, sort (`Time Earliest/Latest`, `Amount High/Low`), tap card (`SCR-011`) or `+` (`SCR-010`).
- **PRD / Functional Req:** `PR-013` / `FR-CAL-001`
- **Screens & UI Components:** `SCR-013` / `MetricCard`, `TransactionRow`, `SelectDropdown`, `EmptyState`, `FloatingActionButton`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-019`
- **DB Entities:** `transactions`, `categories`, `accounts`
- **Repository Responsibilities:** Indexed lookup on `deleted_at_utc IS NULL AND tx_date = ?` with dynamic sort clause allowlist.
- **Service/Use-Case Responsibilities:** `GetDayTimelineUseCase` pairs time badge formatting (`12h`/`24h`) with daily Income/Expense/Net KPIs.
- **State Management:** Selected date + sort enum local state.
- **Navigation Integration:** Stack route `SCR-013`; Android Back returns cleanly to caller.
- **Validation Rules:** Strict `YYYY-MM-DD` date; allowlisted `ORDER BY` (zero SQL injection).
- **Error Handling:** Empty day displays CTA to create tx on that date.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Bound SQL parameters only.
- **Test Scenarios & AC:** `TC-CAL-002` / `AC-CAL-001`
- **Dependencies:** `FEAT-10-01`
- **Implementation Tasks:** `TSK-1002-01..04`
- **Completion Definition:** Chronological rail, time/amount sorts, and empty states pass `TC-CAL-002`.

---

## Module 11 — Analysis & Reports

### `FEAT-11-01` — Visual Analytics Charts
- **Feature ID & Name:** `FEAT-11-01` — Visual Analytics Charts *(Phase: `PHASE-07` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [Upstream: `FEAT-03-04, 03-06, 05-05`; `OD-014/016` Approved]**)*
- **Business Objective:** Render interactive category Donut, Income vs Expense Grouped Bar, and Monthly Trend Line SVG charts across flexible periods.
- **User Workflow:** Open Tab 4 `Analysis` (`SCR-030`) -> switch `Day | Week | Month | Year | Custom`, tap filters (`SCR-012`), inspect Donut/Bar/Trend legends & tooltips, tap category slice -> drills to `SCR-008` filtered by category.
- **PRD / Functional Req:** `PR-014`, `PR-026` / `FR-ANA-001`, `FR-CUR-001`
- **Screens & UI Components:** `SCR-030` / `DonutChartCard`, `GroupedBarChartCard`, `TrendLineChartCard`, `SegmentedControl`, `MetricCard`, `FxConversionBanner`, `EmptyState`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-013`, `BR-FIN-014`, `BR-FIN-019` (`OD-016`)
- **DB Entities:** `transactions`, `transaction_splits`, `categories`, `accounts`
- **Repository Responsibilities:** Pre-aggregated SQL group queries (splitting `is_split = 1` expenses by `transaction_splits` and deducting `REFUND`s, grouped by `currency_code`).
- **Service/Use-Case Responsibilities:** `AnalyticsAggregationUseCase` converts currency buckets via `OD-016`, computes Donut angles with `roundHalfUpBigInt`, builds bar/trend series; exposes brief inline calculating state only on wide multi-year ranges (no `LoadingSkeleton`).
- **State Management:** Period + Filter state; refreshes on `focusTick`.
- **Navigation Integration:** Tab 4 (`SCR-030`) -> `SCR-031`, `SCR-040`, `SCR-012`, `SCR-008` (category drilldown).
- **Validation Rules:** `from <= to`; zero-data renders `EmptyState` (`"No Data Found"`) instead of zero-radius SVG crash.
- **Error Handling:** Missing FX rate renders per-currency breakdown & `"FX unavailable"` banner without mixing currencies.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Parameterized queries; respects `hideBalances`.
- **Test Scenarios & AC:** `TC-ANA-001`, `TC-CUR-001`, `TC-PERF-001` (`<=250ms`) / `AC-ANA-001`, `AC-CUR-001`
- **Dependencies:** `FEAT-03-04`, `FEAT-03-06`, `FEAT-05-05` (`OD-014`, `OD-016`)
- **Implementation Tasks:** `TSK-1101-01..07`
- **Completion Definition:** Custom `react-native-svg` Donut/Bar/Line charts match SQLite totals (`<=250ms`) and pass accessible legend & `TC-ANA-001` tests.

### `FEAT-11-02` — Detailed Financial Summary & Report Export
- **Feature ID & Name:** `FEAT-11-02` — Detailed Financial Summary & Report Export *(Phase: `PHASE-07` · Layers: `App, Domain, Data, Platform` · Status: **`BLOCKED` [Upstream: `FEAT-11-01, 06-01, 09-02`; `OD-014/016` Approved]**)*
- **Business Objective:** Deliver multi-tab detailed reporting (`Overview | Income | Expense | Category`) plus balance-sheet Financial Summary (`Net Savings`, `CC Due`, `Lent`, `Borrowed`) and `PDF`/`XLSX`/`CSV` export.
- **User Workflow:** Tap `Detailed Reports / See All` on `SCR-030` -> inspect tabs in `SCR-031` -> tap `Export Report` (`ExportOptionsSheet`) -> select `PDF`/`XLSX`/`CSV` -> share via Android Share Sheet.
- **PRD / Functional Req:** `PR-014` / `FR-ANA-001`
- **Screens & UI Components:** `SCR-031` / `SegmentedControl`, `MetricCard`, `DonutChartCard`, `ReportChartCard`, `ListCard`, `KeyValueRow`, `ProgressBar`, `AppButton`
- **Business Rules:** `BR-FIN-001`–`008`, `BR-FIN-013`, `BR-FIN-014`, `BR-FIN-018`, `BR-FIN-019`
- **DB Entities:** `transactions`, `transaction_splits`, `budgets`, `debts`, `accounts`, `categories`
- **Repository Responsibilities:** Comprehensive report query service + budget performance summary + Net Summary balances.
- **Service/Use-Case Responsibilities:** `ReportExportUseCase`: CSV formula-injection neutralization (`'=` / `'+` / `'-` / `'@`), HTML-escaped `expo-print` PDF generator, `fflate`-based `.xlsx` generator (`OD-014`); clean temp cache after share.
- **State Management:** Tab state + `ProgressBar` during PDF/XLSX generation.
- **Navigation Integration:** `SCR-030 -> SCR-031 <-> SCR-032 Net Worth` / `SCR-040 Export`.
- **Validation Rules:** Warn before exporting empty dataset; neutralize formula prefixes.
- **Error Handling:** Inline `StateBanner` + cache file cleanup if export write fails.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Formula-injection defense; cache cleanup (`Paths.cache` purged on boot).
- **Test Scenarios & AC:** `TC-ANA-002`, `TC-FIN-003` / `AC-ANA-001`
- **Dependencies:** `FEAT-11-01`, `FEAT-06-01`, `FEAT-09-02` (`OD-014`, `OD-016`)
- **Implementation Tasks:** `TSK-1102-01..06`
- **Completion Definition:** All 4 report tabs & PDF/XLSX/CSV exports match on-screen totals and neutralize formula injection (`TC-ANA-002`).

---

## Module 12 — Settings

### `FEAT-12-01` — Theme & Accent Personalization
- **Feature ID & Name:** `FEAT-12-01` — Theme & Accent Personalization *(Phase: `PHASE-01` · Layers: `App, Data, Platform` · Status: **`COMPLETED` [`PHASE-01` Verified]**)*
- **Business Objective:** Support seamless Light, Dark, and System-adaptive themes using the approved Violet/Purple brand palette (`OD-003`) and typography/density scaling.
- **User Workflow:** Open `More -> Settings` (`SCR-041`) -> pick `Light | Dark | System`, accent preset (`Violet` default), Layout Density (`Comfortable | Compact`), Font Size -> app theme updates instantaneously across all mounted screens.
- **PRD / Functional Req:** `PR-023` / `FR-SET-001` (`OD-003`, `NFR-ACC-002`)
- **Screens & UI Components:** `SCR-041` (+ all screens via `ThemeProvider`) / `SettingsRow`, `SegmentedControl`, `ListCard`
- **Business Rules:** None (`NFR-ACC-002` WCAG AA contrast)
- **DB Entities:** `app_settings` (`theme_mode`, `accent_color`, `layout_density`, `font_scale`)
- **Repository Responsibilities:** `ApplicationSettingsRepository.updatePreference()` persisted atomically.
- **Service/Use-Case Responsibilities:** `ThemeProvider` subscribes to `Appearance.getColorScheme()` when `theme_mode === 'system'`, hydrates from `DatabaseProvider` before first workspace render (fixing RUVILO gap `RSK-FND-06`).
- **State Management:** `ThemeContext` + `useSessionStore.preferences` cache.
- **Navigation Integration:** Accessible only inside `More -> Settings` (`OD-002`); zero `Log Out` / `Data Sync` controls (`OD-010`).
- **Validation Rules:** Zod enum `'light' | 'dark' | 'system'` + hex token validation.
- **Error Handling:** Corrupt JSON falls back safely to default Violet Light theme.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Passes `FORBIDDEN_SECRET_PATTERNS`.
- **Test Scenarios & AC:** `TC-SET-001` / `AC-SET-001`
- **Dependencies:** `FEAT-01-01`
- **Implementation Tasks:** `TSK-1201-01..04`
- **Completion Definition:** Light/Dark/System toggles update theme live, persist across restart, and satisfy contrast tokens (`TC-SET-001`).

### `FEAT-12-02` — Regional Formatting & General Preferences
- **Feature ID & Name:** `FEAT-12-02` — Regional Formatting & General Preferences *(Phase: `PHASE-01` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-01` Verified; `PHASE-04` FX Preferences Enhanced]**)*
- **Business Objective:** Configure local profile name, Reporting Currency, Default Account Currency, date/time/decimal/grouping formats, `week_starts_on`, `first_day_of_month`, and app defaults.
- **User Workflow:** Open `More -> Settings` (`SCR-041`) -> update display name, reporting currency, date/time/number formats, or default account/category -> updates UI formatters immediately without altering historical DB numbers (`ASM-003`).
- **PRD / Functional Req:** `PR-023`, `PR-026` / `FR-SET-001` (`OD-010`, `OD-011`)
- **Screens & UI Components:** `SCR-041`, `SCR-003` / `SettingsRow`, `AppInput`, `CurrencyPickerSheet`, `BottomSheetModal`
- **Business Rules:** `BR-FIN-011`, `BR-FIN-019` (`ASM-003`)
- **DB Entities:** `app_settings`
- **Repository Responsibilities:** Typed preference load & validated upsert.
- **Service/Use-Case Responsibilities:** `MoneyFormatter` & `LocalDateFormatter` read cached `UserPreferences` to format every currency & timestamp uniformly (`tabular-nums`).
- **State Management:** `useSessionStore.preferences` updates reactively on save (no toast needed for routine pref tap).
- **Navigation Integration:** `SCR-041` inside `More` (`OD-002`); shortcuts to `SCR-036`, `SCR-038`, `SCR-042`, `SCR-043`.
- **Validation Rules:** Zod enum validation (`DD/MM/YYYY | MM/DD/YYYY | YYYY-MM-DD`, `12h | 24h`, `first_day_of_month` 1..28, `week_starts_on` `MON | SUN`).
- **Error Handling:** Reverts toggle & shows inline `StateBanner` on DB save error.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Pure local display name (`OD-010`, no account auth/email).
- **Test Scenarios & AC:** `TC-SET-002`, `TC-FIN-013` / `AC-SET-001`
- **Dependencies:** `FEAT-01-01`
- **Implementation Tasks:** `TSK-1202-01..05`
- **Completion Definition:** Formatting settings reflect across screens while historical integer amounts remain immutable (`TC-FIN-013`).

---

## Module 13 — Notifications

### `FEAT-13-01` — In-App Notification Inbox
- **Feature ID & Name:** `FEAT-13-01` — In-App Notification Inbox *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-06-02`, `04-01`, `OD-006`]**)*
- **Business Objective:** Capture deduplicated budget, scheduled bill, credit card due, debt due, subscription, and backup status alerts inside an offline Inbox.
- **User Workflow:** Tap Bell icon (`SCR-007`) or `More -> Notifications & Reminders` (`SCR-036` Inbox tab) -> view unread/read alerts -> tap alert to deep-link -> `Mark All Read` / clear read.
- **PRD / Functional Req:** `PR-019` / `FR-NOT-001`
- **Screens & UI Components:** `SCR-036`, `SCR-007` (Bell badge) / `SegmentedControl`, `ListCard`, `StatusPill`, `EmptyState`, `UndoSnackbar`
- **Business Rules:** None
- **DB Entities:** `notifications` (`dedup_key UNIQUE`)
- **Repository Responsibilities:** `NotificationRepository` (`insertDeduplicated`, `getUnreadCount`, `markRead`, `markAllRead`, `clearRead`).
- **Service/Use-Case Responsibilities:** `NotificationCenterUseCase` validates target routes cleanly before navigation (invalid/deleted target falls back safely to `Home`).
- **State Management:** Unread badge count cached in `useSessionStore` / refreshed on `focusTick`.
- **Navigation Integration:** `SCR-036` Inbox -> `SCR-019`, `SCR-024`, `SCR-016`, `SCR-027`, `SCR-034`, `SCR-038`.
- **Validation Rules:** Allowed `category` enum & safe `target_route` allowlist.
- **Error Handling:** Stale deleted-entity deep-link shows inline `StateBanner` and falls back safely.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero remote push tokens.
- **Test Scenarios & AC:** `TC-NOT-001`, `TC-BUD-002` / `AC-NOT-001`
- **Dependencies:** `FEAT-06-02`, `FEAT-04-01`
- **Implementation Tasks:** `TSK-1301-01..04`
- **Completion Definition:** Deduplicated alerts populate Inbox, unread badge decrements, and deep-links route cleanly (`TC-NOT-001`).

### `FEAT-13-02` — Local OS Reminder Scheduling
- **Feature ID & Name:** `FEAT-13-02` — Local OS Reminder Scheduling *(Phase: `PHASE-06` · Layers: `App, Domain, Data, Platform` · Status: **`BLOCKED` [Upstream: `FEAT-13-01, 04-01`; `OD-008` Approved Opt A]**)*
- **Business Objective:** Schedule Android local OS notifications for upcoming bills, credit card due dates, debt due dates, subscription renewals, and optional daily expense logging.
- **User Workflow:** Switch to `Preferences` tab in `SCR-036` -> toggle per-category reminders, set Daily Reminder time (`UI-101`), adjust Budget thresholds -> OS schedules future local triggers offline; if OS permission denied, banner links to Android App Settings cleanly.
- **PRD / Functional Req:** `PR-019` / `FR-NOT-001` (`NFR-OFF-001`, `OD-008`)
- **Screens & UI Components:** `SCR-036` / `SettingsRow`, `AppSwitch`, `TimePickerField`, `FilterChipGroup`, `StateBanner`
- **Business Rules:** None
- **DB Entities:** `app_settings`, `scheduled_transactions`, `accounts` (`due_day`), `debts` (`due_date`), `subscriptions`
- **Repository Responsibilities:** Query upcoming due items across enabled modules + save toggle prefs.
- **Service/Use-Case Responsibilities:** `LocalNotificationSyncUseCase` computes trigger timestamps via `NotificationSchedulerPort` (`expo-notifications`, `OD-008`); cancels stale triggers when items are paused/settled/deleted; sanitizes lockscreen copy when `hideBalances = true`.
- **State Management:** Permission status checked on screen focus.
- **Navigation Integration:** `SCR-036` Preferences tab; OS tap deep-links via `RootNavigator`.
- **Validation Rules:** Valid `HH:mm`; zero past-date OS trigger scheduling.
- **Error Handling:** Denied OS permission disables OS banners cleanly without blocking in-app Inbox or throwing errors.
- **Offline Behavior:** 100% local OS alarm/WorkManager notifications (zero FCM/APNs).
- **Security Considerations:** Lockscreen reminder copy omits exact private balances when privacy mode active.
- **Test Scenarios & AC:** `TC-NOT-002` / `AC-NOT-001`
- **Dependencies:** `FEAT-13-01`, `FEAT-04-01`, `FEAT-05-02`, `FEAT-09-02`, `FEAT-19-01`, **`OD-008`**
- **Implementation Tasks:** `TSK-1302-01..05`
- **Completion Definition:** Permission denial degrades gracefully; toggles schedule/cancel OS notifications cleanly (`TC-NOT-002`).

---

## Module 14 — Backup, Restore, Import & Export

### `FEAT-14-01` — Encrypted Google Drive & Local Backup
- **Feature ID & Name:** `FEAT-14-01` — Encrypted Google Drive & Local Backup *(Phase: `PHASE-08` · Layers: `App, Domain, Data, Platform` · Status: **`BLOCKED` [Upstream: `FEAT-01-01, 18-01`; `OD-008` Approved Opt A]**)*
- **Business Objective:** Create zero-knowledge AES-256-GCM `.fzbak` snapshots streamed to Google Drive `appDataFolder` or local device files (manual or best-effort automatic cadence).
- **User Workflow:** Open `More -> Data Management -> Backup & Restore` (`SCR-038`) -> set Recovery Passphrase -> Connect Google Drive (`drive.appdata` only; zero `Log Out`) -> toggle Auto Backup / Wi-Fi Only / Include Attachments -> tap `Back Up Now` (watch `ProgressBar` & contextual offline `StateBanner` if offline) or `Local File Backup`.
- **PRD / Functional Req:** `PR-020`, `PR-001` / `FR-BAK-001` (`NFR-SEC-003`, `NFR-SEC-007`, `NFR-PERF-005`)
- **Screens & UI Components:** `SCR-037`, `SCR-038` / `ListCard`, `AppButton`, `AppSwitch`, `SettingsRow`, `StatusPill`, `StateBanner`, `ProgressBar`, `ConfirmationModal`
- **Business Rules:** None (`OD-010`: Drive is backup only, NOT live sync)
- **DB Entities:** `backup_history`, `attachments`, `app_settings` *(plus consistent DB `VACUUM INTO`)*
- **Repository Responsibilities:** `BackupHistoryRepository` records `IN_PROGRESS -> SUCCEEDED | FAILED`; `BackupCredentialVaultService` wraps recovery key in `SecureStore`.
- **Service/Use-Case Responsibilities:** `RunBackupPipeline`: checks `lastLocalMutationUtc`, `expo-network` / Wi-Fi-only (`DEFERRED_OFFLINE`/`DEFERRED_WIFI_ONLY`), exports `VACUUM INTO`, bundles manifest + SHA-256 verified attachments, streams 1 MiB `fflate` + `QuickCryptoProvider` `.fzbak`, verifies non-SQLite magic gate before Drive upload (`GoogleDriveAppDataClient`), labels schedule copy as "Preferred Window (Best-Effort)" (`OD-008`).
- **State Management:** Live backup progress (`0–100%`) + Drive auth state (`Disconnected | Connected | Needs Reauth`).
- **Navigation Integration:** `SCR-033 -> SCR-037 -> SCR-038`.
- **Validation Rules:** Passphrase `>= 8` chars; `assertValidFzbakPrefix` rejects `SQLite format 3\0` upload (`TC-BAK-001`).
- **Error Handling:** Offline/Wi-Fi mismatch surfaces contextual inline `StateBanner` inside `SCR-038` (never blocks local backup or core ledger); expired token sets `NEEDS_REAUTH`; failed backup shows `Retry` cleanly.
- **Offline Behavior:** Local `.fzbak` works 100% offline; Drive auto-backup defers gracefully offline (`NFR-OFF-002`).
- **Security Considerations:** Zero `client_secret` in APK; `600,000` iter PBKDF2 + AES-256-GCM; streaming `<= 32 MiB` RAM ceiling.
- **Test Scenarios & AC:** `TC-BAK-001`, `TC-BAK-002`, `TC-BAK-003` / `AC-BAK-001`
- **Dependencies:** `FEAT-01-01`, `FEAT-18-01`, `OD-008`
- **Implementation Tasks:** `TSK-1401-01..07`
- **Completion Definition:** Streaming `.fzbak`, attachment SHA-256 bundling, plaintext guard, WorkManager deferral, and `drive.appdata` upload pass `TC-BAK-001..003`.

### `FEAT-14-02` — Crash-Safe Atomic Restore
- **Feature ID & Name:** `FEAT-14-02` — Crash-Safe Atomic Restore *(Phase: `PHASE-08` · Layers: `App, Domain, Data, Platform` · Status: **`BLOCKED` [`FEAT-14-01`, `01-02`, `OD-009`, `OD-006`]**)*
- **Business Objective:** Restore backups from Google Drive or local `.fzbak` files safely with pre-restore preview, passphrase verification, and automatic crash rollback.
- **User Workflow:** Enter `SCR-039` (`SCR-038` or Onboarding `SCR-002`) -> pick Drive or Local `.fzbak` -> enter Recovery Passphrase -> inspect **Restore Preview** (counts & schema version) -> confirm `ConfirmationModal` -> `ProgressBar` atomic swap & forward migration -> reloads AppContainer onto `Home`.
- **PRD / Functional Req:** `PR-020` / `FR-BAK-002` (`NFR-REL-004`, `NFR-CMP-002`)
- **Screens & UI Components:** `SCR-039`, `SCR-044` / `PageSurface`, `AppInput`, `AppButton`, `KeyValueRow`, `StateBanner`, `ProgressBar`, `ConfirmationModal`
- **Business Rules:** Preserves historical balances, currencies, and migrations (`v1 -> vN`).
- **DB Entities:** *Entire local database + attachments*
- **Repository Responsibilities:** `RestoreStateStore` writes `safety.db` (`VACUUM INTO`) + `restore_state.json`, closes SQLCipher, swaps & re-encrypts DB, invokes `MigrationRunner`.
- **Service/Use-Case Responsibilities:** `ExecuteRestoreUseCase`: decrypts & checks GCM tags + SHA-256 manifest **before** touching live DB; pauses background backup task during swap; auto-rolls back via `safety.db` on next boot if interrupted (`TC-BAK-006`).
- **State Management:** Resets `AppContainer` + `useSessionStore` + navigation stack cleanly to `SCR-007`.
- **Navigation Integration:** `SCR-002` / `SCR-038` / `SCR-044` -> `SCR-039` -> resets to `SCR-007` (or `SCR-044` on critical failure).
- **Validation Rules:** Strict GCM auth tag verification; compatible schema check (`backupSchema <= SUPPORTED_SCHEMA`).
- **Error Handling:** Wrong passphrase or 1-byte tampered archive aborts cleanly (`RestoreError`) with 0 mutation to live DB (`TC-BAK-005`).
- **Offline Behavior:** Local `.fzbak` restore works 100% offline; Drive restore shows contextual offline `StateBanner` if offline.
- **Security Considerations:** Zero-knowledge passphrase decryption; re-keys restored SQLite into local KeyStore SQLCipher master key.
- **Test Scenarios & AC:** `TC-BAK-004`, `TC-BAK-005`, `TC-BAK-006` / `AC-BAK-002`
- **Dependencies:** `FEAT-14-01`, `FEAT-01-02`, `OD-009`
- **Implementation Tasks:** `TSK-1402-01..06`
- **Completion Definition:** Valid v1->vN restore, tampered-byte rejection, and simulated crash rollback all pass `TC-BAK-004..006`.

### `FEAT-14-03` — Filtered Data Export (`CSV/XLSX/PDF/JSON`)
- **Feature ID & Name:** `FEAT-14-03` — Filtered Data Export (`CSV/XLSX/PDF/JSON`) *(Phase: `PHASE-08` · Layers: `App, Domain, Data, Platform` · Status: **`BLOCKED` [Upstream: `FEAT-03-07, 21-02, 18-01`; `OD-014` Approved Opt A]**)*
- **Business Objective:** Empower portable local data ownership across filtered date ranges and facets.
- **User Workflow:** Open `SCR-040 Export` tab -> select `CSV | XLSX | PDF | JSON`, Date Range, Filter Sheet (`SCR-012`), optional Attachments bundle -> `Export Data` -> `ProgressBar` -> OS Share Sheet.
- **PRD / Functional Req:** `PR-021` / `FR-BAK-003`
- **Screens & UI Components:** `SCR-040` / `SegmentedControl`, `DatePickerField`, `AppSwitch`, `ProgressBar`, `StateBanner`, `AppButton`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-011`, `ASM-003`
- **DB Entities:** `transactions`, `transaction_splits`, `transaction_tags`, `categories`, `accounts`, `attachments`
- **Repository Responsibilities:** Stream/chunk query matching compound filter object (`deleted_at_utc IS NULL`).
- **Service/Use-Case Responsibilities:** `ExportTransactionsUseCase`: serializes UTF-8 CSV (with `=`, `+`, `-`, `@` injection neutralization), Hermes-safe `.xlsx` (`OD-014`), HTML-escaped PDF (`expo-print`), or structured JSON + zip via `fflate`; cleans cache temp files.
- **State Management:** Local export filter state + `ProgressBar` progress indicator.
- **Navigation Integration:** `SCR-037` / `SCR-030` / `SCR-031` -> `SCR-040 Export`.
- **Validation Rules:** `from_date <= to_date`; warns if zero rows match.
- **Error Handling:** Cleans partial cache files on I/O or share cancel/failure; inline `StateBanner` reports status.
- **Offline Behavior:** 100% offline via Android share/save intent.
- **Security Considerations:** CSV formula neutralization; escaped HTML in PDF.
- **Test Scenarios & AC:** `TC-BAK-007`, `TC-ANA-002` / `AC-BAK-003`
- **Dependencies:** `FEAT-03-07`, `FEAT-21-02`, `FEAT-18-01`, **`OD-014`**
- **Implementation Tasks:** `TSK-1403-01..05`
- **Completion Definition:** All 4 export formats match active filters & neutralize formula prefixes cleanly.

### `FEAT-14-04` — Guided Import (`CSV/XLSX/JSON`)
- **Feature ID & Name:** `FEAT-14-04` — Guided Import (`CSV/XLSX/JSON`) *(Phase: `PHASE-08` · Layers: `App, Domain, Data, Platform` · Status: **`BLOCKED` [Upstream: `PHASE-04`; `OD-014/007` Opt A, `OD-016` Opt B Approved]**)*
- **Business Objective:** Migrate external bank/expense spreadsheets into Finzera accurately with column mapping, duplicate detection, and atomic batch commit.
- **User Workflow:** Open `SCR-040 Import` tab -> pick `.csv`/`.xlsx`/`.json` -> map columns (`Date`, `Description`, `Category`, `Account`, `Amount`, `Type`, `Currency`) -> toggle Duplicate Detection -> `Preview Import` (`Total / Ready / Duplicates / Errors` + `View Errors` sheet) -> `Confirm Import`.
- **PRD / Functional Req:** `PR-021` / `FR-BAK-003`
- **Screens & UI Components:** `SCR-040` / `SelectDropdown`, `AppSwitch`, `MetricCard`, `ProgressBar`, `StateBanner`, `AppButton`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-011`, `BR-FIN-019` (`OD-016` Approved Opt B)
- **DB Entities:** `transactions`, `accounts`, `categories`
- **Repository Responsibilities:** Batch atomic commit inside `TransactionManager` + deterministic account balance recalculation (`BR-FIN-012`).
- **Service/Use-Case Responsibilities:** `ImportTransactionsUseCase`: parses `.xlsx` via `fflate`-backed OOXML adapter (`OD-014`), validates each row via Zod 4 (`OD-007`), checks deterministic fingerprint `(tx_date, amount_minor, normalized_title, account_id)`, rolls back entire batch if any DB error occurs.
- **State Management:** Controlled React wizard state (`PICK -> MAP -> PREVIEW -> COMMITTING -> DONE`).
- **Navigation Integration:** `SCR-037 -> SCR-040 Import`.
- **Validation Rules:** Mandatory columns mapped (`Date`, `Amount`, `Type`/`Account`); `Confirm Import` disabled when `readyCount === 0`.
- **Error Handling:** Lists row numbers & exact validation failures cleanly in `View Errors` sheet without mutating DB on preview; rejects malformed archives & oversized sheets cleanly.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Caps parsed ZIP compression ratio (ZIP bomb guard), worksheet rows/cells (oversized worksheet bound), rejects malformed OOXML archives, neutralizes formulas, and enforces integer minor-unit parser (`OD-014`).
- **Test Scenarios & AC:** `TC-BAK-008`, `TC-BAK-009` (`OD-014` security/compat) / `AC-BAK-003`
- **Dependencies:** `FEAT-03-01..03`, `FEAT-05-01`, `FEAT-07-01`, `FEAT-05-05`
- **Implementation Tasks:** `TSK-1404-01`
- **Completion Definition:** Valid rows import atomically with recalculated balances, duplicates skipped, malformed/ZIP-bomb/oversized/formula/compat XLSX tests pass (`TC-BAK-008`, `TC-BAK-009`).

---

## Module 15 — Security & Privacy

### `FEAT-15-01` — App Lock (4–6 Digit PIN) & Lockout
- **Feature ID & Name:** `FEAT-15-01` — App Lock (4–6 Digit PIN) & Lockout *(Phase: `PHASE-01` · Layers: `App, Domain, Data, Platform` · Status: **`COMPLETED` [`PHASE-01` Verified]**)*
- **Business Objective:** Protect app launch & background return against unauthorized physical access using PBKDF2-salted PIN verification and exponential lockout.
- **User Workflow:** Enable/change PIN in `SCR-042` (`SCR-004` during onboarding with clear warning that a forgotten PIN cannot be recovered via email or OTP) -> app locks when backgrounded past `auto_lock_seconds` -> `SCR-006` blocks all stack/tab/sheet portals until valid PIN or Biometric unlock (only if explicitly enrolled/enabled), or guided Erase & Restore from `.fzbak` backup (`OD-009`).
- **PRD / Functional Req:** `PR-022` / `FR-SEC-001` (`NFR-SEC-002`, `NFR-SEC-006`)
- **Screens & UI Components:** `SCR-006`, `SCR-042`, `SCR-004` / `PageSurface`, `AppIcon`, `StateBanner`, `ConfirmationModal`, `AppButton`
- **Business Rules:** None (`AppPinPolicy`)
- **DB Entities:** `app_settings` (`auto_lock_seconds`), `security_events` *(PIN verifier & lockout timestamp live ONLY in `expo-secure-store`!)*
- **Repository Responsibilities:** `ApplicationSettingsRepository` (`FORBIDDEN_SECRET_PATTERNS`), `SecurityEventRepository.append()`.
- **Service/Use-Case Responsibilities:** `AppLockUseCase`: `QuickCryptoProvider` 16-byte CSPRNG salt + `600,000` iter PBKDF2-HMAC-SHA256, `constantTimeBytesEqual`, exponential cooldown (`0s` 1–4, `30s` 5, `60s` 6, `120s` 7, `300s` max persisted in SecureStore across restarts), `Forgot PIN` guided local erase & restore flow keeping `.fzbak` backup passphrase strictly independent of the App PIN (`OD-009` Opt A).
- **State Management:** `useSessionStore` tracks `isLocked`, `lastBackgroundAtMs` via React Native `AppState`.
- **Navigation Integration:** `SCR-006` overlay renders above `RootNavigator` & disables `BottomSheetPortalProvider`; Android Back backgrounds app without bypassing lock.
- **Validation Rules:** `/^\d{4,6}$/`; change/disable PIN requires verifying current PIN.
- **Error Handling:** Cooldown countdown banner (`"Too many attempts. Try again in 30s"`).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Constant-time compare, `FLAG_SECURE` forced ON during `SCR-006`, zero secrets in SQLite/logs, backup passphrase independent of PIN.
- **Test Scenarios & AC:** `TC-SEC-001`, `TC-SEC-002`, `TC-SEC-003` / `AC-SEC-001`
- **Dependencies:** `FEAT-01-01` (`OD-009` Approved Opt A)
- **Implementation Tasks:** `TSK-1501-01..02`
- **Completion Definition:** PBKDF2 storage, `30s..300s` persistent lockout, auto-lock timeout, onboarding warning, independent backup passphrase, and Erase & Restore `.fzbak` recovery pass `TC-SEC-001..003`.

### `FEAT-15-02` — Biometric Authentication
- **Feature ID & Name:** `FEAT-15-02` — Biometric Authentication *(Phase: `PHASE-01` · Layers: `App, Platform, Data` · Status: **`COMPLETED` [`PHASE-01` Verified]**)*
- **Business Objective:** Provide frictionless Android Fingerprint / Face unlock whenever an App PIN is active.
- **User Workflow:** Enable Biometrics in `SCR-005` / `SCR-042` (only when PIN set & `BiometricAuthService.isAvailable()`) -> launch / resume triggers Android `BiometricPrompt` -> cancel/fail falls back cleanly to numeric PIN keypad on `SCR-006`.
- **PRD / Functional Req:** `PR-022` / `FR-SEC-001` (`NFR-SEC-002`)
- **Screens & UI Components:** `SCR-005`, `SCR-006`, `SCR-042` / `AppSwitch`, `AppButton`, `StateBanner`
- **Business Rules:** None
- **DB Entities:** `app_settings` (`biometric_enabled`), `security_events`
- **Repository Responsibilities:** Persist `biometric_enabled` boolean + log toggle event.
- **Service/Use-Case Responsibilities:** `BiometricAuthService` (`expo-local-authentication` with `disableDeviceFallback: true` per `OD-009` Option A so our App PIN remains fallback).
- **State Management:** Unlocks `useSessionStore.isLocked = false` cleanly on OS success.
- **Navigation Integration:** Embedded trigger on `SCR-006`; opt-in step `SCR-005`.
- **Validation Rules:** Toggle disabled in `SCR-042` if no App PIN is configured or device has no enrolled biometrics.
- **Error Handling:** Hardware change or biometric lockout auto-falls back to PIN entry cleanly.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Requires active PIN baseline; logs enable/disable events.
- **Test Scenarios & AC:** `TC-SEC-004` / `AC-SEC-001`
- **Dependencies:** `FEAT-15-01`
- **Implementation Tasks:** `TSK-1502-01..04`
- **Completion Definition:** Biometric unlock & clean PIN fallback pass unit/device checks (`TC-SEC-004`).

### `FEAT-15-03` — Hide Balances & App Switcher Privacy (`FLAG_SECURE`)
- **Feature ID & Name:** `FEAT-15-03` — Hide Balances & App Switcher Privacy (`FLAG_SECURE`) *(Phase: `PHASE-01` · Layers: `App, Platform, Data` · Status: **`COMPLETED` [`PHASE-01` Verified]**)*
- **Business Objective:** Prevent visual shoulder surfing (`••••••` masking) and Android Recent Apps screenshots/thumbnails (`FLAG_SECURE`).
- **User Workflow:** Toggle `Hide Balances` or `App Switcher Privacy` in `SCR-042` (or Eye icon on `SCR-007`) -> masks monetary text immediately & sets Android `WindowManager.LayoutParams.FLAG_SECURE` via `withFlagSecure.js`.
- **PRD / Functional Req:** `PR-022`, `PR-005` / `FR-SEC-001`, `FR-HOM-001` (`NFR-SEC-005`)
- **Screens & UI Components:** `SCR-042`, `SCR-007` (and all balance-bearing screens) / `AppSwitch`, `SettingsRow`, `IconButton`
- **Business Rules:** None
- **DB Entities:** `app_settings` (`hide_balances`, `app_switcher_privacy`)
- **Repository Responsibilities:** Save privacy flags in `app_settings`.
- **Service/Use-Case Responsibilities:** `FlagSecureService` synchronizes native Kotlin `FinzeraFlagSecure` module (`enabled || isLocked`), plus `Logger` redaction gate.
- **State Management:** `useSessionStore` syncs persistent + session override states cleanly.
- **Navigation Integration:** App-wide privacy wrapper + `SCR-042`.
- **Validation Rules:** Boolean enum validation.
- **Error Handling:** If native `FLAG_SECURE` call fails on custom ROM, logs sanitized warning without crashing UI.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Android `allowBackup: false` in `app.json` + forced `FLAG_SECURE` on `SCR-006`.
- **Test Scenarios & AC:** `TC-SEC-005` / `AC-SEC-001`
- **Dependencies:** `FEAT-15-01`
- **Implementation Tasks:** `TSK-1503-01..04`
- **Completion Definition:** Recents snapshot blanking, `••••••` masking, and `Logger` secret redaction pass `TC-SEC-005`.

### `FEAT-15-04` — Security Activity Log
- **Feature ID & Name:** `FEAT-15-04` — Security Activity Log *(Phase: `PHASE-08` · Layers: `App, Data` · Status: **`BLOCKED` [`FEAT-15-01`, `14-01`]**)*
- **Business Objective:** Provide transparent audit visibility into local PIN changes, failed unlock attempts, lockouts, biometric toggles, and backup key updates.
- **User Workflow:** Open `More -> Security & Privacy -> Security Activity Log` (`SCR-045`) -> filter or clear older entries.
- **PRD / Functional Req:** `PR-022` / `FR-SEC-001` (`NFR-SEC-004`)
- **Screens & UI Components:** `SCR-045` / `PageSurface`, `ListCard`, `StatusPill`, `EmptyState`, `ConfirmationModal`
- **Business Rules:** None
- **DB Entities:** `security_events` (capped at latest 500 events)
- **Repository Responsibilities:** Append-only insert + oldest-row trim (`> 500`) + filter/clear log.
- **Service/Use-Case Responsibilities:** Strict allowlisted `event_type` enum (`PIN_ENABLED`, `LOCKOUT_TRIGGERED`, `BIOMETRIC_TOGGLED`, `BACKUP_KEY_UPDATED`, etc.) sanitized via `Logger`.
- **State Management:** Local list state.
- **Navigation Integration:** `SCR-042 -> SCR-045`.
- **Validation Rules:** Never store PIN digits, tokens, or passphrases in `detail` text.
- **Error Handling:** Clean `EmptyState` if cleared or fresh install.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero sensitive values persisted (`NFR-SEC-004`).
- **Test Scenarios & AC:** `TC-SEC-006` / `AC-SEC-001`
- **Dependencies:** `FEAT-15-01`, `FEAT-14-01`
- **Implementation Tasks:** `TSK-1504-01..03`
- **Completion Definition:** All security state transitions log cleanly and pass `TC-SEC-006`.

---

## Module 16 — Savings Goals

### `FEAT-16-01` — Savings Goals & Contributions
- **Feature ID & Name:** `FEAT-16-01` — Savings Goals & Contributions *(Phase: `PHASE-07` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-05-01`, `05-05`, `OD-007`, `OD-016`]**)*
- **Business Objective:** Help users define dedicated financial targets (Emergency Fund, Travel, Bike) and allocate savings without double-counting expenses (`BR-FIN-017`).
- **User Workflow:** Open `More -> Savings Goals` (`SCR-029`) -> create Goal (`CreateGoalSheet`) -> tap goal (`GoalDetailsSheet`) -> `Contribute` or `Withdraw` -> progress bar updates & marks `COMPLETED` at 100%.
- **PRD / Functional Req:** `PR-015` / `FR-SAV-001`
- **Screens & UI Components:** `SCR-029` / `ListCard`, `StatusPill`, `ProgressBar`, `AmountInput`, `DatePickerField`, `EmptyState`, `ConfirmationModal`
- **Business Rules:** `BR-FIN-017`, `BR-FIN-011`, `BR-FIN-019` (`OD-016`)
- **DB Entities:** `savings_goals`, `goal_contributions`, `accounts`
- **Repository Responsibilities:** Atomic write: insert `goal_contributions` + increment/decrement `savings_goals.saved_minor` + auto-set `COMPLETED` when `saved_minor >= target_minor`.
- **Service/Use-Case Responsibilities:** `ManageGoalsUseCase` validates `withdrawal <= saved_minor`, prevents double-counting as personal Expense (`BR-FIN-017`), respects linked-account currency (`OD-016`).
- **State Management:** Modal sheet forms (`OD-007`) + `focusTick`.
- **Navigation Integration:** `SCR-033 -> SCR-029` + `CreateGoalSheet` (`UI-116`) & `GoalDetailsSheet` (`UI-117`).
- **Validation Rules:** `target_minor > 0`, `amount_minor > 0`, `withdrawal <= saved_minor`.
- **Error Handling:** Inline error if withdrawal exceeds `saved_minor`; archive option preserves contribution log.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero negative `saved_minor`; safe integer sums.
- **Test Scenarios & AC:** `TC-SAV-001` / `AC-SAV-001`
- **Dependencies:** `FEAT-05-01`, `FEAT-05-05` (`OD-016`)
- **Implementation Tasks:** `TSK-1601-01..05`
- **Completion Definition:** Goal creation, contributions, bounded withdrawals, and non-expense treatment pass `TC-SAV-001`.

---

## Module 17 — Net Worth

### `FEAT-17-01` — Net Worth Balance Sheet
- **Feature ID & Name:** `FEAT-17-01` — Net Worth Balance Sheet *(Phase: `PHASE-07` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-05-01..02`, `09-02`, `05-05`, `OD-016`]**)*
- **Business Objective:** Compute real-time `Total Assets - Total Liabilities` across cash, bank, receivables, card dues, and borrowings (`BR-FIN-018`).
- **User Workflow:** Open `More -> Net Worth` (or from `SCR-015`/`SCR-031`) -> view Hero Net Worth card, `Assets` breakdown (`Bank`, `Wallet`, `Lending Receivables`), and `Liabilities` breakdown (`Credit Card Outstandings`, `Borrowing Liabilities`) -> tap rows to drill into `SCR-015`/`SCR-026`.
- **PRD / Functional Req:** `PR-017`, `PR-026` / `FR-NW-001`, `FR-CUR-001`
- **Screens & UI Components:** `SCR-032` / `GradientSurface`, `MetricCard`, `ListCard`, `KeyValueRow`, `FxConversionBanner`, `EmptyState`
- **Business Rules:** `BR-FIN-018`, `BR-FIN-019` (`OD-016`)
- **DB Entities:** `accounts`, `debts`, `MIG-002` FX snapshots
- **Repository Responsibilities:** Read active/non-zero accounts + open/partial debts grouped by currency.
- **Service/Use-Case Responsibilities:** `GetNetWorthUseCase`: excludes double-counting `savings_goals` already sitting inside Bank/Wallet accounts (`FR-NW-001`), converts across currencies strictly via `OD-016` policy, supports negative Net Worth cleanly.
- **State Management:** Read-only computed view refreshing on `focusTick`.
- **Navigation Integration:** `SCR-033` / `SCR-031` -> `SCR-032` -> `SCR-015` / `SCR-026` / `FxRateDetailSheet`.
- **Validation Rules:** Safe integer totals; never sum mixed currencies raw (`BR-FIN-019`).
- **Error Handling:** Missing FX rate displays per-currency Assets/Liabilities subtotals + unavailable banner; zero accounts & debts show `EmptyState`.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Respects `hideBalances`.
- **Test Scenarios & AC:** `TC-NW-001`, `TC-FIN-009`, `TC-CUR-001` / `AC-NW-001`
- **Dependencies:** `FEAT-05-01..02`, `FEAT-09-02`, `FEAT-05-05` (`OD-016`)
- **Implementation Tasks:** `TSK-1701-01..04`
- **Completion Definition:** Balance sheet matches `TC-NW-001` and `TC-FIN-009` to the exact minor unit across Assets & Liabilities.

---

## Module 18 — Receipt Management

### `FEAT-18-01` — Receipt Attachments & Document Vault
- **Feature ID & Name:** `FEAT-18-01` — Receipt Attachments & Document Vault *(Phase: `PHASE-07` · Layers: `App, Domain, Data, Platform` · Status: **`BLOCKED` [`FEAT-03-01..05`, `OD-006`]**)*
- **Business Objective:** Attach verified receipt images/PDFs (`<= 15 MiB`) to transactions, browse them centrally, verify integrity via SHA-256, and manage disk cleanup cleanly.
- **User Workflow:** Attach camera/gallery/PDF receipt inside `SCR-010`/`SCR-011`, OR open `More -> Receipts & Documents` (`SCR-035`) -> filter/search -> tap to preview fullscreen image/PDF with SHA-256 badge -> jump to linked transaction (`SCR-011`) or delete.
- **PRD / Functional Req:** `PR-018` / `FR-RCP-001` (`NFR-REL-005`)
- **Screens & UI Components:** `SCR-035`, `SCR-010`, `SCR-011` / `SearchField`, `ListCard`, `StatusPill`, `StateBanner`, `ConfirmationModal`
- **Business Rules:** None (`NFR-REL-005`)
- **DB Entities:** `attachments`, `transactions`
- **Repository Responsibilities:** `AttachmentRepository` CRUD + SHA-256 verification lookup + orphan soft-deleted cleanup scan.
- **Service/Use-Case Responsibilities:** `AttachmentStoragePort` copies file into app-private `attachments/<year>/<id>.<ext>`, hashes via `QuickCryptoProvider` SHA-256, verifies on open/backup, rejects `> 15 MiB` or disallowed MIME.
- **State Management:** Gallery filter state + integrity verification status.
- **Navigation Integration:** `SCR-033` / `SCR-011` -> `SCR-035` <-> Fullscreen Viewer modal / `SCR-011`.
- **Validation Rules:** File size `<= 15,728,640` bytes (`15 MiB`), MIME in `image/*`, `application/pdf`, `text/plain`.
- **Error Handling:** Missing/corrupted disk file surfaces amber `"File Missing or Altered"` badge cleanly without crashing gallery (`TC-RCP-001`).
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Files stored exclusively inside app-private directory (`allowBackup: false`); encrypted inside `.fzbak` when `include_attachments = 1`.
- **Test Scenarios & AC:** `TC-RCP-001`, `TC-BAK-003` / `AC-RCP-001`
- **Dependencies:** `FEAT-03-01..05`
- **Implementation Tasks:** `TSK-1801-01..05`
- **Completion Definition:** `15 MiB` cap, SHA-256 tamper detection, fullscreen preview, and orphan cleanup pass `TC-RCP-001`.

---

## Module 19 — Subscription Tracker

### `FEAT-19-01` — Subscription Catalog & Cost Normalization
- **Feature ID & Name:** `FEAT-19-01` — Subscription Catalog & Cost Normalization *(Phase: `PHASE-06` · Layers: `App, Domain, Data` · Status: **`BLOCKED` [`FEAT-04-01`, `05-01`, `07-01`, `OD-007`, `OD-008`]**)*
- **Business Objective:** Expose recurring subscription spend (`Netflix`, `Spotify`, cloud storage) with normalized monthly/annual equivalents and optional scheduled auto-logging.
- **User Workflow:** Open `More -> Subscriptions` (`SCR-034`) -> view normalized Monthly & Annual cost banner -> add/edit (`AddSubscriptionSheet`) -> pause, resume, or cancel renewal -> inspect next renewal countdown.
- **PRD / Functional Req:** `PR-016` / `FR-SUB-001`
- **Screens & UI Components:** `SCR-034` / `MetricCard`, `ListCard`, `StatusPill`, `AppSwitch`, `FloatingActionButton`, `EmptyState`, `ConfirmationModal`
- **Business Rules:** `BR-FIN-011` (`BigInt` `roundHalfUpBigInt` for `YEARLY / 12` & `WEEKLY * 52 / 12`)
- **DB Entities:** `subscriptions`, `scheduled_transactions`, `accounts`, `categories`
- **Repository Responsibilities:** `SubscriptionRepository` CRUD + optional linked `scheduled_transaction_id` sync inside `TransactionManager`.
- **Service/Use-Case Responsibilities:** `SubscriptionNormalizationPolicy` computes exact minor-unit monthly & annualized cost over active subscriptions only; pausing suspends future OS reminders (`FEAT-13-02`) without deleting history.
- **State Management:** Sheet form (`OD-007`) + `focusTick`.
- **Navigation Integration:** `SCR-033 -> SCR-034` + `AddSubscriptionSheet` (`UI-119`) & `SubscriptionDetailSheet` (`UI-120`).
- **Validation Rules:** `amount_minor > 0`, `billing_cycle IN ('WEEKLY','MONTHLY','YEARLY')`, active account/category on resume.
- **Error Handling:** Archived account prompts update when resuming paused subscription.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Exact `BigInt` rounding; zero float multiplication.
- **Test Scenarios & AC:** `TC-SUB-001` / `AC-SUB-001`
- **Dependencies:** `FEAT-04-01`, `FEAT-05-01`, `FEAT-07-01`, `FEAT-13-02`
- **Implementation Tasks:** `TSK-1901-01..05`
- **Completion Definition:** Weekly/Monthly/Yearly cost normalization and pause/cancel flows pass `TC-SUB-001`.

---

## Module 20 — Financial Insights

### `FEAT-20-01` — Deterministic Spending & Income Insights
- **Feature ID & Name:** `FEAT-20-01` — Deterministic Spending & Income Insights *(Phase: `PHASE-07` · Layers: `App, Domain` · Status: **`BLOCKED` [`FEAT-11-01`, `OD-014`, `OD-016`]**)*
- **Business Objective:** Generate transparent, human-readable period-over-period behavioral insights completely offline with zero external AI/cloud calls.
- **User Workflow:** Scroll `Analysis` (`SCR-030`) or `Detailed Reports` (`SCR-031`) -> view top 2–3 deterministic callout cards (e.g., `"+22% Shopping vs last month"`, savings rate, top category share).
- **PRD / Functional Req:** `PR-014` / `FR-INS-001`
- **Screens & UI Components:** `SCR-030`, `SCR-031` / `ListCard`, `AppIcon`, `StatusPill`
- **Business Rules:** `BR-FIN-011` (`BigInt`), `BR-FIN-001` (transfers excluded), `BR-FIN-019` (`OD-016`)
- **DB Entities:** *Consumes `FEAT-11-01` pre-aggregated SQLite period snapshots*
- **Repository Responsibilities:** Prior-period vs current-period category/income totals query.
- **Service/Use-Case Responsibilities:** `DeterministicInsightsEngine` (pure domain): ranks deltas using `roundHalfUpBigInt`, strictly guards `prior === 0` (`suppresses percentage spike -> shows absolute delta or omits safely`, zero `NaN%`/`Infinity%`).
- **State Management:** Derived seamlessly from `FEAT-11-01` query output.
- **Navigation Integration:** Inline cards on `SCR-030`/`SCR-031`; tapping category insight drills to `SCR-008`.
- **Validation Rules:** Division-by-zero guarded across all formulas.
- **Error Handling:** Suppresses comparison cards gracefully on first month of usage or unavailable FX state.
- **Offline Behavior:** 100% deterministic offline math.
- **Security Considerations:** Zero cloud LLM/telemetry data transmission.
- **Test Scenarios & AC:** `TC-INS-001` / `AC-INS-001`
- **Dependencies:** `FEAT-11-01`
- **Implementation Tasks:** `TSK-2001-01..04`
- **Completion Definition:** Zero-baseline guard (`No NaN%`), exact `BigInt` % delta math, and ranking pass `TC-INS-001`.

---

## Module 21 — Advanced Search

### `FEAT-21-01` — Global Keyword Transaction Search
- **Feature ID & Name:** `FEAT-21-01` — Global Keyword Transaction Search *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified]**)*
- **Business Objective:** Locate any historical transaction in milliseconds via live keyword matching across descriptions, notes, categories, tags, contacts, accounts, and amounts.
- **User Workflow:** Tap Search magnifying glass on `SCR-008` -> collapsible `SearchField` expands -> type keyword (`250ms` debounce) -> grouped results & summary strip update instantly; Android Back or `Clear` collapses cleanly.
- **PRD / Functional Req:** `PR-024` / `FR-SRC-001` (`NFR-PERF-002`)
- **Screens & UI Components:** `SCR-008` / `SearchField`, `TransactionRow`, `EmptyState`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-010` (matches historical archived category/account names cleanly)
- **DB Entities:** `transactions`, `categories`, `tags`, `transaction_tags`, `contacts`, `accounts`
- **Repository Responsibilities:** Parameterized `LIKE` query across joined text columns + minor-unit digit match (`NFR-PERF-002 <= 100ms` @ `10,000` rows).
- **Service/Use-Case Responsibilities:** `SearchTransactionsUseCase` normalizes whitespace/LIKE wildcards (`%`/`_`) safely and binds parameters cleanly.
- **State Management:** Debounced `searchQuery` in screen/filter hook.
- **Navigation Integration:** Inline within `SCR-008`.
- **Validation Rules:** Strict bound SQL params (zero string interpolation); max query length `100` chars.
- **Error Handling:** `"No matching transactions"` with one-tap `Clear Search`.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** LIKE metacharacters escaped cleanly; SQL-injection immune.
- **Test Scenarios & AC:** `TC-SRC-001`, `TC-PERF-001` / `AC-SRC-001`
- **Dependencies:** `FEAT-03-07`
- **Implementation Tasks:** `TSK-2101-01..04`
- **Completion Definition:** Multi-entity keyword matching & escaping pass at `<=100ms` on 10k rows (`TC-SRC-001`).

### `FEAT-21-02` — Multi-Criteria Filter Sheet & Chips
- **Feature ID & Name:** `FEAT-21-02` — Multi-Criteria Filter Sheet & Chips *(Phase: `PHASE-03` · Layers: `App, Domain, Data` · Status: **`COMPLETED` [`PHASE-03` Verified]**)*
- **Business Objective:** Slice transactions by arbitrary combinations of Type, Date Range, Accounts, Categories (incl. archived), Tags, Amount Min/Max, and Scheduled status.
- **User Workflow:** Tap Funnel icon on `SCR-008`, `SCR-009`, `SCR-013`, or `SCR-040` -> configure facets inside `FilterSheet` (`SCR-012`) -> tap `Apply Filters` -> inspect removable active chips & filtered KPIs; tap `×` on chip or `Reset` to clear.
- **PRD / Functional Req:** `PR-024`, `PR-006` / `FR-TRN-007`, `FR-SRC-001`
- **Screens & UI Components:** `SCR-012`, `SCR-008`, `SCR-009`, `SCR-013`, `SCR-014`, `SCR-040` / `BottomSheetModal`, `FilterChipGroup`, `AmountInput`, `DatePickerField`, `AppSwitch`, `AppButton`
- **Business Rules:** `BR-FIN-001`, `BR-FIN-010` (archived entities marked `(Archived)` cleanly)
- **DB Entities:** `transactions`, `accounts`, `categories`, `tags`, `transaction_tags`
- **Repository Responsibilities:** Composable SQL predicate builder (`WHERE deleted_at_utc IS NULL AND ...`) with parameterized binds.
- **Service/Use-Case Responsibilities:** `FilterSpecValidator` validates `minAmount <= maxAmount` & `fromDate <= toDate`; computes active-filter count badge.
- **State Management:** Draft sheet state inside `SCR-012` committed back to caller state on `Apply` (zero toasts on filter apply/clear!).
- **Navigation Integration:** Reusable `BottomSheetModal` dismissed on Android Back cleanly.
- **Validation Rules:** Numeric bounds (`min <= max`) and chronological bounds (`from <= to`).
- **Error Handling:** Inline range error blocks Apply; empty result renders `"No results for current filters"` + `Clear Filters`.
- **Offline Behavior:** 100% offline.
- **Security Considerations:** Zero dynamic SQL concatenation of untrusted values.
- **Test Scenarios & AC:** `TC-SRC-002`, `TC-TRN-007`, `TC-BAK-007` / `AC-TRN-007`
- **Dependencies:** `FEAT-21-01`, `FEAT-08-01`, `FEAT-05-01`, `FEAT-07-01`
- **Implementation Tasks:** `TSK-2102-01..05`
- **Completion Definition:** Compound filter combinations across Ledger, Calendar, Day View, Custom Date View, and Export pass `TC-SRC-002`.
