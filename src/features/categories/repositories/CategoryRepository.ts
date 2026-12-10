import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import type { SQLiteConnection } from '@database/types';
import { BaseRepository } from '@database/repositories/BaseRepository';
import { generateUuidV4 } from '@shared/utils/uuid';
import { DEFAULT_CATEGORY_SEED } from '../data/defaultCategories';
import {
  assertValidCategoryHierarchy,
  computeCategoryReferenceTotal,
  normalizeCategoryName,
  normalizeHexColor,
  type CategoryRecord,
  type CategoryReferenceCounts,
  type CategoryTxType,
} from '../domain/CategoryPolicy';

interface CategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  tx_type: CategoryTxType;
  icon_name: string;
  color_hex: string;
  sort_order: number;
  is_system: number;
  is_archived: number;
  archived_at_utc: string | null;
  created_at_utc: string;
  updated_at_utc: string;
}

function mapRow(row: CategoryRow): CategoryRecord {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    txType: row.tx_type,
    iconName: row.icon_name,
    colorHex: row.color_hex,
    sortOrder: row.sort_order,
    isSystem: row.is_system === 1,
    isArchived: row.is_archived === 1,
    archivedAtUtc: row.archived_at_utc,
    createdAtUtc: row.created_at_utc,
    updatedAtUtc: row.updated_at_utc,
  };
}

