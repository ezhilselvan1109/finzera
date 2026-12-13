import type { DatabaseMigration } from './types';

export const migration0003Phase08BackupImport: DatabaseMigration = {
  version: 3,
  name: '0003_phase08_backup_import',
  checksumSha256: 'finzera-mig-003-v3-backup-import-audit',
  async up(conn): Promise<void> {
    await conn.execAsync(`
      CREATE TABLE IF NOT EXISTS backup_history_v3 (
        id TEXT PRIMARY KEY,
        destination TEXT NOT NULL CHECK (destination IN ('GOOGLE_DRIVE', 'LOCAL_FILE')),
        trigger_type TEXT NOT NULL CHECK (trigger_type IN ('MANUAL', 'AUTO_SCHEDULE')),
        archive_name TEXT NOT NULL,
        drive_file_id TEXT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        include_attachments INTEGER NOT NULL DEFAULT 1 CHECK (include_attachments IN (0, 1)),
        status TEXT NOT NULL CHECK (
          status IN (
            'IN_PROGRESS',
            'SUCCEEDED',
            'FAILED',
            'SKIPPED_NO_CHANGES',
            'DEFERRED_OFFLINE',
            'DEFERRED_WIFI_ONLY'
          )
        ),
        error_message TEXT NULL,
        schema_version INTEGER NULL,
        encryption_scheme_version INTEGER NULL,
        plaintext_sha256_hex TEXT NULL,
        started_at_utc TEXT NOT NULL,
        completed_at_utc TEXT NULL
      );

      INSERT INTO backup_history_v3 (
        id,
        destination,
        trigger_type,
        archive_name,
        drive_file_id,
        size_bytes,
        include_attachments,
        status,
        error_message,
        started_at_utc,
        completed_at_utc
      )
      SELECT
        id,
        destination,
        trigger_type,
        archive_name,
        drive_file_id,
        size_bytes,
        include_attachments,
        status,
        error_message,
        started_at_utc,
        completed_at_utc
      FROM backup_history;

      DROP TABLE backup_history;
      ALTER TABLE backup_history_v3 RENAME TO backup_history;

      CREATE INDEX IF NOT EXISTS idx_backup_history_started
        ON backup_history(started_at_utc DESC);

      CREATE TABLE IF NOT EXISTS import_history (
        id TEXT PRIMARY KEY,
        source_format TEXT NOT NULL CHECK (source_format IN ('CSV', 'XLSX', 'JSON')),
        file_name TEXT NOT NULL,
        target_account_id TEXT NULL REFERENCES accounts(id) ON DELETE SET NULL,
        total_rows INTEGER NOT NULL CHECK (total_rows >= 0),
        imported_count INTEGER NOT NULL CHECK (imported_count >= 0),
        skipped_duplicate_count INTEGER NOT NULL CHECK (skipped_duplicate_count >= 0),
        failed_count INTEGER NOT NULL CHECK (failed_count >= 0),
        summary_json TEXT NULL,
        imported_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_import_history_imported
        ON import_history(imported_at_utc DESC);

      CREATE INDEX IF NOT EXISTS idx_tx_active_type_date
        ON transactions(deleted_at_utc, tx_type, tx_date DESC, id DESC);
    `);
  },
};
