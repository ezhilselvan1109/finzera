# Database Migration Plan — Finzera

> **Document ID:** `DOC-ARC-010`  
> **Step:** Step 03 / Step 04 Database Implementation & Migration Strategy (`MIG-001` & `MIG-002` **COMPLETED**)  
> **Reference Schema:** [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) · [DATA_MODEL.md](./DATA_MODEL.md)  
> **Blockers:** Zero decision blockers remain (`OD-006`, `OD-016`, `OD-013`, `OD-015` **CLOSED — OWNER APPROVED 2026-12-09**; `PHASE-04` FX Contracts `1`–`4` **CLOSED — OWNER APPROVED 2026-12-10**). `MIG-001` (`v1`, `PHASE-01`) and `MIG-002` (`v2`, `PHASE-04`) are implemented and verified.  
> **Last Updated:** 2026-12-10  

---

## 1. Migration Governance & Execution Protocol

Every migration executes sequentially inside the SQLCipher-keyed connection (`PRAGMA key`, verified `PRAGMA cipher_version`, `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`) managed by `MigrationRunner`:

1. **Startup Reconciliation Check (`NFR-REL-004`):** Before migrations, verify absence of `restore_state.json`; if present, execute automatic safety-snapshot rollback first (`SCR-044`).
2. **Pre-Migration Consistent Snapshot (`NFR-REL-003`):** When `currentUserVersion < TARGET_SCHEMA_VERSION`, create a temporary consistent snapshot via `VACUUM INTO '<cache>/pre_migrate_v<from>_to_v<to>.db'` before modifying schema.
3. **Atomic Migration Execution (`TransactionManager`):** Run `up()` DDL/DML inside `BEGIN IMMEDIATE ... COMMIT` (or `ROLLBACK` on any error), never using `withExclusiveTransactionAsync()` (RUVILO SQLCipher constraint `ADR-004`).
4. **Integrity Gate:** Execute `PRAGMA foreign_key_check` (`0` rows required), record `{ version, name, checksum_sha256, applied_at_utc }` in `schema_migrations`, and update `PRAGMA user_version`.
5. **Post-Restore Forward Compatibility (`NFR-CMP-002`):** Restoring an older `.fzbak` (e.g., `v1` backup into a `v2+` app binary) triggers `MigrationRunner` automatically after atomic DB swap so restored user data upgrades cleanly.

---

## 2. Ordered Migration Sequence (`MIG-001` – `MIG-003`)

| Migration ID | Target `PRAGMA user_version` | Status | Blocking Decision(s) | Scope Summary |
|---|---|---|---|---|
| `MIG-001` | `v1` | **`COMPLETED`** *(Verified in `PHASE-01` & physical `OPPO CPH2269`)* | `OD-006` *(Approved)* | Create all `21` baseline SQLCipher tables, constraints, partial unique indexes, query indexes, and seed system metadata keys (`OD-013` non-rollover: no rollover column needed). |
| `MIG-002` | `v2` | **`COMPLETED`** *(Verified in `PHASE-04`: Node SQLite + live `v1 -> v2` SQLCipher `4.7.0` upgrade on `OPPO CPH2269`)* | `OD-016` *(Approved + Contracts 1–4)* | Multi-currency FX schema (`OD-011`/`OD-016` Option B): local `fx_rates` & `fx_rate_history` stores, immutable tx-date FX snapshots (`applied_fx_numerator/denominator`, `fx_rate_scale`, `fx_effective_date`, `fx_retrieved_utc`, `fx_source`, `fx_provider_name`, `reporting_currency_at_post`, `converted_reporting_minor`), dual-amount cross-currency transfer legs & fees. |
| `MIG-003` | `v3` | **`COMPLETED`** *(2026-12-13 — Implemented in [`0003_phase08_backup_import.ts`](../../src/database/migrations/0003_phase08_backup_import.ts); verified in `fzbakCryptoAndPipeline`, `restoreAndAutoScheduler`, & `securityLogDiagnosticsAndPerf`)* | None (`OD-008`, `OD-009`, `OD-014` Approved) | Widened `backup_history` metadata & scheduler statuses (`SKIPPED_NO_CHANGES`, `DEFERRED_OFFLINE`, `DEFERRED_WIFI_ONLY`), added persistent `import_history` table, and created covering `idx_tx_active_type_date` (`10k`/`50k` transaction performance). |

