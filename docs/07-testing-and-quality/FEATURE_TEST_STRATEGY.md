# Feature-Level Test Strategy — Finzera (`FEAT-01-01` – `FEAT-21-02`)

> **Document ID:** `DOC-TST-005`  
> **Step:** Step 03 — Five-Layer Feature Test Matrix (`Unit · Database · Integration · UI · Financial Regression`)  
> **Baseline Catalogs:** [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) · [TEST_CASES.md](./TEST_CASES.md) · [FINANCIAL_VALIDATION_TESTS.md](./FINANCIAL_VALIDATION_TESTS.md) · [QUALITY_GATES.md](./QUALITY_GATES.md)  
> **Last Updated:** 2026-12-09  

---

## 1. Five-Layer Verification Architecture

Adapting RUVILO's Node Jest + `nodeSqliteConnection.ts` + ESLint architecture:
1. **Unit Tests (`tests/unit/`):** Pure domain rules, integer `MoneyMinorUnits`, `roundHalfUpBigInt`, `AppPinPolicy`, `RecurrencePolicy`, CSV formula sanitization, Insights zero-baseline math, FX conversion rules (`OD-016` gated). Runs in `< 2s` in Node without React Native mocks.
2. **Database Tests (`tests/integration/database/`):** Schema `MIG-001` & `MIG-002`, SQLCipher fail-closed key checks, `PRAGMA foreign_keys = ON` + `foreign_key_check = 0`, partial unique indexes (`ux_accounts_active_name`, `ux_tx_scheduled_occurrence`), serialized `TransactionManager` `BEGIN IMMEDIATE` / `ROLLBACK`, `FORBIDDEN_SECRET_PATTERNS`.
3. **Integration Tests (`tests/integration/features/`):** Full Use-Case workflows over SQLite (`nodeSqliteConnection.ts`), balance reversal on edit/delete, split/refund/debt lifecycles, `.fzbak` streaming crypto & `RestoreStateStore` crash rollback, `10,000`-row benchmark (`<= 100ms` ledger, `<= 250ms` charts).
4. **UI & Navigation Tests (`tests/unit/features/*Ui.test.tsx`, `tests/unit/navigation/`):** 5-tab `WorkspaceShell`, App Lock overlay gating over `BottomSheetPortalProvider`, Light & Dark token contrast, Android Back behavior, `48dp` targets, TalkBack labels, **and Local-First Feedback enforcement** (zero `LoadingSkeleton` shimmers on local reads, zero `ToastBanner` spam on button/tab/filter taps, contextual offline banner only on Google Drive screens).
5. **Financial Regression Tests (`tests/unit/financial/`, `FINANCIAL_VALIDATION_TESTS.md`):** Automated execution of all `TC-FIN-001`–`TC-FIN-014` + `TC-CUR-002` on every PR/wave gate (zero float math, zero mixed-currency sums).

---

## 2. Step 03 Targeted Test Case Additions

*(Preserves all `76` Step 01 `TC-*` IDs verbatim; adds `2` targeted Step 03 IDs following established naming conventions.)*

| New Test ID | Module / Area | Verification Scope | Linked Req(s) | Status |
|---|---|---|---|---|
| `TC-CUR-002` | Multi-Currency / FX (`FEAT-05-05`) | Execute cross-currency transfer (`USD -> INR`) recording exact dual minor amounts & FX fee, then partial refund on foreign-currency expense verifying original FX snapshot reversal rather than current spot rate. | `FR-CUR-001`, `BR-FIN-013`, `BR-FIN-019` | **`BLOCKED` (`OD-016`)** |
| `TC-NAV-002` | Local-First UI Feedback (`Workspace`) | Verify local Home/Transactions/Details/Custom queries render synchronously with zero `LoadingSkeleton`, tab switches/filter taps/routine saves emit zero `ToastBanner`s, soft-delete offers optional `UndoSnackbar`, and Airplane Mode disables Drive upload banner inside `SCR-038` only without blocking local modules. | `PR-001`, `NFR-OFF-001` | **`BLOCKED` (`PHASE-01`..`03`)** |

---

## 3. Feature-by-Feature 5-Layer Test Matrix (All `51` Features)

