import { BaseRepository } from '@database/repositories/BaseRepository';
import type { BackupRecordCounts } from '../domain/BackupManifestPolicy';

export type BackupDestination = 'GOOGLE_DRIVE' | 'LOCAL_FILE';
export type BackupTriggerType = 'MANUAL' | 'AUTO_SCHEDULE';
export type BackupHistoryStatus =
  | 'IN_PROGRESS'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'SKIPPED_NO_CHANGES'
  | 'DEFERRED_OFFLINE'
  | 'DEFERRED_WIFI_ONLY';

export interface BackupHistoryRecord {
  readonly id: string;
  readonly destination: BackupDestination;
  readonly triggerType: BackupTriggerType;
  readonly archiveName: string;
  readonly driveFileId: string | null;
  readonly sizeBytes: number;
  readonly includeAttachments: boolean;
  readonly status: BackupHistoryStatus;
  readonly errorMessage: string | null;
  readonly schemaVersion: number | null;
  readonly encryptionSchemeVersion: number | null;
  readonly plaintextSha256Hex: string | null;
  readonly startedAtUtc: string;
  readonly completedAtUtc: string | null;
}

interface BackupHistorySqlRow {
  id: string;
  destination: BackupDestination;
  trigger_type: BackupTriggerType;
  archive_name: string;
  drive_file_id: string | null;
  size_bytes: number;
  include_attachments: number;
  status: BackupHistoryStatus;
  error_message: string | null;
  schema_version: number | null;
  encryption_scheme_version: number | null;
  plaintext_sha256_hex: string | null;
  started_at_utc: string;
  completed_at_utc: string | null;
}

function mapBackupRow(row: BackupHistorySqlRow): BackupHistoryRecord {
  return {
    id: row.id,
    destination: row.destination,
    triggerType: row.trigger_type,
    archiveName: row.archive_name,
    driveFileId: row.drive_file_id,
    sizeBytes: row.size_bytes,
    includeAttachments: row.include_attachments === 1,
    status: row.status,
    errorMessage: row.error_message,
    schemaVersion: row.schema_version,
    encryptionSchemeVersion: row.encryption_scheme_version,
    plaintextSha256Hex: row.plaintext_sha256_hex,
    startedAtUtc: row.started_at_utc,
    completedAtUtc: row.completed_at_utc,
  };
}

export class BackupHistoryRepository extends BaseRepository {
  private hasV3ColumnsCached: boolean | null = null;

  private async hasV3Columns(): Promise<boolean> {
    if (this.hasV3ColumnsCached !== null) {
      return this.hasV3ColumnsCached;
    }
    const cols = await this.db.getAllAsync<{ name: string }>('PRAGMA table_info(backup_history);');
    this.hasV3ColumnsCached = cols.some((c) => c.name === 'schema_version');
    return this.hasV3ColumnsCached;
  }

  async insertHistoryEntry(entry: {
    readonly id: string;
    readonly destination: BackupDestination;
    readonly triggerType: BackupTriggerType;
    readonly archiveName: string;
    readonly driveFileId?: string | null;
    readonly sizeBytes: number;
    readonly includeAttachments: boolean;
    readonly status: BackupHistoryStatus;
    readonly errorMessage?: string | null;
    readonly schemaVersion?: number | null;
    readonly encryptionSchemeVersion?: number | null;
    readonly plaintextSha256Hex?: string | null;
    readonly startedAtUtc: string;
    readonly completedAtUtc?: string | null;
  }): Promise<BackupHistoryRecord> {
    const useV3 = await this.hasV3Columns();
    await this.txManager.runInTransaction(async (conn) => {
      if (useV3) {
        await conn.runAsync(
          `INSERT INTO backup_history (
            id, destination, trigger_type, archive_name, drive_file_id,
            size_bytes, include_attachments, status, error_message,
            schema_version, encryption_scheme_version, plaintext_sha256_hex,
            started_at_utc, completed_at_utc
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            entry.id,
            entry.destination,
            entry.triggerType,
            entry.archiveName,
            entry.driveFileId ?? null,
            entry.sizeBytes,
            entry.includeAttachments ? 1 : 0,
            entry.status,
            entry.errorMessage ?? null,
            entry.schemaVersion ?? null,
            entry.encryptionSchemeVersion ?? null,
            entry.plaintextSha256Hex ?? null,
            entry.startedAtUtc,
            entry.completedAtUtc ?? null,
          ]
        );
      } else {
        await conn.runAsync(
          `INSERT INTO backup_history (
            id, destination, trigger_type, archive_name, drive_file_id,
            size_bytes, include_attachments, status, error_message,
            started_at_utc, completed_at_utc
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            entry.id,
            entry.destination,
            entry.triggerType,
            entry.archiveName,
            entry.driveFileId ?? null,
            entry.sizeBytes,
            entry.includeAttachments ? 1 : 0,
            entry.status,
            entry.errorMessage ?? null,
            entry.startedAtUtc,
            entry.completedAtUtc ?? null,
          ]
        );
      }
    });

    const created = await this.findById(entry.id);
    if (!created) {
      throw new Error('Failed to load inserted backup_history row.');
    }
    return created;
  }