---

## 3. Detailed Migration Specifications

### `MIG-001` — Core Encrypted Personal Finance Foundation (`v0 -> v1`)
- **Migration ID:** `MIG-001` | **Target Version:** `1` | **Status:** **`COMPLETED`** *(Implemented & verified in `PHASE-01`)*
- **Purpose:** Establish the single-user local encrypted schema covering all 21 justified entities from [DATABASE_DESIGN.md](./DATABASE_DESIGN.md) using hand-written typed repositories (`OD-006`) and strict non-rollover `budgets` (`OD-013`).
- **Tables Affected (21):**
  1. Foundation & Config: `schema_migrations`, `app_settings`
  2. Classification & Containers: `accounts`, `categories`, `tags`, `contacts`
  3. Core Ledger: `transactions`, `transaction_splits`, `transaction_tags`, `attachments`
  4. Planning & Debts: `scheduled_transactions`, `budgets`, `budget_categories`, `debts`, `debt_repayments`
  5. Wealth & Recurring: `savings_goals`, `goal_contributions`, `subscriptions`
  6. Platform Audit: `notifications`, `backup_history`, `security_events`
- **Indexes & Unique Constraints Created:**
  - `ux_accounts_active_name ON accounts(lower(trim(name))) WHERE is_archived = 0`
  - `idx_accounts_type_archived ON accounts(account_type, is_archived)`
  - `ux_categories_active_name ON categories(tx_type, COALESCE(parent_id,'ROOT'), lower(trim(name))) WHERE is_archived = 0`
  - `idx_categories_type_parent ON categories(tx_type, parent_id, is_archived)`
  - `ux_tags_name ON tags(lower(trim(name)))`
  - `idx_tx_tags_tag ON transaction_tags(tag_id, transaction_id)`
  - `idx_contacts_name ON contacts(is_archived, name COLLATE NOCASE)`
  - `ux_tx_scheduled_occurrence ON transactions(scheduled_transaction_id, occurrence_date) WHERE scheduled_transaction_id IS NOT NULL AND deleted_at_utc IS NULL`
  - `idx_tx_active_date`, `idx_tx_account_date`, `idx_tx_to_account_date`, `idx_tx_category_date`, `idx_tx_type_date`, `idx_tx_parent`
  - `idx_splits_tx`, `idx_splits_cat`, `idx_sched_due`, `idx_debts_status`, `idx_repay_debt`, `idx_attach_tx`
  - `notifications.dedup_key` unique index
- **Up Migration Behavior:** Executes deterministic DDL (`CREATE TABLE IF NOT EXISTS ...`, `CREATE INDEX IF NOT EXISTS ...`); seeds initial `app_settings` defaults (`onboarding_completed = 0`, `schema_initialized = 1`). Default Expense/Income categories are seeded atomically on onboarding completion (`FEAT-01-02` / `FEAT-07-01`) so backup restore on `SCR-002` doesn't collide with seeded IDs.
- **Rollback / Recovery Strategy:** On failure during `v0 -> v1`, `TransactionManager` issues `ROLLBACK`; fresh DB file is closed and deleted before retry (`SCR-044`).
- **Data Preservation:** Fresh database creation (`v0 -> v1`).
- **Validation Tests:** `TC-FND-001`, `TC-FND-002`, `TC-FND-003` (verify all 21 tables, `CHECK` constraints reject invalid `amount_minor <= 0` or `tx_type`, `PRAGMA foreign_key_check === 0`, partial unique indexes allow re-creating archived category/account name).

---

