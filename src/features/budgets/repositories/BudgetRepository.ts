import type { LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';
import type {
  BudgetPeriodType,
  BudgetRecord,
  NormalizedSaveBudgetInput,
} from '../domain/BudgetPolicy';

interface BudgetSqlRow {
  id: string;
  name: string;
  limit_minor: number;
  period_type: BudgetPeriodType;
  start_date: string;
  end_date: string | null;
  alert_50: number;
  alert_75: number;
  alert_90: number;
  alert_100: number;
  is_active: number;
  created_at_utc: string;
  updated_at_utc: string;
}

interface BudgetCategoryRow {
  budget_id: string;
  category_id: string;
}

export class BudgetRepository extends BaseRepository {
  private async loadCategoryMap(
    budgetIds: readonly string[],
    runner: SQLiteConnection
  ): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (budgetIds.length === 0) {
      return map;
    }
    const placeholders = budgetIds.map(() => '?').join(', ');
    const rows = await runner.getAllAsync<BudgetCategoryRow>(
      `SELECT budget_id, category_id FROM budget_categories WHERE budget_id IN (${placeholders}) ORDER BY category_id ASC;`,
      [...budgetIds]
    );
    for (const row of rows) {
      const list = map.get(row.budget_id) ?? [];
      list.push(row.category_id);
      map.set(row.budget_id, list);
    }
    return map;
  }

  private mapBudgetRow(row: BudgetSqlRow, categoryIds: readonly string[]): BudgetRecord {
    return {
      id: row.id,
      name: row.name,
      limitMinor: toMoneyMinorUnits(row.limit_minor),
      periodType: row.period_type,
      startDate: row.start_date as LocalDate,
      endDate: row.end_date as LocalDate | null,
      alert50: row.alert_50 === 1,
      alert75: row.alert_75 === 1,
      alert90: row.alert_90 === 1,
      alert100: row.alert_100 === 1,
      isActive: row.is_active === 1,
      categoryIds,
      createdAtUtc: row.created_at_utc,
      updatedAtUtc: row.updated_at_utc,
    };
  }

  async listAll(
    options: { includeArchived?: boolean } = {},
    conn?: SQLiteConnection
  ): Promise<BudgetRecord[]> {
    const runner = conn ?? this.db;
    const whereClause = options.includeArchived ? '' : 'WHERE is_active = 1';
    const rows = await runner.getAllAsync<BudgetSqlRow>(
      `SELECT id, name, limit_minor, period_type, start_date, end_date,
              alert_50, alert_75, alert_90, alert_100, is_active, created_at_utc, updated_at_utc
       FROM budgets
       ${whereClause}
       ORDER BY is_active DESC, name COLLATE NOCASE ASC;`
    );
    const catMap = await this.loadCategoryMap(
      rows.map((r) => r.id),
      runner
    );
    return rows.map((row) => this.mapBudgetRow(row, catMap.get(row.id) ?? []));
  }

  async getById(id: string, conn?: SQLiteConnection): Promise<BudgetRecord | null> {
    const runner = conn ?? this.db;
    const row = await runner.getFirstAsync<BudgetSqlRow>(
      `SELECT id, name, limit_minor, period_type, start_date, end_date,
              alert_50, alert_75, alert_90, alert_100, is_active, created_at_utc, updated_at_utc
       FROM budgets
       WHERE id = ?;`,
      [id]
    );
    if (!row) return null;
    const catMap = await this.loadCategoryMap([row.id], runner);
    return this.mapBudgetRow(row, catMap.get(row.id) ?? []);
  }

  async createInConnection(
    conn: SQLiteConnection,
    input: NormalizedSaveBudgetInput,
    nowUtc: string
  ): Promise<BudgetRecord> {
    const id = `bdg_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO budgets (
         id, name, limit_minor, period_type, start_date, end_date,
         alert_50, alert_75, alert_90, alert_100, is_active, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?);`,
      [
        id,
        input.name,
        input.limitMinor,
        input.periodType,
        input.startDate,
        input.endDate,
        input.alert50 ? 1 : 0,
        input.alert75 ? 1 : 0,
        input.alert90 ? 1 : 0,
        input.alert100 ? 1 : 0,
        nowUtc,
        nowUtc,
      ]
    );

    for (const catId of input.categoryIds) {
      await conn.runAsync(
        `INSERT INTO budget_categories (budget_id, category_id) VALUES (?, ?);`,
        [id, catId]
      );
    }

    const created = await this.getById(id, conn);
    if (!created) {
      throw new Error(`Inserted budget "${id}" could not be reloaded.`);
    }
    return created;
  }

  async updateInConnection(
    conn: SQLiteConnection,
    id: string,
    input: NormalizedSaveBudgetInput,
    nowUtc: string
  ): Promise<BudgetRecord> {
    await conn.runAsync(
      `UPDATE budgets
       SET name = ?, limit_minor = ?, period_type = ?, start_date = ?, end_date = ?,
           alert_50 = ?, alert_75 = ?, alert_90 = ?, alert_100 = ?, updated_at_utc = ?
       WHERE id = ?;`,
      [
        input.name,
        input.limitMinor,
        input.periodType,
        input.startDate,
        input.endDate,
        input.alert50 ? 1 : 0,
        input.alert75 ? 1 : 0,
        input.alert90 ? 1 : 0,
        input.alert100 ? 1 : 0,
        nowUtc,
        id,
      ]
    );
    await conn.runAsync(`DELETE FROM budget_categories WHERE budget_id = ?;`, [id]);
    for (const catId of input.categoryIds) {
      await conn.runAsync(
        `INSERT INTO budget_categories (budget_id, category_id) VALUES (?, ?);`,
        [id, catId]
      );
    }
    const updated = await this.getById(id, conn);
    if (!updated) {
      throw new Error(`Updated budget "${id}" could not be reloaded.`);
    }
    return updated;
  }

  async setActiveInConnection(
    conn: SQLiteConnection,
    id: string,
    isActive: boolean,
    nowUtc: string
  ): Promise<void> {
    await conn.runAsync(`UPDATE budgets SET is_active = ?, updated_at_utc = ? WHERE id = ?;`, [
      isActive ? 1 : 0,
      nowUtc,
      id,
    ]);
  }

  async deleteInConnection(conn: SQLiteConnection, id: string): Promise<void> {
    await conn.runAsync(`DELETE FROM budgets WHERE id = ?;`, [id]);
  }
}