  async markOutcome(params: {
    readonly id: string;
    readonly status: BackupHistoryStatus;
    readonly archiveName?: string;
    readonly driveFileId?: string | null;
    readonly sizeBytes?: number;
    readonly errorMessage?: string | null;
    readonly schemaVersion?: number | null;
    readonly encryptionSchemeVersion?: number | null;
    readonly plaintextSha256Hex?: string | null;
    readonly completedAtUtc: string;
  }): Promise<void> {
    const useV3 = await this.hasV3Columns();
    await this.txManager.runInTransaction(async (conn) => {
      if (useV3) {
        await conn.runAsync(
          `UPDATE backup_history
           SET status = ?,
               archive_name = COALESCE(?, archive_name),
               drive_file_id = COALESCE(?, drive_file_id),
               size_bytes = COALESCE(?, size_bytes),
               error_message = ?,
               schema_version = COALESCE(?, schema_version),
               encryption_scheme_version = COALESCE(?, encryption_scheme_version),
               plaintext_sha256_hex = COALESCE(?, plaintext_sha256_hex),
               completed_at_utc = ?
           WHERE id = ?;`,
          [
            params.status,
            params.archiveName ?? null,
            params.driveFileId ?? null,
            params.sizeBytes ?? null,
            params.errorMessage ?? null,
            params.schemaVersion ?? null,
            params.encryptionSchemeVersion ?? null,
            params.plaintextSha256Hex ?? null,
            params.completedAtUtc,
            params.id,
          ]
        );
      } else {
        await conn.runAsync(
          `UPDATE backup_history
           SET status = ?,
               archive_name = COALESCE(?, archive_name),
               drive_file_id = COALESCE(?, drive_file_id),
               size_bytes = COALESCE(?, size_bytes),
               error_message = ?,
               completed_at_utc = ?
           WHERE id = ?;`,
          [
            params.status,
            params.archiveName ?? null,
            params.driveFileId ?? null,
            params.sizeBytes ?? null,
            params.errorMessage ?? null,
            params.completedAtUtc,
            params.id,
          ]
        );
      }
    });
  }

  async findById(id: string): Promise<BackupHistoryRecord | null> {
    const row = await this.db.getFirstAsync<BackupHistorySqlRow>(
      `SELECT * FROM backup_history WHERE id = ?;`,
      [id]
    );
    return row ? mapBackupRow(row) : null;
  }

  async listRecent(limit = 25): Promise<BackupHistoryRecord[]> {
    const rows = await this.db.getAllAsync<BackupHistorySqlRow>(
      `SELECT * FROM backup_history ORDER BY started_at_utc DESC, rowid DESC LIMIT ?;`,
      [limit]
    );
    return rows.map(mapBackupRow);
  }