### `MIG-002` — Multi-Currency V1 & Dual-Valuation FX Snapshot Extension (`v1 -> v2`)
- **Migration ID:** `MIG-002` | **Target Version:** `2` | **Status:** **`COMPLETED`** *(2026-12-10 — Implemented in [`0002_fx_multi_currency.ts`](../../src/database/migrations/0002_fx_multi_currency.ts); live `v1 -> v2` upgrade verified on `OPPO CPH2269` & Jest `mig002AndFxRepository.test.ts`)*
- **Purpose:** Fulfill owner-approved multi-currency v1 scope (`OD-011`, `OD-012`, `OD-016` Option B, `PR-026`, `FR-CUR-001`, `BR-FIN-019`) while preserving full backward compatibility for `v1` records.
- **Ratified Dual-Valuation Schema Capabilities (`OD-016` Option B):**
  1. `app_settings`: Persist `reporting_currency_code` and `reporting_currency_minor_units` alongside `default_account_currency_code`.
  2. **Current Account-Balance Valuation Store (`fx_rates`):** Stores `(id, base_currency, quote_currency, rate_numerator, rate_denominator_or_scale, effective_date, retrieval_timestamp_utc, source ['MANUAL'|'CACHED_REFRESH'])` for Home, Net Cash/Card Balance (`OD-012`), and current Net Worth lookups without rewriting historical transaction snapshots. *(Exact current-balance refresh cadence & multi-source precedence rule specified as pre-coding contract before `PHASE-04` coding.)*
  3. **Transaction-Date Immutable FX Snapshot (`transactions` additive columns):**
     - Dual-amount cross-currency transfer legs (`to_amount_minor` alongside source `amount_minor`) + optional explicit transfer fee classification (`fee_minor`, `fee_currency_code`).
     - Immutable conversion snapshot metadata (`applied_fx_numerator`, `applied_fx_scale`, `fx_effective_date`, `fx_retrieved_utc`, `fx_source`, `reporting_currency_at_post`, `converted_reporting_minor`) used exclusively by historical transaction-date reports, refunds, edits, and reversals (`BR-FIN-019 §6`).
  4. `budgets`, `debts`, `savings_goals`: Explicit currency scoping (`currency_code`) ensuring fixed-point `BigInt` half-up conversion (`0/2/3`-decimal ISO-4217 currencies) and blocking raw mixed-currency addition (`BR-FIN-019 §2`).
- **Up Migration Behavior:** Non-destructive `ALTER TABLE ... ADD COLUMN` + `CREATE TABLE fx_rates`; backfills `to_amount_minor = amount_minor` for existing same-currency `TRANSFER` rows and snapshots reporting currency onto existing rows cleanly without altering stored `amount_minor` (`ASM-003`).
- **Rollback / Recovery Strategy:** Restore pre-migration `VACUUM INTO` snapshot created automatically by `MigrationRunner`.
- **Data Preservation Requirements:** Zero mutation of historical `transactions.amount_minor`, `transactions.currency_code`, `accounts.current_balance_minor`, or `accounts.outstanding_minor`.
- **Validation Tests:** `TC-CUR-001`, `TC-FIN-013`, `TC-FIN-014`, `TC-BAK-004` (restore `v1` backup into `v2` schema).

---

### `MIG-003` — Conditional Search & Performance Index Reserve (`v2 -> v3`)
- **Migration ID:** `MIG-003` | **Target Version:** `3` | **Status:** `NOT_STARTED` *(Zero budget rollover column needed per `OD-013` Option A approval)*
- **Purpose:** Add composite covering or `FTS5` search indexes ONLY if `10,000`-row benchmark (`TC-PERF-001`) exceeds latency bounds (`<=100ms` ledger / `<=250ms` analysis).
- **Rollback / Recovery Strategy:** Pre-migration `VACUUM INTO` snapshot; pure additive indexes/nullable defaults require zero destructive drops.

---

## 4. Feature-to-Database Entity Governance Matrix