export class CategoryRepository extends BaseRepository {
  async listAll(
    options: { readonly txType?: CategoryTxType; readonly includeArchived?: boolean } = {},
    conn: SQLiteConnection = this.db
  ): Promise<CategoryRecord[]> {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (options.txType) {
      clauses.push('tx_type = ?');
      params.push(options.txType);
    }
    if (options.includeArchived === false) {
      clauses.push('is_archived = 0');
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await conn.getAllAsync<CategoryRow>(
      `SELECT id, parent_id, name, tx_type, icon_name, color_hex, sort_order, is_system, is_archived, archived_at_utc, created_at_utc, updated_at_utc
       FROM categories
       ${where}
       ORDER BY sort_order ASC, name COLLATE NOCASE ASC;`,
      params
    );
    return rows.map(mapRow);
  }

  async getById(id: string, conn: SQLiteConnection = this.db): Promise<CategoryRecord | null> {
    const row = await conn.getFirstAsync<CategoryRow>(
      `SELECT id, parent_id, name, tx_type, icon_name, color_hex, sort_order, is_system, is_archived, archived_at_utc, created_at_utc, updated_at_utc
       FROM categories
       WHERE id = ?;`,
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async getReferenceCounts(
    id: string,
    conn: SQLiteConnection = this.db
  ): Promise<CategoryReferenceCounts> {
    const [txRow, splitRow, budgetRow, schedAllRow, schedActiveRow, subRow] = await Promise.all([
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM transactions WHERE category_id = ? OR subcategory_id = ?;`,
        [id, id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM transaction_splits WHERE category_id = ? OR subcategory_id = ?;`,
        [id, id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM budget_categories WHERE category_id = ?;`,
        [id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM scheduled_transactions WHERE category_id = ? OR subcategory_id = ?;`,
        [id, id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM scheduled_transactions WHERE (category_id = ? OR subcategory_id = ?) AND status = 'ACTIVE';`,
        [id, id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM subscriptions WHERE category_id = ?;`,
        [id]
      ),
    ]);

    return {
      transactions: txRow?.cnt ?? 0,
      transactionSplits: splitRow?.cnt ?? 0,
      budgetCategories: budgetRow?.cnt ?? 0,
      scheduledTransactions: schedAllRow?.cnt ?? 0,
      activeScheduledTransactions: schedActiveRow?.cnt ?? 0,
      subscriptions: subRow?.cnt ?? 0,
    };
  }

  async hasChildren(id: string, conn: SQLiteConnection = this.db): Promise<boolean> {
    const row = await conn.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM categories WHERE parent_id = ?;`,
      [id]
    );
    return (row?.cnt ?? 0) > 0;
  }

  async seedDefaultCategoriesInConnection(conn: SQLiteConnection): Promise<{ insertedCount: number }> {
    const now = this.utcNow();
    let insertedCount = 0;

    for (const item of DEFAULT_CATEGORY_SEED) {
      const existing = await conn.getFirstAsync<{ id: string }>(
        `SELECT id FROM categories
         WHERE id = ? OR (tx_type = ? AND COALESCE(parent_id, 'ROOT') = COALESCE(?, 'ROOT') AND lower(trim(name)) = lower(trim(?)) AND is_archived = 0)
         LIMIT 1;`,
        [item.id, item.txType, item.parentId, item.name]
      );
      if (existing) {
        continue;
      }

      await conn.runAsync(
        `INSERT INTO categories
           (id, parent_id, name, tx_type, icon_name, color_hex, sort_order, is_system, is_archived, archived_at_utc, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, NULL, ?, ?);`,
        [
          item.id,
          item.parentId,
          item.name,
          item.txType,
          item.iconName,
          item.colorHex,
          item.sortOrder,
          now,
          now,
        ]
      );
      insertedCount += 1;
    }

    return { insertedCount };
  }

  async seedDefaultCategories(): Promise<{ insertedCount: number }> {
    return this.txManager.runInTransaction((conn) =>
      this.seedDefaultCategoriesInConnection(conn)
    );
  }

  private async assertUniqueActiveName(
    conn: SQLiteConnection,
    params: {
      readonly txType: CategoryTxType;
      readonly parentId: string | null;
      readonly name: string;
      readonly excludeId?: string;
    }
  ): Promise<void> {
    const existing = await conn.getFirstAsync<{ id: string }>(
      `SELECT id FROM categories
       WHERE tx_type = ?
         AND COALESCE(parent_id, 'ROOT') = COALESCE(?, 'ROOT')
         AND lower(trim(name)) = lower(trim(?))
         AND is_archived = 0
         ${params.excludeId ? 'AND id <> ?' : ''}
       LIMIT 1;`,
      params.excludeId
        ? [params.txType, params.parentId, params.name, params.excludeId]
        : [params.txType, params.parentId, params.name]
    );
    if (existing) {
      throw new DomainRuleError(`An active category named "${params.name}" already exists here.`);
    }
  }

  async createCategory(input: {
    readonly name: string;
    readonly txType: CategoryTxType;
    readonly parentId: string | null;
    readonly iconName: string;
    readonly colorHex: string;
    readonly sortOrder?: number;
  }): Promise<CategoryRecord> {
    const name = normalizeCategoryName(input.name);
    const colorHex = normalizeHexColor(input.colorHex);
    const iconName = input.iconName.trim() || 'category';

    return this.txManager.runInTransaction(async (conn) => {
      const allCategories = await this.listAll({}, conn);
      assertValidCategoryHierarchy({
        parentId: input.parentId,
        txType: input.txType,
        existingCategories: allCategories,
      });
      await this.assertUniqueActiveName(conn, {
        txType: input.txType,
        parentId: input.parentId,
        name,
      });

      const id = `cat_${generateUuidV4()}`;
      const now = this.utcNow();
      const sortOrder = input.sortOrder ?? 100 + allCategories.length;

      await conn.runAsync(
        `INSERT INTO categories
           (id, parent_id, name, tx_type, icon_name, color_hex, sort_order, is_system, is_archived, archived_at_utc, created_at_utc, updated_at_utc)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?);`,
        [id, input.parentId, name, input.txType, iconName, colorHex, sortOrder, now, now]
      );

      const created = await this.getById(id, conn);
      if (!created) {
        throw new DomainRuleError('Newly created category could not be reloaded.');
      }
      return created;
    });
  }

  async updateCategory(
    id: string,
    input: {
      readonly name: string;
      readonly txType: CategoryTxType;
      readonly parentId: string | null;
      readonly iconName: string;
      readonly colorHex: string;
    }
  ): Promise<CategoryRecord> {
    const name = normalizeCategoryName(input.name);
    const colorHex = normalizeHexColor(input.colorHex);
    const iconName = input.iconName.trim() || 'category';

    return this.txManager.runInTransaction(async (conn) => {
      const current = await this.getById(id, conn);
      if (!current) {
        throw new DomainRuleError(`Category "${id}" was not found.`);
      }

      if (current.txType !== input.txType) {
        const [childrenExist, refs] = await Promise.all([
          this.hasChildren(id, conn),
          this.getReferenceCounts(id, conn),
        ]);
        if (childrenExist || computeCategoryReferenceTotal(refs) > 0) {
          throw new ValidationError(
            'Cannot change category type once subcategories or financial records exist.'
          );
        }
      }

      const allCategories = await this.listAll({}, conn);
      assertValidCategoryHierarchy({
        categoryId: id,
        parentId: input.parentId,
        txType: input.txType,
        existingCategories: allCategories,
      });

      if (!current.isArchived) {
        await this.assertUniqueActiveName(conn, {
          txType: input.txType,
          parentId: input.parentId,
          name,
          excludeId: id,
        });
      }

      const now = this.utcNow();
      await conn.runAsync(
        `UPDATE categories
         SET parent_id = ?,
             name = ?,
             tx_type = ?,
             icon_name = ?,
             color_hex = ?,
             updated_at_utc = ?
         WHERE id = ?;`,
        [input.parentId, name, input.txType, iconName, colorHex, now, id]
      );

      const updated = await this.getById(id, conn);
      if (!updated) {
        throw new DomainRuleError(`Category "${id}" disappeared after update.`);
      }
      return updated;
    });
  }

  async archiveCategory(id: string): Promise<{
    readonly archivedIds: readonly string[];
    readonly activeScheduledCount: number;
  }> {
    return this.txManager.runInTransaction(async (conn) => {
      const target = await this.getById(id, conn);
      if (!target) {
        throw new DomainRuleError(`Category "${id}" was not found.`);
      }

      const refs = await this.getReferenceCounts(id, conn);
      let activeScheduledCount = refs.activeScheduledTransactions;
      const now = this.utcNow();
      const archivedIds: string[] = [];

      if (!target.isArchived) {
        await conn.runAsync(
          `UPDATE categories
           SET is_archived = 1, archived_at_utc = ?, updated_at_utc = ?
           WHERE id = ?;`,
          [now, now, id]
        );
        archivedIds.push(id);
      }

      // If archiving a parent category, also archive active child subcategories cleanly.
      const activeChildren = await conn.getAllAsync<{ id: string }>(
        `SELECT id FROM categories WHERE parent_id = ? AND is_archived = 0;`,
        [id]
      );
      for (const child of activeChildren) {
        const childRefs = await this.getReferenceCounts(child.id, conn);
        activeScheduledCount += childRefs.activeScheduledTransactions;
        await conn.runAsync(
          `UPDATE categories
           SET is_archived = 1, archived_at_utc = ?, updated_at_utc = ?
           WHERE id = ?;`,
          [now, now, child.id]
        );
        archivedIds.push(child.id);
      }

      return { archivedIds, activeScheduledCount };
    });
  }

  async unarchiveCategories(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;

    await this.txManager.runInTransaction(async (conn) => {
      const now = this.utcNow();
      for (const id of ids) {
        const cat = await this.getById(id, conn);
        if (!cat) continue;

        if (cat.parentId !== null) {
          const parent = await this.getById(cat.parentId, conn);
          if (parent && parent.isArchived) {
            // Re-activate parent cleanly so unarchived subcategory never floats under archived parent.
            await this.assertUniqueActiveName(conn, {
              txType: parent.txType,
              parentId: null,
              name: parent.name,
              excludeId: parent.id,
            });
            await conn.runAsync(
              `UPDATE categories
               SET is_archived = 0, archived_at_utc = NULL, updated_at_utc = ?
               WHERE id = ?;`,
              [now, parent.id]
            );
          }
        }

        await this.assertUniqueActiveName(conn, {
          txType: cat.txType,
          parentId: cat.parentId,
          name: cat.name,
          excludeId: cat.id,
        });
        await conn.runAsync(
          `UPDATE categories
           SET is_archived = 0, archived_at_utc = NULL, updated_at_utc = ?
           WHERE id = ?;`,
          [now, cat.id]
        );
      }
    });
  }

  async deleteUnusedCategory(id: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const target = await this.getById(id, conn);
      if (!target) {
        throw new DomainRuleError(`Category "${id}" was not found.`);
      }

      const [hasKids, refs] = await Promise.all([
        this.hasChildren(id, conn),
        this.getReferenceCounts(id, conn),
      ]);
      if (hasKids) {
        throw new DomainRuleError('Archive or remove subcategories before deleting this parent category.');
      }
      if (computeCategoryReferenceTotal(refs) > 0) {
        throw new DomainRuleError(
          'This category has historical financial records and cannot be permanently deleted. Archive it instead.'
        );
      }

      await conn.runAsync(`DELETE FROM categories WHERE id = ?;`, [id]);
    });
  }
}
