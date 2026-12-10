import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import { normalizeHexColor } from '@features/categories/domain/CategoryPolicy';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';
import { normalizeTagName, type TagRecord } from '../domain/TagPolicy';

interface TagRow {
  id: string;
  name: string;
  color_hex: string | null;
  usage_count: number;
  created_at_utc: string;
  updated_at_utc: string;
}

function mapRow(row: TagRow): TagRecord {
  return {
    id: row.id,
    name: row.name,
    colorHex: row.color_hex,
    usageCount: row.usage_count ?? 0,
    createdAtUtc: row.created_at_utc,
    updatedAtUtc: row.updated_at_utc,
  };
}

export class TagRepository extends BaseRepository {
  async listAll(conn: SQLiteConnection = this.db): Promise<TagRecord[]> {
    const rows = await conn.getAllAsync<TagRow>(
      `SELECT t.id, t.name, t.color_hex, COUNT(tt.transaction_id) AS usage_count,
              t.created_at_utc, t.updated_at_utc
       FROM tags t
       LEFT JOIN transaction_tags tt ON tt.tag_id = t.id
       GROUP BY t.id
       ORDER BY t.name COLLATE NOCASE ASC;`
    );
    return rows.map(mapRow);
  }

  async getById(id: string, conn: SQLiteConnection = this.db): Promise<TagRecord | null> {
    const row = await conn.getFirstAsync<TagRow>(
      `SELECT t.id, t.name, t.color_hex, COUNT(tt.transaction_id) AS usage_count,
              t.created_at_utc, t.updated_at_utc
       FROM tags t
       LEFT JOIN transaction_tags tt ON tt.tag_id = t.id
       WHERE t.id = ?
       GROUP BY t.id;`,
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async findByName(nameRaw: string, conn: SQLiteConnection = this.db): Promise<TagRecord | null> {
    const name = normalizeTagName(nameRaw);
    const row = await conn.getFirstAsync<TagRow>(
      `SELECT t.id, t.name, t.color_hex, COUNT(tt.transaction_id) AS usage_count,
              t.created_at_utc, t.updated_at_utc
       FROM tags t
       LEFT JOIN transaction_tags tt ON tt.tag_id = t.id
       WHERE lower(trim(t.name)) = lower(trim(?))
       GROUP BY t.id
       LIMIT 1;`,
      [name]
    );
    return row ? mapRow(row) : null;
  }

  private async assertUniqueName(
    conn: SQLiteConnection,
    name: string,
    excludeId?: string
  ): Promise<void> {
    const existing = await conn.getFirstAsync<{ id: string }>(
      `SELECT id FROM tags
       WHERE lower(trim(name)) = lower(trim(?))
         ${excludeId ? 'AND id <> ?' : ''}
       LIMIT 1;`,
      excludeId ? [name, excludeId] : [name]
    );
    if (existing) {
      throw new DomainRuleError(`Tag "#${name}" already exists.`);
    }
  }

  async createTag(input: { readonly name: string; readonly colorHex?: string | null }): Promise<TagRecord> {
    const name = normalizeTagName(input.name);
    const colorHex = input.colorHex?.trim() ? normalizeHexColor(input.colorHex) : null;

    return this.txManager.runInTransaction(async (conn) => {
      await this.assertUniqueName(conn, name);
      const id = `tag_${generateUuidV4()}`;
      const now = this.utcNow();
      await conn.runAsync(
        `INSERT INTO tags (id, name, color_hex, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?);`,
        [id, name, colorHex, now, now]
      );
      const created = await this.getById(id, conn);
      if (!created) {
        throw new DomainRuleError('Newly created tag could not be loaded.');
      }
      return created;
    });
  }

  async updateTag(
    id: string,
    input: { readonly name: string; readonly colorHex?: string | null }
  ): Promise<TagRecord> {
    const name = normalizeTagName(input.name);
    const colorHex = input.colorHex?.trim() ? normalizeHexColor(input.colorHex) : null;

    return this.txManager.runInTransaction(async (conn) => {
      const current = await this.getById(id, conn);
      if (!current) {
        throw new DomainRuleError(`Tag "${id}" was not found.`);
      }
      await this.assertUniqueName(conn, name, id);
      const now = this.utcNow();
      await conn.runAsync(
        `UPDATE tags
         SET name = ?, color_hex = ?, updated_at_utc = ?
         WHERE id = ?;`,
        [name, colorHex, now, id]
      );
      const updated = await this.getById(id, conn);
      if (!updated) {
        throw new DomainRuleError(`Tag "${id}" disappeared after update.`);
      }
      return updated;
    });
  }

  async mergeTags(sourceTagId: string, targetTagId: string): Promise<TagRecord> {
    if (sourceTagId === targetTagId) {
      throw new ValidationError('Select a different target tag to merge into.');
    }

    return this.txManager.runInTransaction(async (conn) => {
      const [source, target] = await Promise.all([
        this.getById(sourceTagId, conn),
        this.getById(targetTagId, conn),
      ]);
      if (!source || !target) {
        throw new DomainRuleError('Both source and target tags must exist to merge.');
      }

      // Copy transaction assignments without creating duplicate composite keys.
      await conn.runAsync(
        `INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id)
         SELECT transaction_id, ? FROM transaction_tags WHERE tag_id = ?;`,
        [targetTagId, sourceTagId]
      );
      await conn.runAsync(`DELETE FROM transaction_tags WHERE tag_id = ?;`, [sourceTagId]);
      await conn.runAsync(`DELETE FROM tags WHERE id = ?;`, [sourceTagId]);

      const merged = await this.getById(targetTagId, conn);
      if (!merged) {
        throw new DomainRuleError('Target tag disappeared after merge.');
      }
      return merged;
    });
  }

  async deleteTag(id: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.getById(id, conn);
      if (!existing) {
        throw new DomainRuleError(`Tag "${id}" was not found.`);
      }
      // Remove only tag associations and the tag itself; transactions remain untouched.
      await conn.runAsync(`DELETE FROM transaction_tags WHERE tag_id = ?;`, [id]);
      await conn.runAsync(`DELETE FROM tags WHERE id = ?;`, [id]);
    });
  }

  async replaceTransactionTagsInConnection(
    conn: SQLiteConnection,
    transactionId: string,
    tagIds: readonly string[]
  ): Promise<void> {
    const uniqueTagIds = Array.from(new Set(tagIds));
    await conn.runAsync(`DELETE FROM transaction_tags WHERE transaction_id = ?;`, [transactionId]);
    for (const tagId of uniqueTagIds) {
      await conn.runAsync(
        `INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?);`,
        [transactionId, tagId]
      );
    }
  }
}
