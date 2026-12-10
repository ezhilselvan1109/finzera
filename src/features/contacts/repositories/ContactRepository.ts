import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  mapRawContactRecord,
  type ContactRecord,
  type NormalizedSaveContactInput,
} from '../domain/ContactPolicy';

interface ContactSqlRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  is_archived: number;
  created_at_utc: string;
  updated_at_utc: string;
}

export class ContactRepository extends BaseRepository {
  async listAll(
    options: { readonly includeArchived?: boolean; readonly searchQuery?: string } = {},
    conn: SQLiteConnection = this.db
  ): Promise<ContactRecord[]> {
    const clauses: string[] = [];
    const params: string[] = [];

    if (!options.includeArchived) {
      clauses.push('is_archived = 0');
    }
    if (options.searchQuery && options.searchQuery.trim().length > 0) {
      const q = `%${options.searchQuery.trim().toLowerCase()}%`;
      clauses.push('(lower(name) LIKE ? OR lower(COALESCE(phone, \'\')) LIKE ?)');
      params.push(q, q);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await conn.getAllAsync<ContactSqlRow>(
      `SELECT id, name, phone, email, notes, is_archived, created_at_utc, updated_at_utc
       FROM contacts
       ${whereSql}
       ORDER BY is_archived ASC, name COLLATE NOCASE ASC;`,
      params
    );
    return rows.map(mapRawContactRecord);
  }

  async getById(id: string, conn: SQLiteConnection = this.db): Promise<ContactRecord | null> {
    const row = await conn.getFirstAsync<ContactSqlRow>(
      `SELECT id, name, phone, email, notes, is_archived, created_at_utc, updated_at_utc
       FROM contacts
       WHERE id = ?
       LIMIT 1;`,
      [id]
    );
    return row ? mapRawContactRecord(row) : null;
  }

  async countLinkedDebtsInConnection(conn: SQLiteConnection, contactId: string): Promise<number> {
    const row = await conn.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM debts WHERE contact_id = ? AND deleted_at_utc IS NULL;`,
      [contactId]
    );
    return row?.cnt ?? 0;
  }

  async countAllDebtRowsInConnection(conn: SQLiteConnection, contactId: string): Promise<number> {
    const row = await conn.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM debts WHERE contact_id = ?;`,
      [contactId]
    );
    return row?.cnt ?? 0;
  }

  async createInConnection(
    conn: SQLiteConnection,
    input: NormalizedSaveContactInput,
    nowUtc: string
  ): Promise<ContactRecord> {
    const id = `ctc_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO contacts (id, name, phone, email, notes, is_archived, created_at_utc, updated_at_utc)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?);`,
      [id, input.name, input.phone, input.email, input.notes, nowUtc, nowUtc]
    );
    const created = await this.getById(id, conn);
    if (!created) {
      throw new Error('Created contact could not be loaded.');
    }
    return created;
  }

  async updateInConnection(
    conn: SQLiteConnection,
    id: string,
    input: NormalizedSaveContactInput,
    nowUtc: string
  ): Promise<ContactRecord> {
    await conn.runAsync(
      `UPDATE contacts
       SET name = ?, phone = ?, email = ?, notes = ?, updated_at_utc = ?
       WHERE id = ?;`,
      [input.name, input.phone, input.email, input.notes, nowUtc, id]
    );
    const updated = await this.getById(id, conn);
    if (!updated) {
      throw new Error(`Contact "${id}" could not be loaded after update.`);
    }
    return updated;
  }

  async setArchivedInConnection(
    conn: SQLiteConnection,
    id: string,
    isArchived: boolean,
    nowUtc: string
  ): Promise<void> {
    await conn.runAsync(
      `UPDATE contacts SET is_archived = ?, updated_at_utc = ? WHERE id = ?;`,
      [isArchived ? 1 : 0, nowUtc, id]
    );
  }

  async deleteInConnection(conn: SQLiteConnection, id: string): Promise<void> {
    await conn.runAsync(`DELETE FROM contacts WHERE id = ?;`, [id]);
  }
}
