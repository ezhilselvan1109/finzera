import { BaseRepository } from '@database/repositories/BaseRepository';

export type ImportSourceFormat = 'CSV' | 'XLSX' | 'JSON';

export interface ImportHistoryRecord {
  readonly id: string;
  readonly sourceFormat: ImportSourceFormat;
  readonly fileName: string;
  readonly targetAccountId: string | null;
  readonly totalRows: number;
  readonly importedCount: number;
  readonly skippedDuplicateCount: number;
  readonly failedCount: number;
  readonly summaryJson: string | null;
  readonly importedAtUtc: string;
}

interface ImportHistorySqlRow {
  id: string;
  source_format: ImportSourceFormat;
  file_name: string;
  target_account_id: string | null;
  total_rows: number;
  imported_count: number;
  skipped_duplicate_count: number;
  failed_count: number;
  summary_json: string | null;
  imported_at_utc: string;
}

function mapRow(r: ImportHistorySqlRow): ImportHistoryRecord {
  return {
    id: r.id,
    sourceFormat: r.source_format,
    fileName: r.file_name,
    targetAccountId: r.target_account_id,
    totalRows: r.total_rows,
    importedCount: r.imported_count,
    skippedDuplicateCount: r.skipped_duplicate_count,
    failedCount: r.failed_count,
    summaryJson: r.summary_json,
    importedAtUtc: r.imported_at_utc,
  };
}

export class ImportHistoryRepository extends BaseRepository {
  async insertRecord(entry: ImportHistoryRecord): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      await conn.runAsync(
        `INSERT INTO import_history (
          id, source_format, file_name, target_account_id, total_rows,
          imported_count, skipped_duplicate_count, failed_count, summary_json, imported_at_utc
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          entry.id,
          entry.sourceFormat,
          entry.fileName,
          entry.targetAccountId,
          entry.totalRows,
          entry.importedCount,
          entry.skippedDuplicateCount,
          entry.failedCount,
          entry.summaryJson,
          entry.importedAtUtc,
        ]
      );
    });
  }

  async listRecent(limit = 20): Promise<ImportHistoryRecord[]> {
    const rows = await this.db.getAllAsync<ImportHistorySqlRow>(
      `SELECT * FROM import_history ORDER BY imported_at_utc DESC, rowid DESC LIMIT ?;`,
      [limit]
    );
    return rows.map(mapRow);
  }
}
