import type { LocalDate, UtcIsoTimestamp } from '@core/domain/LocalDate';
import type { SQLiteConnection } from '@database/types';
import type { LedgerTxType } from '@features/transactions/domain/TransactionPolicy';
import type { AttachmentRecord } from '../domain/AttachmentPolicy';

interface AttachmentRow {
  id: string;
  transaction_id: string;
  relative_path: string;
  file_name: string | null;
  mime_type: string;
  file_size_bytes: number;
  sha256_hex: string;
  deleted_at_utc: string | null;
  created_at_utc: string;
}

export interface AttachmentJoinedRow extends AttachmentRow {
  tx_title: string | null;
  tx_date: string;
  tx_type: string;
  amount_minor: number;
  currency_code: string;
  account_name: string;
}

function mapAttachment(row: AttachmentRow): AttachmentRecord {
  return {
    id: row.id,
    transactionId: row.transaction_id,
    relativePath: row.relative_path,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes,
    sha256Hex: row.sha256_hex,
    deletedAtUtc: row.deleted_at_utc as UtcIsoTimestamp | null,
    createdAtUtc: row.created_at_utc as UtcIsoTimestamp,
  };
}

export class AttachmentRepository {
  constructor(private readonly db: SQLiteConnection) {}

  async getById(id: string, conn?: SQLiteConnection): Promise<AttachmentRecord | null> {
    const client = conn ?? this.db;
    const row = await client.getFirstAsync<AttachmentRow>(
      `SELECT id, transaction_id, relative_path, file_name, mime_type, file_size_bytes,
              sha256_hex, deleted_at_utc, created_at_utc
       FROM attachments
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [id]
    );
    return row ? mapAttachment(row) : null;
  }

  async listByTransactionId(
    transactionId: string,
    conn?: SQLiteConnection
  ): Promise<AttachmentRecord[]> {
    const client = conn ?? this.db;
    const rows = await client.getAllAsync<AttachmentRow>(
      `SELECT id, transaction_id, relative_path, file_name, mime_type, file_size_bytes,
              sha256_hex, deleted_at_utc, created_at_utc
       FROM attachments
       WHERE transaction_id = ? AND deleted_at_utc IS NULL
       ORDER BY created_at_utc DESC;`,
      [transactionId]
    );
    return rows.map(mapAttachment);
  }

  async findActiveByTransactionAndSha256(
    transactionId: string,
    sha256Hex: string,
    conn?: SQLiteConnection
  ): Promise<AttachmentRecord | null> {
    const client = conn ?? this.db;
    const row = await client.getFirstAsync<AttachmentRow>(
      `SELECT id, transaction_id, relative_path, file_name, mime_type, file_size_bytes,
              sha256_hex, deleted_at_utc, created_at_utc
       FROM attachments
       WHERE transaction_id = ? AND sha256_hex = ? AND deleted_at_utc IS NULL
       LIMIT 1;`,
      [transactionId, sha256Hex]
    );
    return row ? mapAttachment(row) : null;
  }

  async listAllActiveJoined(
    options: { readonly search?: string; readonly kind?: 'ALL' | 'IMAGE' | 'DOCUMENT' } = {},
    conn?: SQLiteConnection
  ): Promise<
    Array<{
      readonly record: AttachmentRecord;
      readonly txTitle: string | null;
      readonly txDate: LocalDate;
      readonly txType: LedgerTxType;
      readonly amountMinor: number;
      readonly currencyCode: string;
      readonly accountName: string;
    }>
  > {
    const client = conn ?? this.db;
    const clauses = ['att.deleted_at_utc IS NULL', 't.deleted_at_utc IS NULL'];
    const params: (string | number)[] = [];

    if (options.kind === 'IMAGE') {
      clauses.push(`att.mime_type LIKE 'image/%'`);
    } else if (options.kind === 'DOCUMENT') {
      clauses.push(`att.mime_type NOT LIKE 'image/%'`);
    }

    const q = (options.search ?? '').trim();
    if (q.length > 0) {
      const pattern = `%${q}%`;
      clauses.push(
        `(COALESCE(att.file_name, '') LIKE ? COLLATE NOCASE OR COALESCE(t.title, '') LIKE ? COLLATE NOCASE OR acc.name LIKE ? COLLATE NOCASE)`
      );
      params.push(pattern, pattern, pattern);
    }

    const rows = await client.getAllAsync<AttachmentJoinedRow>(
      `SELECT att.id, att.transaction_id, att.relative_path, att.file_name, att.mime_type,
              att.file_size_bytes, att.sha256_hex, att.deleted_at_utc, att.created_at_utc,
              t.title AS tx_title, t.tx_date, t.tx_type, t.amount_minor, t.currency_code,
              acc.name AS account_name
       FROM attachments att
       INNER JOIN transactions t ON t.id = att.transaction_id
       INNER JOIN accounts acc ON acc.id = t.account_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY t.tx_date DESC, att.created_at_utc DESC
       LIMIT 500;`,
      params
    );

    return rows.map((row) => ({
      record: mapAttachment(row),
      txTitle: row.tx_title,
      txDate: row.tx_date as LocalDate,
      txType: row.tx_type as LedgerTxType,
      amountMinor: row.amount_minor,
      currencyCode: row.currency_code,
      accountName: row.account_name,
    }));
  }

  async listAllActive(conn?: SQLiteConnection): Promise<AttachmentRecord[]> {
    const client = conn ?? this.db;
    const rows = await client.getAllAsync<AttachmentRow>(
      `SELECT id, transaction_id, relative_path, file_name, mime_type, file_size_bytes,
              sha256_hex, deleted_at_utc, created_at_utc
       FROM attachments
       WHERE deleted_at_utc IS NULL
       ORDER BY created_at_utc DESC;`
    );
    return rows.map(mapAttachment);
  }

  async listActiveRelativePaths(conn?: SQLiteConnection): Promise<Set<string>> {
    const client = conn ?? this.db;
    const rows = await client.getAllAsync<{ relative_path: string }>(
      `SELECT relative_path FROM attachments WHERE deleted_at_utc IS NULL;`
    );
    return new Set(rows.map((r) => r.relative_path));
  }

  async listAllReferencedRelativePaths(conn?: SQLiteConnection): Promise<Set<string>> {
    const client = conn ?? this.db;
    const rows = await client.getAllAsync<{ relative_path: string }>(
      `SELECT att.relative_path
       FROM attachments att
       INNER JOIN transactions t ON t.id = att.transaction_id
       WHERE att.deleted_at_utc IS NULL;`
    );
    return new Set(rows.map((r) => r.relative_path));
  }

  async insertInConnection(
    conn: SQLiteConnection,
    input: {
      readonly id: string;
      readonly transactionId: string;
      readonly relativePath: string;
      readonly fileName: string | null;
      readonly mimeType: string;
      readonly fileSizeBytes: number;
      readonly sha256Hex: string;
      readonly nowUtc: UtcIsoTimestamp;
    }
  ): Promise<AttachmentRecord> {
    await conn.runAsync(
      `INSERT INTO attachments (
         id, transaction_id, relative_path, file_name, mime_type,
         file_size_bytes, sha256_hex, deleted_at_utc, created_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?);`,
      [
        input.id,
        input.transactionId,
        input.relativePath,
        input.fileName,
        input.mimeType,
        input.fileSizeBytes,
        input.sha256Hex,
        input.nowUtc,
      ]
    );
    const created = await this.getById(input.id, conn);
    if (!created) {
      throw new Error('Failed to load newly inserted attachment record.');
    }
    return created;
  }

  async softDeleteInConnection(
    conn: SQLiteConnection,
    attachmentId: string,
    deletedAtUtc: UtcIsoTimestamp
  ): Promise<void> {
    await conn.runAsync(
      `UPDATE attachments
       SET deleted_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [deletedAtUtc, attachmentId]
    );
  }
}