| Feature ID | Unit Coverage | Database Coverage | Integration Coverage | UI / Navigation Coverage | Financial Regression | Linked Test IDs |
|---|---|---|---|---|---|---|
| `FEAT-01-01` | Key regex, `Logger` secret redaction | `MIG-001` 21 tables, `cipher_version`, `WAL`, FK checks | Fail-closed bad key + `VACUUM INTO` pre-migration rollback | `SCR-001` splash spinner, `SCR-044` fatal error route | Zero `REAL` columns | `TC-FND-001`, `TC-FND-002`, `TC-FND-003`, `TC-NAV-001`, `TC-MNT-001` |
| `FEAT-01-02` | Currency/name Zod schemas | Atomic settings + default category seed rollback | First-run offline onboarding finish -> Home | `SCR-002..005` stepper, Restore shortcut | `ASM-003` ISO precision | `TC-FND-004` |
| `FEAT-01-03` | `Logger.redactText` sanitization | Read-only schema probe fallback | Corrupt `restore_state.json` diagnostic read | `SCR-043` FAQ offline, `SCR-044` actions | Explains `BR-FIN-001..019` | `TC-FND-005` |
| `FEAT-02-01` | `OD-012` integer formula + mask helper | Active currency bucket aggregation | Immediate Home refresh after tx/transfer save | `SCR-007` eye toggle, zero skeleton on load | `OD-012` Bank+Wallet−CC (`TC-FIN-014`) | `TC-HOM-001`, `TC-FIN-014`, `TC-NAV-002` |
| `FEAT-02-02` | `week_starts_on` & period bounds | `WHERE tx_type IN ('EXPENSE','INCOME','REFUND')` | Transfer/Debt exclusion across `Today..Year` | `SCR-007` period pills, zero tab toast | `BR-FIN-001`, `004`, `005` | `TC-HOM-002`, `TC-CUR-001` |
| `FEAT-02-03` | Route param guard (`initialType`) | Active account count `=== 0` check | Quick Action -> `SCR-010` preset type | `SCR-007` FAB & Quick Actions, zero-account prompt | N/A (routing) | `TC-HOM-003` |
| `FEAT-02-04` | Widget truncation & privacy mask | Top N indexed queries (`deleted_at_utc IS NULL`) | `focusTick` instant sync post-mutation | `SCR-007` `View All` tabs vs stack Back | Excludes archived zero accounts | `TC-HOM-004`, `TC-NAV-002` |
| `FEAT-03-01` | Minor-unit parser, Zod expense rules | `tx` + `tags` + `accounts` atomic write | Bank `-=` vs Card `outstanding +=`, failure rollback | `SCR-010` Expense inline errors, button spinner | `BR-FIN-002`, `TC-FIN-001`, `003`, `011` | `TC-TRN-001`, `TC-FIN-001`, `003`, `011` |
| `FEAT-03-02` | Income validation | `INCOME` category FK & account credit | Bank/Wallet `+=` + Calendar flag | `SCR-010` Income variant, `goBack()` no toast | `BR-FIN-011` | `TC-TRN-002` |
| `FEAT-03-03` | Same-account guard, cash-advance flag | `CHECK(to_account_id <> account_id)` | Dual balance update + step-2 `ROLLBACK` (`TC-FIN-011`) | `SCR-010` Cash-advance & Overpay modals | `BR-FIN-001`, `003`, `016` (`OD-016` if cross-ccy) | `TC-TRN-003`, `TC-FIN-002`, `003`, `011`, `012` |
| `FEAT-03-04` | `SUM(splits) === parent` | `transaction_splits` FK cascade/delete | Split write debits account once, feeds budgets | `SplitExpenseEditor` live remaining diff | `BR-FIN-014` (`TC-FIN-004`) | `TC-TRN-004`, `TC-FIN-004` |
| `FEAT-03-05` | `TransactionReversalPolicy` delta math | `deleted_at_utc` soft delete + `DEBT_*` block | Edit changing amount+account+category + Undo | `SCR-011` instant load, `ConfirmationModal`, `UndoSnackbar` | `BR-FIN-009`, `015` (`TC-FIN-005`, `012`) | `TC-TRN-005`, `TC-FIN-005`, `TC-FIN-012` |
| `FEAT-03-06` | `refund <= parent - priorRefunds` | `parent_transaction_id` index query | Card/Bank credit + net budget/report drop | `RecordRefundSheet` inline max hint | `BR-FIN-013`, `OD-016` snapshot lock (`TC-FIN-006`) | `TC-TRN-006`, `TC-FIN-006`, `TC-CUR-002` |
| `FEAT-03-07` | Date range bounds (`from <= to`) | `idx_tx_active_date` `<=100ms` @ 10k rows | Type tabs exclude Transfer from KPIs | `SCR-008`, `SCR-014` zero skeletons/toasts | `BR-FIN-001` | `TC-TRN-007`, `TC-PERF-001`, `TC-NAV-002` |
| `FEAT-04-01` | `RecurrencePolicy` (incl. Feb 28/29 clamp) | `scheduled_transactions` CRUD | Pause/Resume/Skip + archived account warn | `SCR-024`, `SCR-025`, Detail Sheet | Inherited tx rules | `TC-SCH-001` |
| `FEAT-04-02` | Catch-up cap (`OD-015`) calculation | `ux_tx_scheduled_occurrence` uniqueness | Double trigger creates exact 1 row + advances date | Optional `>12` overdue batch confirm modal | `BR-FIN-001..003` | `TC-SCH-002` |
| `FEAT-05-01` | Unique name & currency-lock validator | `ux_accounts_active_name` partial unique index | Archive keeps historical tx join intact | `SCR-015..017` Bank/Wallet cards & archive dialog | `BR-FIN-010`, `012` (`TC-FIN-010`) | `TC-ACC-001`, `TC-FIN-010` |
| `FEAT-05-02` | `available = MAX(0, limit - outstanding)` | `statement_day`/`due_day` `CHECK(1..31)` | Expense `outstanding +=` & `Pay Now` settlement | `SCR-016` limit utilization bar & `Pay Now` route | `BR-FIN-002`, `003` (`TC-FIN-003`) | `TC-ACC-002`, `TC-FIN-003` |
| `FEAT-05-03` | `delta = target - current` (`!== 0`) | `ADJUSTMENT` + `signed_delta_minor` | `opening_balance_minor` unchanged | `BalanceAdjustmentSheet` live delta preview | `BR-FIN-012` (`TC-FIN-009`) | `TC-ACC-003`, `TC-FIN-009` |
| `FEAT-05-05` | `FxConversionPolicy` (`OD-016` gated) | `MIG-002` FX table & immutable tx snapshot | Dual cross-ccy transfer, missing-rate fallback | `FxConversionBanner`, `CurrencyPickerSheet`, `FxRateDetailSheet` | `BR-FIN-019` (`TC-CUR-001`, `002`, `TC-FIN-013`, `014`) | `TC-CUR-001`, `TC-CUR-002`, `TC-FIN-013`, `TC-FIN-014` |
| `FEAT-06-01` | `roundHalfUpBigInt` %, period bounds | `budgets` + `budget_categories` atomic save | Split adds + Refund subtracts dynamically | `SCR-018..020`, `BudgetProgressCard` exceeded tint | `BR-FIN-001`, `013`, `014` | `TC-BUD-001`, `TC-FIN-004`, `006` |
| `FEAT-06-02` | Division-by-zero & highest-threshold pick | `notifications.dedup_key` unique guard | Cross 50/75/90/100% triggers once per period | Red/amber progress pills + alert deep-link | `BR-FIN-011` | `TC-BUD-002` |
| `FEAT-07-01` | Depth-2 & parent `tx_type` parity | Partial unique `(tx_type, parent, name)` | Default seed + custom tree creation | `SCR-021`, `SCR-022`, `CategorySelectorSheet` | Taxonomy integrity | `TC-CAT-001` |
| `FEAT-07-02` | Reference count archive gate | Soft-archive `is_archived = 1`, FK protect | Archived hidden in picker, shown in Jan report | `SCR-021` archive dialog + `UndoSnackbar` | `BR-FIN-010` (`TC-FIN-010`) | `TC-CAT-002`, `TC-FIN-010` |
| `FEAT-08-01` | Tag name 1–32 char normalization | `tags` unique + `transaction_tags` cascade | Multi-tag assign + tag delete preserves tx | `SCR-023`, `TagSelectorSheet`, tag drilldown | Cross-category tagging | `TC-TAG-001` |
| `FEAT-09-01` | Contact trimmed name schema | `debts` FK blocks hard delete | Person net balance aggregation | `SCR-026` Contacts tab, `SCR-028` | Per-contact net lent/borrowed | `TC-DBT-001` |
| `FEAT-09-02` | Lending/Borrowing validation | `debts` + linked `DEBT_*` tx atomic write | Principal updates cash; direct tx edit blocked | `SCR-026..027`, `BR-FIN-015` read-only notice | `BR-FIN-004`, `005`, `015` (`TC-FIN-007`, `012`) | `TC-DBT-002`, `TC-FIN-007`, `012` |
| `FEAT-09-03` | `0 < amount <= remaining` + state machine | `debt_repayments` atomic debt+account update | Partial payments -> `SETTLED`; delete re-opens | `SCR-027`, `RecordRepaymentSheet`, delete modal | `BR-FIN-006`, `BR-FIN-007`, `BR-FIN-008`, `BR-FIN-009` (`TC-FIN-008`) | `TC-DBT-003`, `TC-FIN-008` |
| `FEAT-10-01` | 6x7 grid builder (`MON`/`SUN`) | Monthly `GROUP BY tx_date` presence query | Local midnight `YYYY-MM-DD` accuracy | `SCR-009` dots, `Today` jump, accessible cells | `BR-FIN-001`, `ASM-004` | `TC-CAL-001`, `TC-PERF-001` |
| `FEAT-10-02` | Sort mode allowlist validator | Indexed single-day query `ORDER BY` | Chronological ordering + daily KPIs | `SCR-013` timeline rail & empty day CTA | `BR-FIN-001` | `TC-CAL-002` |
| `FEAT-11-01` | Donut sector `BigInt` angle math | Pre-aggregated splits-minus-refund SQL | `<=250ms` charts on 10k rows + FX snapshot | `SCR-030` SVG charts, empty fallback, legends | `BR-FIN-001`, `013`, `014`, `019` | `TC-ANA-001`, `TC-CUR-001`, `TC-PERF-001` |
| `FEAT-11-02` | CSV formula escape, HTML escape | Budget/Debt/Account summary SQL | `PDF` / `XLSX` / `CSV` export matches totals | `SCR-031` 4 tabs, `ProgressBar` export | `BR-FIN-001..008`, `018` | `TC-ANA-002`, `TC-FIN-003` |
| `FEAT-12-01` | Theme/hex Zod enum validator | `app_settings` persistence | Hydrates saved theme on boot before workspace | `SCR-041` Light/Dark/System live toggle | Contrast WCAG AA | `TC-SET-001` |
| `FEAT-12-02` | `MoneyFormatter` / `LocalDateFormatter` | Settings upsert & rollback on fail | Changing currency/date leaves DB integers intact | `SCR-041` regional rows, zero Log Out (`OD-010`) | `ASM-003` (`TC-FIN-013`) | `TC-SET-002`, `TC-FIN-013` |
| `FEAT-13-01` | Route allowlist sanitizer | `dedup_key UNIQUE` idempotent insert | Unread count badge + deep-link navigation | `SCR-036` Inbox tab, `UndoSnackbar` clear | Deduplication | `TC-NOT-001`, `TC-BUD-002` |
| `FEAT-13-02` | Future trigger date & privacy sanitizer | Queries due rules/cards/debts/subs | Schedules/cancels via `NotificationSchedulerPort` | `SCR-036` Prefs tab + permission denied banner | N/A (OS trigger) | `TC-NOT-002` |
| `FEAT-14-01` | `.fzbak` chunked crypto + plaintext guard | `VACUUM INTO` + `backup_history` | `<=32 MiB` RAM stream, WorkManager offline defer | `SCR-038` `ProgressBar` + offline `StateBanner` | Snapshot integrity | `TC-BAK-001`, `TC-BAK-002`, `TC-BAK-003`, `TC-NAV-002` |
| `FEAT-14-02` | GCM auth tag & schema compat check | `safety.db` swap + `v1->vN` migration | Wrong pass/tamper abort; simulated crash rollback | `SCR-039` preview counts, stack reset to Home | Exact DB balance restore | `TC-BAK-004`, `TC-BAK-005`, `TC-BAK-006` |
| `FEAT-14-03` | Formula escape + range guard | Parameterized filter export stream | Multi-format filtered export + cache cleanup | `SCR-040` Export tab, `ProgressBar` | `BR-FIN-001`, `011` | `TC-BAK-007` |
| `FEAT-14-04` | Column map Zod + dedup fingerprint | Single atomic `TransactionManager` batch | Import recalculates affected account balances | `SCR-040` Import preview (`Total/Ready/Dup/Err`) | `BR-FIN-011`, `012` | `TC-BAK-008` |
| `FEAT-15-01` | `AppPinPolicy` constant-time & backoff | `FORBIDDEN_SECRET_PATTERNS`, `security_events` | `600k` PBKDF2 in SecureStore, persistent cooldown | `SCR-006` lock over sheets, `SCR-042`, `OD-009` | Zero SQLite secret storage | `TC-SEC-001`, `TC-SEC-002`, `TC-SEC-003` |
| `FEAT-15-02` | Hardware availability & state guard | Persists `biometric_enabled` + audit row | Biometric unlock & cancel fallback to PIN | `SCR-005`, `SCR-006`, `SCR-042` switch | PIN fallback parity | `TC-SEC-004` |
| `FEAT-15-03` | `Logger` secret regex redactor | `hide_balances` / `app_switcher_privacy` prefs | `withFlagSecure` native toggle + `allowBackup:false` | Eye icon & `SCR-042` toggles | Mask preserves DB values | `TC-SEC-005` |
| `FEAT-15-04` | Event-type allowlist & redaction | Append-only `security_events` (cap 500) | PIN/lockout/biometric/backup events recorded | `SCR-045` timeline & clear confirm | Zero sensitive detail | `TC-SEC-006` |
| `FEAT-16-01` | `withdrawal <= saved`, status `COMPLETED` | `savings_goals` + `goal_contributions` atomic | Goal contributions never counted as Expense | `SCR-029` progress bars & Goal sheets | `BR-FIN-017` | `TC-SAV-001` |
| `FEAT-17-01` | Assets−Liabilities integer equation | Multi-table active accounts + open debts | Converts multi-currency via `OD-016` snapshot | `SCR-032` negative Net Worth & FX fallback | `BR-FIN-018`, `019` (`TC-FIN-009`) | `TC-NW-001`, `TC-FIN-009`, `TC-CUR-001` |
| `FEAT-18-01` | `<=15 MiB` & MIME allowlist | `attachments` + orphan soft-delete check | App-private copy + SHA-256 tamper verify | `SCR-035` missing-file badge, fullscreen viewer | `NFR-REL-005` | `TC-RCP-001`, `TC-BAK-003` |
| `FEAT-19-01` | `BigInt` weekly/monthly/annual normalizer | `subscriptions` + optional schedule sync | Pausing stops alerts, preserves past tx | `SCR-034` monthly/yearly cost banner | `BR-FIN-011` | `TC-SUB-001` |
| `FEAT-20-01` | `BigInt` % delta + `prior===0` guard | Prior vs current period query | Suppresses `0 -> N` spike (`No NaN%`) | `SCR-030`/`031` callout cards & drilldown | `BR-FIN-001`, `011`, `019` | `TC-INS-001` |
| `FEAT-21-01` | Wildcard `%`/`_` escaper | Indexed multi-join `LIKE` `<=100ms` @ 10k | Searches title, note, cat, tag, contact, amount | `SCR-008` collapsible search + empty clear | `BR-FIN-010` historical match | `TC-SRC-001`, `TC-PERF-001` |
| `FEAT-21-02` | `min <= max`, `from <= to` validator | Composable parameterized SQL builder | Compound Type+Date+Acct+Cat+Tag+Range filters | `SCR-012` modal + removable chips (0 toasts) | `BR-FIN-001`, `010` | `TC-SRC-002`, `TC-TRN-007`, `TC-BAK-007` |