| Feature Cluster | Primary Tables Read/Written | Foreign Keys & Integrity Rules | Transaction Boundary (`BEGIN IMMEDIATE`) | Soft Delete / Archive Rule | Backup & Security Constraints |
|---|---|---|---|---|---|
| `M01` Foundation & Config (`FEAT-01-01..03`, `M12`) | `schema_migrations`, `app_settings`, `categories` (seed) | Seed categories check valid hierarchy | Seed runs atomically at onboarding finish (`FEAT-01-02`) | `app_settings` overwrites key JSON | `FORBIDDEN_SECRET_PATTERNS` rejects any pin/token/key write (`NFR-SEC-002`) |
| `M05` Accounts & Cards (`FEAT-05-01..05`) | `accounts`, `transactions` (`ADJUSTMENT`) | `transactions.account_id -> accounts(id) ON DELETE RESTRICT` | Adjustment inserts `ADJUSTMENT` tx + updates balance atomically | `is_archived = 1`; hard delete blocked if referenced | Non-zero archive requires confirmation; `.fzbak` preserves archived rows |
| `M07/M08` Categories & Tags (`FEAT-07-01..02`, `FEAT-08-01`) | `categories`, `tags`, `transaction_tags` | `categories.parent_id -> categories(id)`; `transaction_tags` cascades on tag delete | Tag merge/delete cleans junction rows atomically | Categories archive (`is_archived = 1`, `BR-FIN-010`); tags hard-delete junctions | Historical category icons/colors remain intact in backups |
| `M03` Core Ledger (`FEAT-03-01..07`) | `transactions`, `transaction_splits`, `transaction_tags`, `attachments`, `accounts` | `parent_transaction_id -> transactions(id)`; `SUM(splits) === amount_minor` | Multi-table create/edit/delete/refund wrapped in 1 `TransactionManager` block | Soft-delete (`deleted_at_utc`); triggers atomic reversal (`BR-FIN-009`) | Debt-linked rows locked against direct edit (`BR-FIN-015`); zero `REAL` floats |
| `M04/M19` Scheduled & Subscriptions (`FEAT-04-01..02`, `FEAT-19-01`) | `scheduled_transactions`, `subscriptions`, `transactions` | Partial unique `(scheduled_transaction_id, occurrence_date)` | Auto-post writes `transactions` + updates balance + bumps `next_due_date` atomically | Pause/Completed lifecycle | Idempotency index prevents duplicate posting on concurrent launches |
| `M06` Budgets (`FEAT-06-01..02`) | `budgets`, `budget_categories`, `transactions`, `transaction_splits`, `notifications` | `budget_categories` `ON DELETE CASCADE` to `budgets`, `RESTRICT` to `categories` | Budget write updates `budgets` + `budget_categories` atomically | Toggle `is_active = 0` or delete budget (never touches tx) | `limit_minor > 0`; spent calculated dynamically (`EXPENSE + splits - REFUND`) |
| `M09` Debts & Contacts (`FEAT-09-01..03`) | `contacts`, `debts`, `debt_repayments`, `transactions`, `accounts` | `debts.principal_tx_id`, `debt_repayments.ledger_tx_id -> transactions(id)` | Create debt/repayment writes debt + linked ledger tx + account delta atomically | Contacts archive (`is_archived = 1`); debts/repayments soft-delete + reverse | Protects linked ledger rows via `BR-FIN-015` |
| `M16/M18` Goals & Receipts (`FEAT-16-01`, `FEAT-18-01`) | `savings_goals`, `goal_contributions`, `attachments` | `goal_contributions` -> `savings_goals`; `attachments.transaction_id` | Goal contribution updates `saved_minor` + inserts contribution row atomically | Attachments use `deleted_at_utc` + orphan file cleanup; goals archive | `MAX_ATTACHMENT_SIZE_BYTES = 15 MiB` + `sha256_hex`; attachments optionally bundled in `.fzbak` |
| `M13/M14/M15` Platform Audit (`FEAT-13`, `14`, `15`) | `notifications`, `backup_history`, `security_events` | `notifications.dedup_key UNIQUE` | Append/update single audit row (`security_events` pruned to 500 latest) | Audit retention capped (`security_events`) or read-marked | PIN verifier/KDF salt & Drive credentials live ONLY in `expo-secure-store`, NEVER SQLite |
