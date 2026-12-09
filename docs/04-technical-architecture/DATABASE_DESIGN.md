# Database Design — Finzera

> **Document ID:** `DOC-ARC-003`  
> **Engine:** SQLite 3 + SQLCipher AES-256 (`expo-sqlite` with `useSQLCipher: true`)  
> **Status:** Draft (Step 01 — Schema Specification Only; No DB Code Created)  
> **Last Updated:** 2026-12-09  

---

## 1. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    accounts ||--o{ transactions : "primary account"
    accounts ||--o{ transactions : "transfer destination"
    categories ||--o{ categories : "parent subcategory"
    categories ||--o{ transactions : "classifies"
    transactions ||--o{ transactions : "parent refund link"
    transactions ||--o{ transaction_splits : "splits into"
    categories ||--o{ transaction_splits : "classifies split"
    tags ||--o{ transaction_tags : "tagged"
    transactions ||--o{ transaction_tags : "has tags"
    contacts ||--o{ transactions : "optional counterparty"
    contacts ||--o{ debts : "debt counterparty"
    accounts ||--o{ debts : "principal account"
    debts ||--o{ debt_repayments : "repaid via"
    accounts ||--o{ debt_repayments : "settlement account"
    transactions ||--o{ attachments : "has receipts"
    budgets ||--o{ budget_categories : "scopes"
    categories ||--o{ budget_categories : "included in"
    accounts ||--o{ scheduled_transactions : "source account"
    categories ||--o{ scheduled_transactions : "default category"
    scheduled_transactions ||--o{ transactions : "posts"
    accounts ||--o{ savings_goals : "linked account"
    savings_goals ||--o{ goal_contributions : "funded by"
    accounts ||--o{ goal_contributions : "from account"
    accounts ||--o{ subscriptions : "billed to"
    categories ||--o{ subscriptions : "categorized as"
    scheduled_transactions ||--o{ subscriptions : "optional schedule"
```

---

## 2. Database Engine & Connection Pragmas

Inherited and verified from RUVILO (`ExpoSQLiteClient.ts`, `TransactionManager.ts`):
- `PRAGMA key = "x'<64-char-hex>'";` (must execute before any statement)
- `PRAGMA cipher_version;` (fail-closed verification that SQLCipher is active)
- `PRAGMA foreign_keys = ON;`
- `PRAGMA journal_mode = WAL;`
- **Transaction Consistency:** All multi-statement mutations serialize through `TransactionManager.runInTransaction()` using `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` on the single keyed connection (never `withExclusiveTransactionAsync()`).

---

## 3. Justified Schema Tables (21 Tables)

### 3.1 `schema_migrations`
Tracks applied sequential migrations (`version INTEGER PRIMARY KEY`, `name TEXT NOT NULL`, `checksum_sha256 TEXT NOT NULL`, `applied_at_utc TEXT NOT NULL`) paired with `PRAGMA user_version`.

### 3.2 `app_settings`
Singleton / key-value configuration (`key TEXT PRIMARY KEY`, `value_json TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`). Stores onboarding completion, display name, primary `currency_code`, `currency_minor_units`, date/time/decimal formats, `week_starts_on`, `default_tx_view`, `theme_mode`, `accent_color`, `auto_lock_seconds`, `hide_balances`, `flag_secure_enabled`, notification toggles, and backup preferences.

### 3.3 `accounts`
Represents Bank Accounts, Cash/Digital Wallets, and Credit Cards.
- **PK:** `id TEXT PRIMARY KEY` (UUID v4)
- **Columns:** `name TEXT NOT NULL`, `account_type TEXT NOT NULL CHECK (account_type IN ('BANK','WALLET','CREDIT_CARD'))`, `currency_code TEXT NOT NULL DEFAULT 'INR'`, `currency_minor_units INTEGER NOT NULL DEFAULT 2`, `opening_balance_minor INTEGER NOT NULL DEFAULT 0`, `current_balance_minor INTEGER NOT NULL DEFAULT 0`, `outstanding_minor INTEGER NOT NULL DEFAULT 0`, `credit_limit_minor INTEGER NULL`, `statement_day INTEGER NULL CHECK (statement_day BETWEEN 1 AND 31)`, `due_day INTEGER NULL CHECK (due_day BETWEEN 1 AND 31)`, `institution_name TEXT NULL`, `last_4_digits TEXT NULL`, `icon_name TEXT NOT NULL`, `color_hex TEXT NOT NULL`, `is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1))`, `archived_at_utc TEXT NULL`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **Constraints / Indexes:** `UNIQUE(name COLLATE NOCASE)` for active accounts via partial unique index `CREATE UNIQUE INDEX ux_accounts_active_name ON accounts(lower(trim(name))) WHERE is_archived = 0`; `idx_accounts_type_archived ON accounts(account_type, is_archived)`.
- **Financial Rule:** For `BANK`/`WALLET`, `current_balance_minor` holds asset balance (`outstanding_minor = 0`). For `CREDIT_CARD`, `outstanding_minor` holds owed liability (`current_balance_minor = 0`).

### 3.4 `categories`
Hierarchical Expense & Income categories (`parent_id = NULL` for parent, `parent_id -> categories(id)` for 1-level subcategory).
- **PK:** `id TEXT PRIMARY KEY`
- **Columns:** `parent_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `name TEXT NOT NULL`, `tx_type TEXT NOT NULL CHECK (tx_type IN ('EXPENSE','INCOME'))`, `icon_name TEXT NOT NULL`, `color_hex TEXT NOT NULL`, `sort_order INTEGER NOT NULL DEFAULT 0`, `is_system INTEGER NOT NULL DEFAULT 0`, `is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1))`, `archived_at_utc TEXT NULL`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **Unique & Indexes:** Partial unique index on `(tx_type, COALESCE(parent_id,'ROOT'), lower(trim(name))) WHERE is_archived = 0`; `idx_categories_type_parent ON categories(tx_type, parent_id, is_archived)`.

### 3.5 `tags` & `transaction_tags`
- **`tags`:** `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `color_hex TEXT NULL`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`. Unique index on `lower(trim(name))`.
- **`transaction_tags`:** Composite PK `(transaction_id, tag_id)` with `FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE`, `FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE`. Index `idx_tx_tags_tag ON transaction_tags(tag_id, transaction_id)`.

### 3.6 `contacts`
Local counterparties for debts and optional transaction tagging.
- **PK:** `id TEXT PRIMARY KEY`
- **Columns:** `name TEXT NOT NULL`, `phone TEXT NULL`, `email TEXT NULL`, `notes TEXT NULL`, `is_archived INTEGER NOT NULL DEFAULT 0`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **Indexes:** `idx_contacts_name ON contacts(is_archived, name COLLATE NOCASE)`.

### 3.7 `transactions` (Core Immutable-Pattern Soft-Deleted Ledger)
Stores Expenses, Income, Transfers, Partial Refunds, Balance Adjustments, and Debt-Linked Cash Movements.
- **PK:** `id TEXT PRIMARY KEY`
- **Columns:**
  - `tx_type TEXT NOT NULL CHECK (tx_type IN ('EXPENSE','INCOME','TRANSFER','REFUND','ADJUSTMENT','DEBT_LEND','DEBT_BORROW','DEBT_REPAY_IN','DEBT_REPAY_OUT'))`
  - `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`
  - `signed_delta_minor INTEGER NULL` (used for `ADJUSTMENT` direction +/-)
  - `currency_code TEXT NOT NULL DEFAULT 'INR'`
  - `account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT`
  - `to_account_id TEXT NULL REFERENCES accounts(id) ON DELETE RESTRICT` (`NOT NULL` required when `tx_type = 'TRANSFER'`)
  - `category_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT`
  - `subcategory_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT`
  - `parent_transaction_id TEXT NULL REFERENCES transactions(id) ON DELETE RESTRICT` (for `REFUND` link)
  - `scheduled_transaction_id TEXT NULL REFERENCES scheduled_transactions(id) ON DELETE SET NULL`
  - `occurrence_date TEXT NULL` (`YYYY-MM-DD` for idempotency)
  - `contact_id TEXT NULL REFERENCES contacts(id) ON DELETE SET NULL`
  - `debt_id TEXT NULL REFERENCES debts(id) ON DELETE RESTRICT`
  - `is_split INTEGER NOT NULL DEFAULT 0 CHECK (is_split IN (0,1))`
  - `tx_date TEXT NOT NULL` (`YYYY-MM-DD`)
  - `tx_time TEXT NOT NULL` (`HH:mm:ss`)
  - `title TEXT NULL` (short description, `<= 200` chars)
  - `notes TEXT NULL`
  - `deleted_at_utc TEXT NULL` (**Soft Delete**)
  - `created_at_utc TEXT NOT NULL`
  - `updated_at_utc TEXT NOT NULL`
- **Constraints & Indexes:**
  - `CHECK (tx_type <> 'TRANSFER' OR (to_account_id IS NOT NULL AND to_account_id <> account_id))`
  - Partial unique idempotency index: `CREATE UNIQUE INDEX ux_tx_scheduled_occurrence ON transactions(scheduled_transaction_id, occurrence_date) WHERE scheduled_transaction_id IS NOT NULL AND deleted_at_utc IS NULL;`
  - Query performance indexes:
    - `idx_tx_active_date ON transactions(deleted_at_utc, tx_date DESC, tx_time DESC)`
    - `idx_tx_account_date ON transactions(account_id, deleted_at_utc, tx_date DESC)`
    - `idx_tx_to_account_date ON transactions(to_account_id, deleted_at_utc, tx_date DESC)`
    - `idx_tx_category_date ON transactions(category_id, deleted_at_utc, tx_date DESC)`
    - `idx_tx_type_date ON transactions(tx_type, deleted_at_utc, tx_date DESC)`
    - `idx_tx_parent ON transactions(parent_transaction_id) WHERE parent_transaction_id IS NOT NULL`

### 3.8 `transaction_splits`
Child category allocations for `is_split = 1` expenses.
- **PK:** `id TEXT PRIMARY KEY`
- **Columns:** `transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE`, `category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `subcategory_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `note TEXT NULL`, `created_at_utc TEXT NOT NULL`.
- **Index:** `idx_splits_tx ON transaction_splits(transaction_id)`, `idx_splits_cat ON transaction_splits(category_id)`.

### 3.9 `scheduled_transactions`
Recurring rules for Expenses, Income, Transfers, or Reminders.
- **PK:** `id TEXT PRIMARY KEY`
- **Columns:** `title TEXT NOT NULL`, `tx_type TEXT NOT NULL CHECK (tx_type IN ('EXPENSE','INCOME','TRANSFER'))`, `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT`, `to_account_id TEXT NULL REFERENCES accounts(id) ON DELETE RESTRICT`, `category_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `subcategory_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `frequency TEXT NOT NULL CHECK (frequency IN ('DAILY','WEEKLY','MONTHLY','YEARLY','CUSTOM'))`, `interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count >= 1)`, `day_of_month INTEGER NULL`, `start_date TEXT NOT NULL`, `end_date TEXT NULL`, `next_due_date TEXT NOT NULL`, `execution_mode TEXT NOT NULL CHECK (execution_mode IN ('AUTO_POST','REMINDER_ONLY'))`, `reminder_days_before INTEGER NOT NULL DEFAULT 0`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','COMPLETED'))`, `notes TEXT NULL`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **Index:** `idx_sched_due ON scheduled_transactions(status, next_due_date)`.

### 3.10 `budgets` & `budget_categories`
- **`budgets`:** `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `limit_minor INTEGER NOT NULL CHECK (limit_minor > 0)`, `period_type TEXT NOT NULL CHECK (period_type IN ('WEEKLY','MONTHLY','YEARLY','CUSTOM'))`, `start_date TEXT NOT NULL`, `end_date TEXT NULL`, `alert_50 INTEGER NOT NULL DEFAULT 1`, `alert_75 INTEGER NOT NULL DEFAULT 1`, `alert_90 INTEGER NOT NULL DEFAULT 1`, `alert_100 INTEGER NOT NULL DEFAULT 1`, `is_active INTEGER NOT NULL DEFAULT 1`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **`budget_categories`:** Composite PK `(budget_id, category_id)` (`FOREIGN KEY` to `budgets(id) ON DELETE CASCADE` and `categories(id) ON DELETE RESTRICT`). Empty child rows = **Overall Budget** across all Expense categories.

### 3.11 `debts` & `debt_repayments`
- **`debts`:** `id TEXT PRIMARY KEY`, `contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE RESTRICT`, `direction TEXT NOT NULL CHECK (direction IN ('LENDING','BORROWING'))`, `principal_minor INTEGER NOT NULL CHECK (principal_minor > 0)`, `remaining_minor INTEGER NOT NULL CHECK (remaining_minor >= 0 AND remaining_minor <= principal_minor)`, `account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT`, `principal_tx_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT`, `debt_date TEXT NOT NULL`, `due_date TEXT NULL`, `status TEXT NOT NULL CHECK (status IN ('OPEN','PARTIALLY_REPAID','SETTLED'))`, `note TEXT NULL`, `deleted_at_utc TEXT NULL`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **`debt_repayments`:** `id TEXT PRIMARY KEY`, `debt_id TEXT NOT NULL REFERENCES debts(id) ON DELETE RESTRICT`, `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT`, `ledger_tx_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT`, `repayment_date TEXT NOT NULL`, `note TEXT NULL`, `deleted_at_utc TEXT NULL`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **Indexes:** `idx_debts_status ON debts(deleted_at_utc, direction, status)`, `idx_repay_debt ON debt_repayments(debt_id, deleted_at_utc)`.

### 3.12 `attachments`
Receipt images/PDFs stored in app-private storage (`MAX_ATTACHMENT_SIZE_BYTES = 15 MiB`).
- **PK:** `id TEXT PRIMARY KEY`
- **Columns:** `transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT`, `relative_path TEXT NOT NULL`, `file_name TEXT NULL`, `mime_type TEXT NOT NULL`, `file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0)`, `sha256_hex TEXT NOT NULL`, `deleted_at_utc TEXT NULL`, `created_at_utc TEXT NOT NULL`.
- **Index:** `idx_attach_tx ON attachments(transaction_id, deleted_at_utc)`.

### 3.13 `savings_goals` & `goal_contributions`
- **`savings_goals`:** `id TEXT PRIMARY KEY`, `name TEXT NOT NULL`, `target_minor INTEGER NOT NULL CHECK (target_minor > 0)`, `saved_minor INTEGER NOT NULL DEFAULT 0 CHECK (saved_minor >= 0)`, `target_date TEXT NULL`, `linked_account_id TEXT NULL REFERENCES accounts(id) ON DELETE SET NULL`, `icon_name TEXT NOT NULL`, `color_hex TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','COMPLETED','ARCHIVED'))`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.
- **`goal_contributions`:** `id TEXT PRIMARY KEY`, `goal_id TEXT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE`, `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `direction TEXT NOT NULL CHECK (direction IN ('CONTRIBUTION','WITHDRAWAL'))`, `account_id TEXT NULL REFERENCES accounts(id) ON DELETE SET NULL`, `contribution_date TEXT NOT NULL`, `note TEXT NULL`, `created_at_utc TEXT NOT NULL`.

### 3.14 `subscriptions`
- **PK:** `id TEXT PRIMARY KEY`
- **Columns:** `service_name TEXT NOT NULL`, `amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)`, `billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('WEEKLY','MONTHLY','YEARLY'))`, `account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT`, `category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`, `scheduled_transaction_id TEXT NULL REFERENCES scheduled_transactions(id) ON DELETE SET NULL`, `next_billing_date TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','CANCELLED'))`, `reminder_days_before INTEGER NOT NULL DEFAULT 2`, `notes TEXT NULL`, `created_at_utc TEXT NOT NULL`, `updated_at_utc TEXT NOT NULL`.

### 3.15 `notifications`, `backup_history`, `security_events`
- **`notifications`:** `id TEXT PRIMARY KEY`, `category TEXT NOT NULL CHECK (category IN ('BUDGET','SCHEDULED','CREDIT_CARD','DEBT','SUBSCRIPTION','DAILY_REMINDER','BACKUP'))`, `title TEXT NOT NULL`, `body TEXT NOT NULL`, `dedup_key TEXT NULL UNIQUE`, `target_route TEXT NULL`, `target_params_json TEXT NULL`, `is_read INTEGER NOT NULL DEFAULT 0`, `triggered_at_utc TEXT NOT NULL`.
- **`backup_history`:** `id TEXT PRIMARY KEY`, `destination TEXT NOT NULL CHECK (destination IN ('GOOGLE_DRIVE','LOCAL_FILE'))`, `trigger_type TEXT NOT NULL CHECK (trigger_type IN ('MANUAL','AUTO_SCHEDULE'))`, `archive_name TEXT NOT NULL`, `drive_file_id TEXT NULL`, `size_bytes INTEGER NOT NULL DEFAULT 0`, `include_attachments INTEGER NOT NULL DEFAULT 1`, `status TEXT NOT NULL CHECK (status IN ('IN_PROGRESS','SUCCEEDED','FAILED'))`, `error_message TEXT NULL`, `started_at_utc TEXT NOT NULL`, `completed_at_utc TEXT NULL`.
- **`security_events`:** `id TEXT PRIMARY KEY`, `event_type TEXT NOT NULL`, `detail TEXT NULL`, `occurred_at_utc TEXT NOT NULL`. (Append-only local audit log; retained capped at e.g. latest 500 events.)

---

## 4. Soft Deletion, Migration & Data Retention Policies

1. **Soft Deletion (`deleted_at_utc`):** Financial transactions, debts, debt repayments, and attachments use `deleted_at_utc` rather than hard `DELETE` so audit consistency, reversal validation, and undo/orphan cleanup stay deterministic. Every active query MUST filter `deleted_at_utc IS NULL`.
2. **Archiving (`is_archived`):** Accounts, Categories, Contacts, and Goals use `is_archived = 1` (or `status = 'ARCHIVED'`) so historical records retain intact foreign-key references (`ON DELETE RESTRICT`).
3. **Database Migrations:** Sequential integer versions (`PRAGMA user_version`), pre-migration `VACUUM INTO` snapshot in cache, checksum tracking in `schema_migrations`, mandatory `PRAGMA foreign_key_check` inside `TransactionManager` before version bump.
4. **Data Retention:** Financial records live indefinitely on-device under user control. Temporary export files in `Paths.cache` are purged on boot; orphan soft-deleted attachment files are pruned cleanly after backup or explicit retention window (e.g., 30 days or immediate on confirmed delete).


## 5. Multi-Currency V1 — Approved Scope and Schema Gap

**Owner-approved scope (OD-011, 2026-12-09):** Multi-currency support is required in v1.

The existing `accounts.currency_code`, `accounts.currency_minor_units`, and `transactions.currency_code` fields preserve account and transaction currencies. They do not yet fully specify deterministic FX conversion, cross-currency transfers, reporting-currency aggregation, rate history, fees, or rounding.

### Required schema capabilities for Step 03

- Persist a user-selected reporting currency in `app_settings`.
- Preserve the account currency and minor-unit precision on every account.
- Preserve original transaction currency and original amount minor units.
- Persist an immutable FX rate snapshot when conversion is applied, including rate direction, precision/representation, effective timestamp, and source/manual-entry metadata.
- For cross-currency transfers, preserve both source debit amount and destination credit amount, applied rate, and any explicit fee as a separately classified amount.
- Ensure refunds and edits/deletions reverse the original FX effects using the original conversion snapshot rather than today's rate.
- Support per-currency subtotals and reporting-currency consolidated totals.

**Schema status:** These are approved product requirements, not a finalized schema. The exact table/column design and rate source remain OD-016 and must be finalized in Step 03. Do not treat the current 21-table schema as complete for multi-currency implementation.

### Approved Home Balance Formula (OD-012)

`Net Cash/Card Balance (reporting currency) = Σ(converted Bank balances) + Σ(converted Wallet balances) − Σ(converted Credit Card outstanding)`.

Never add raw minor-unit values across different currencies. If a required FX rate is unavailable, show the per-currency breakdown and an explicit unavailable-conversion state rather than inventing or silently substituting a rate.
