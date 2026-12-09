import { nowUtcIso } from '@core/domain/LocalDate';
import type { DatabaseMigration } from './types';

export const migration0001InitialV1Schema: DatabaseMigration = {
  version: 1,
  name: '0001_initial_v1_schema',
  checksumSha256: 'finzera-mig-001-v1-initial-21-tables',
  async up(conn): Promise<void> {
    await conn.execAsync(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        checksum_sha256 TEXT NOT NULL,
        applied_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        account_type TEXT NOT NULL CHECK (account_type IN ('BANK', 'WALLET', 'CREDIT_CARD')),
        currency_code TEXT NOT NULL DEFAULT 'INR',
        currency_minor_units INTEGER NOT NULL DEFAULT 2,
        opening_balance_minor INTEGER NOT NULL DEFAULT 0,
        current_balance_minor INTEGER NOT NULL DEFAULT 0,
        outstanding_minor INTEGER NOT NULL DEFAULT 0,
        credit_limit_minor INTEGER NULL,
        statement_day INTEGER NULL CHECK (statement_day BETWEEN 1 AND 31),
        due_day INTEGER NULL CHECK (due_day BETWEEN 1 AND 31),
        institution_name TEXT NULL,
        last_4_digits TEXT NULL,
        icon_name TEXT NOT NULL,
        color_hex TEXT NOT NULL,
        is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
        archived_at_utc TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS ux_accounts_active_name
        ON accounts(lower(trim(name))) WHERE is_archived = 0;

      CREATE INDEX IF NOT EXISTS idx_accounts_type_archived
        ON accounts(account_type, is_archived);

      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        parent_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        name TEXT NOT NULL,
        tx_type TEXT NOT NULL CHECK (tx_type IN ('EXPENSE', 'INCOME')),
        icon_name TEXT NOT NULL,
        color_hex TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
        is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
        archived_at_utc TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS ux_categories_active_name
        ON categories(tx_type, COALESCE(parent_id, 'ROOT'), lower(trim(name)))
        WHERE is_archived = 0;

      CREATE INDEX IF NOT EXISTS idx_categories_type_parent
        ON categories(tx_type, parent_id, is_archived);

      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color_hex TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS ux_tags_name
        ON tags(lower(trim(name)));

      CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NULL,
        email TEXT NULL,
        notes TEXT NULL,
        is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_contacts_name
        ON contacts(is_archived, name COLLATE NOCASE);

      CREATE TABLE IF NOT EXISTS scheduled_transactions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        tx_type TEXT NOT NULL CHECK (tx_type IN ('EXPENSE', 'INCOME', 'TRANSFER')),
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        to_account_id TEXT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        category_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        subcategory_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        frequency TEXT NOT NULL CHECK (frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM')),
        interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count >= 1),
        day_of_month INTEGER NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NULL,
        next_due_date TEXT NOT NULL,
        execution_mode TEXT NOT NULL CHECK (execution_mode IN ('AUTO_POST', 'REMINDER_ONLY')),
        reminder_days_before INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED')),
        notes TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sched_due
        ON scheduled_transactions(status, next_due_date);

      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        tx_type TEXT NOT NULL CHECK (
          tx_type IN (
            'EXPENSE',
            'INCOME',
            'TRANSFER',
            'REFUND',
            'ADJUSTMENT',
            'DEBT_LEND',
            'DEBT_BORROW',
            'DEBT_REPAY_IN',
            'DEBT_REPAY_OUT'
          )
        ),
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        signed_delta_minor INTEGER NULL,
        currency_code TEXT NOT NULL DEFAULT 'INR',
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        to_account_id TEXT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        category_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        subcategory_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        parent_transaction_id TEXT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
        scheduled_transaction_id TEXT NULL REFERENCES scheduled_transactions(id) ON DELETE SET NULL,
        occurrence_date TEXT NULL,
        contact_id TEXT NULL REFERENCES contacts(id) ON DELETE SET NULL,
        debt_id TEXT NULL REFERENCES debts(id) ON DELETE RESTRICT,
        is_split INTEGER NOT NULL DEFAULT 0 CHECK (is_split IN (0, 1)),
        tx_date TEXT NOT NULL,
        tx_time TEXT NOT NULL,
        title TEXT NULL,
        notes TEXT NULL,
        deleted_at_utc TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL,
        CHECK (
          tx_type <> 'TRANSFER' OR (to_account_id IS NOT NULL AND to_account_id <> account_id)
        )
      );

      CREATE UNIQUE INDEX IF NOT EXISTS ux_tx_scheduled_occurrence
        ON transactions(scheduled_transaction_id, occurrence_date)
        WHERE scheduled_transaction_id IS NOT NULL AND deleted_at_utc IS NULL;

      CREATE INDEX IF NOT EXISTS idx_tx_active_date
        ON transactions(deleted_at_utc, tx_date DESC, tx_time DESC);

      CREATE INDEX IF NOT EXISTS idx_tx_account_date
        ON transactions(account_id, deleted_at_utc, tx_date DESC);

      CREATE INDEX IF NOT EXISTS idx_tx_to_account_date
        ON transactions(to_account_id, deleted_at_utc, tx_date DESC);

      CREATE INDEX IF NOT EXISTS idx_tx_category_date
        ON transactions(category_id, deleted_at_utc, tx_date DESC);

      CREATE INDEX IF NOT EXISTS idx_tx_type_date
        ON transactions(tx_type, deleted_at_utc, tx_date DESC);

      CREATE INDEX IF NOT EXISTS idx_tx_parent
        ON transactions(parent_transaction_id)
        WHERE parent_transaction_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS transaction_splits (
        id TEXT PRIMARY KEY,
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        subcategory_id TEXT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        note TEXT NULL,
        created_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_splits_tx
        ON transaction_splits(transaction_id);

      CREATE INDEX IF NOT EXISTS idx_splits_cat
        ON transaction_splits(category_id);

      CREATE TABLE IF NOT EXISTS transaction_tags (
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY (transaction_id, tag_id)
      );

      CREATE INDEX IF NOT EXISTS idx_tx_tags_tag
        ON transaction_tags(tag_id, transaction_id);

      CREATE TABLE IF NOT EXISTS budgets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        limit_minor INTEGER NOT NULL CHECK (limit_minor > 0),
        period_type TEXT NOT NULL CHECK (period_type IN ('WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM')),
        start_date TEXT NOT NULL,
        end_date TEXT NULL,
        alert_50 INTEGER NOT NULL DEFAULT 1 CHECK (alert_50 IN (0, 1)),
        alert_75 INTEGER NOT NULL DEFAULT 1 CHECK (alert_75 IN (0, 1)),
        alert_90 INTEGER NOT NULL DEFAULT 1 CHECK (alert_90 IN (0, 1)),
        alert_100 INTEGER NOT NULL DEFAULT 1 CHECK (alert_100 IN (0, 1)),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS budget_categories (
        budget_id TEXT NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        PRIMARY KEY (budget_id, category_id)
      );

      CREATE TABLE IF NOT EXISTS debts (
        id TEXT PRIMARY KEY,
        contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE RESTRICT,
        direction TEXT NOT NULL CHECK (direction IN ('LENDING', 'BORROWING')),
        principal_minor INTEGER NOT NULL CHECK (principal_minor > 0),
        remaining_minor INTEGER NOT NULL CHECK (remaining_minor >= 0 AND remaining_minor <= principal_minor),
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        principal_tx_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
        debt_date TEXT NOT NULL,
        due_date TEXT NULL,
        status TEXT NOT NULL CHECK (status IN ('OPEN', 'PARTIALLY_REPAID', 'SETTLED')),
        note TEXT NULL,
        deleted_at_utc TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_debts_status
        ON debts(deleted_at_utc, direction, status);

      CREATE TABLE IF NOT EXISTS debt_repayments (
        id TEXT PRIMARY KEY,
        debt_id TEXT NOT NULL REFERENCES debts(id) ON DELETE RESTRICT,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        ledger_tx_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
        repayment_date TEXT NOT NULL,
        note TEXT NULL,
        deleted_at_utc TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_repay_debt
        ON debt_repayments(debt_id, deleted_at_utc);

      CREATE TABLE IF NOT EXISTS attachments (
        id TEXT PRIMARY KEY,
        transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
        relative_path TEXT NOT NULL,
        file_name TEXT NULL,
        mime_type TEXT NOT NULL,
        file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
        sha256_hex TEXT NOT NULL,
        deleted_at_utc TEXT NULL,
        created_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_attach_tx
        ON attachments(transaction_id, deleted_at_utc);

      CREATE TABLE IF NOT EXISTS savings_goals (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        target_minor INTEGER NOT NULL CHECK (target_minor > 0),
        saved_minor INTEGER NOT NULL DEFAULT 0 CHECK (saved_minor >= 0),
        target_date TEXT NULL,
        linked_account_id TEXT NULL REFERENCES accounts(id) ON DELETE SET NULL,
        icon_name TEXT NOT NULL,
        color_hex TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'ARCHIVED')),
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS goal_contributions (
        id TEXT PRIMARY KEY,
        goal_id TEXT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        direction TEXT NOT NULL CHECK (direction IN ('CONTRIBUTION', 'WITHDRAWAL')),
        account_id TEXT NULL REFERENCES accounts(id) ON DELETE SET NULL,
        contribution_date TEXT NOT NULL,
        note TEXT NULL,
        created_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        service_name TEXT NOT NULL,
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('WEEKLY', 'MONTHLY', 'YEARLY')),
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        scheduled_transaction_id TEXT NULL REFERENCES scheduled_transactions(id) ON DELETE SET NULL,
        next_billing_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'CANCELLED')),
        reminder_days_before INTEGER NOT NULL DEFAULT 2,
        notes TEXT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL CHECK (
          category IN (
            'BUDGET',
            'SCHEDULED',
            'CREDIT_CARD',
            'DEBT',
            'SUBSCRIPTION',
            'DAILY_REMINDER',
            'BACKUP'
          )
        ),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        dedup_key TEXT NULL UNIQUE,
        target_route TEXT NULL,
        target_params_json TEXT NULL,
        is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
        triggered_at_utc TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS backup_history (
        id TEXT PRIMARY KEY,
        destination TEXT NOT NULL CHECK (destination IN ('GOOGLE_DRIVE', 'LOCAL_FILE')),
        trigger_type TEXT NOT NULL CHECK (trigger_type IN ('MANUAL', 'AUTO_SCHEDULE')),
        archive_name TEXT NOT NULL,
        drive_file_id TEXT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        include_attachments INTEGER NOT NULL DEFAULT 1 CHECK (include_attachments IN (0, 1)),
        status TEXT NOT NULL CHECK (status IN ('IN_PROGRESS', 'SUCCEEDED', 'FAILED')),
        error_message TEXT NULL,
        started_at_utc TEXT NOT NULL,
        completed_at_utc TEXT NULL
      );

      CREATE TABLE IF NOT EXISTS security_events (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        detail TEXT NULL,
        occurred_at_utc TEXT NOT NULL
      );
    `);

    const utcNow = nowUtcIso();
    await conn.runAsync(
      `INSERT OR IGNORE INTO app_settings (key, value_json, updated_at_utc) VALUES (?, ?, ?);`,
      ['onboarding_completed', JSON.stringify(0), utcNow]
    );
    await conn.runAsync(
      `INSERT OR IGNORE INTO app_settings (key, value_json, updated_at_utc) VALUES (?, ?, ?);`,
      ['schema_initialized', JSON.stringify(1), utcNow]
    );
  },
};