  async findLatestSuccessful(destination?: BackupDestination): Promise<BackupHistoryRecord | null> {
    const row = destination
      ? await this.db.getFirstAsync<BackupHistorySqlRow>(
          `SELECT * FROM backup_history
           WHERE status = 'SUCCEEDED' AND destination = ?
           ORDER BY COALESCE(completed_at_utc, started_at_utc) DESC
           LIMIT 1;`,
          [destination]
        )
      : await this.db.getFirstAsync<BackupHistorySqlRow>(
          `SELECT * FROM backup_history
           WHERE status = 'SUCCEEDED'
           ORDER BY COALESCE(completed_at_utc, started_at_utc) DESC
           LIMIT 1;`
        );
    return row ? mapBackupRow(row) : null;
  }

  async countRecordsForManifest(): Promise<BackupRecordCounts> {
    const row = await this.db.getFirstAsync<{
      accounts: number;
      categories: number;
      tags: number;
      contacts: number;
      transactions: number;
      transaction_splits: number;
      scheduled_transactions: number;
      budgets: number;
      debts: number;
      debt_repayments: number;
      savings_goals: number;
      goal_contributions: number;
      subscriptions: number;
      attachments: number;
      fx_rates: number;
      notifications: number;
    }>(`
      SELECT
        (SELECT count(*) FROM accounts) AS accounts,
        (SELECT count(*) FROM categories) AS categories,
        (SELECT count(*) FROM tags) AS tags,
        (SELECT count(*) FROM contacts) AS contacts,
        (SELECT count(*) FROM transactions) AS transactions,
        (SELECT count(*) FROM transaction_splits) AS transaction_splits,
        (SELECT count(*) FROM scheduled_transactions) AS scheduled_transactions,
        (SELECT count(*) FROM budgets) AS budgets,
        (SELECT count(*) FROM debts) AS debts,
        (SELECT count(*) FROM debt_repayments) AS debt_repayments,
        (SELECT count(*) FROM savings_goals) AS savings_goals,
        (SELECT count(*) FROM goal_contributions) AS goal_contributions,
        (SELECT count(*) FROM subscriptions) AS subscriptions,
        (SELECT count(*) FROM attachments WHERE deleted_at_utc IS NULL) AS attachments,
        (SELECT count(*) FROM fx_rates) AS fx_rates,
        (SELECT count(*) FROM notifications) AS notifications;
    `);

    return {
      accounts: Number(row?.accounts ?? 0),
      categories: Number(row?.categories ?? 0),
      tags: Number(row?.tags ?? 0),
      contacts: Number(row?.contacts ?? 0),
      transactions: Number(row?.transactions ?? 0),
      transactionSplits: Number(row?.transaction_splits ?? 0),
      scheduledTransactions: Number(row?.scheduled_transactions ?? 0),
      budgets: Number(row?.budgets ?? 0),
      debts: Number(row?.debts ?? 0),
      debtRepayments: Number(row?.debt_repayments ?? 0),
      savingsGoals: Number(row?.savings_goals ?? 0),
      goalContributions: Number(row?.goal_contributions ?? 0),
      subscriptions: Number(row?.subscriptions ?? 0),
      attachments: Number(row?.attachments ?? 0),
      fxRates: Number(row?.fx_rates ?? 0),
      notifications: Number(row?.notifications ?? 0),
    };
  }

  async getLatestDataMutationTimestampUtc(): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ max_ts: string | null }>(`
      SELECT max(ts) AS max_ts FROM (
        SELECT max(updated_at_utc) AS ts FROM accounts
        UNION ALL SELECT max(updated_at_utc) FROM categories
        UNION ALL SELECT max(updated_at_utc) FROM transactions
        UNION ALL SELECT max(updated_at_utc) FROM scheduled_transactions
        UNION ALL SELECT max(updated_at_utc) FROM budgets
        UNION ALL SELECT max(updated_at_utc) FROM debts
        UNION ALL SELECT max(updated_at_utc) FROM savings_goals
        UNION ALL SELECT max(updated_at_utc) FROM subscriptions
        UNION ALL SELECT max(created_at_utc) FROM attachments
        UNION ALL SELECT max(updated_at_utc) FROM fx_rates
      );
    `);
    return row?.max_ts ?? null;
  }
}
