import type { LocalDate, UtcIsoTimestamp } from '@core/domain/LocalDate';
import { toMoneyMinorUnits, toNonNegativeMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  computeGoalProgressPct,
  resolveGoalCurrencyCode,
  type GoalContributionDirection,
  type GoalContributionRecord,
  type GoalStatus,
  type SavingsGoalRecord,
} from '../domain/GoalPolicy';

interface GoalRow {
  id: string;
  name: string;
  target_minor: number;
  saved_minor: number;
  target_date: string | null;
  linked_account_id: string | null;
  linked_account_name: string | null;
  linked_account_currency: string | null;
  linked_account_is_archived: number | null;
  icon_name: string;
  color_hex: string;
  status: string;
  created_at_utc: string;
  updated_at_utc: string;
}

interface GoalContributionRow {
  id: string;
  goal_id: string;
  amount_minor: number;
  direction: string;
  account_id: string | null;
  account_name: string | null;
  account_currency: string | null;
  contribution_date: string;
  note: string | null;
  created_at_utc: string;
}

function mapGoal(row: GoalRow, reportingCurrencyCode: string): SavingsGoalRecord {
  const targetMinor = toMoneyMinorUnits(row.target_minor);
  const savedMinor = toNonNegativeMinorUnits(row.saved_minor);
  const remainingMinor = toNonNegativeMinorUnits(Math.max(0, targetMinor - savedMinor));
  return {
    id: row.id,
    name: row.name,
    targetMinor,
    savedMinor,
    remainingMinor,
    progressPct: computeGoalProgressPct(savedMinor, targetMinor),
    currencyCode: resolveGoalCurrencyCode(row.linked_account_currency, reportingCurrencyCode),
    targetDate: row.target_date as LocalDate | null,
    linkedAccountId: row.linked_account_id,
    linkedAccountName: row.linked_account_name,
    linkedAccountIsArchived: row.linked_account_is_archived === 1,
    iconName: row.icon_name,
    colorHex: row.color_hex,
    status: row.status as GoalStatus,
    createdAtUtc: row.created_at_utc as UtcIsoTimestamp,
    updatedAtUtc: row.updated_at_utc as UtcIsoTimestamp,
  };
}

function mapContribution(row: GoalContributionRow): GoalContributionRecord {
  return {
    id: row.id,
    goalId: row.goal_id,
    amountMinor: toMoneyMinorUnits(row.amount_minor),
    direction: row.direction as GoalContributionDirection,
    accountId: row.account_id,
    accountName: row.account_name,
    accountCurrencyCode: row.account_currency,
    contributionDate: row.contribution_date as LocalDate,
    note: row.note,
    createdAtUtc: row.created_at_utc as UtcIsoTimestamp,
  };
}

export class SavingsGoalRepository {
  constructor(private readonly db: SQLiteConnection) {}

  async listGoals(
    reportingCurrencyCode: string,
    options: { readonly includeArchived?: boolean } = {},
    conn?: SQLiteConnection
  ): Promise<SavingsGoalRecord[]> {
    const client = conn ?? this.db;
    const whereClause = options.includeArchived ? '' : `WHERE g.status <> 'ARCHIVED'`;
    const rows = await client.getAllAsync<GoalRow>(
      `SELECT g.id, g.name, g.target_minor, g.saved_minor, g.target_date,
              g.linked_account_id, a.name AS linked_account_name,
              a.currency_code AS linked_account_currency, a.is_archived AS linked_account_is_archived,
              g.icon_name, g.color_hex, g.status, g.created_at_utc, g.updated_at_utc
       FROM savings_goals g
       LEFT JOIN accounts a ON a.id = g.linked_account_id
       ${whereClause}
       ORDER BY CASE g.status WHEN 'ACTIVE' THEN 0 WHEN 'COMPLETED' THEN 1 ELSE 2 END ASC,
                g.created_at_utc DESC;`
    );
    return rows.map((r) => mapGoal(r, reportingCurrencyCode));
  }

  async getById(
    goalId: string,
    reportingCurrencyCode: string,
    conn?: SQLiteConnection
  ): Promise<SavingsGoalRecord | null> {
    const client = conn ?? this.db;
    const row = await client.getFirstAsync<GoalRow>(
      `SELECT g.id, g.name, g.target_minor, g.saved_minor, g.target_date,
              g.linked_account_id, a.name AS linked_account_name,
              a.currency_code AS linked_account_currency, a.is_archived AS linked_account_is_archived,
              g.icon_name, g.color_hex, g.status, g.created_at_utc, g.updated_at_utc
       FROM savings_goals g
       LEFT JOIN accounts a ON a.id = g.linked_account_id
       WHERE g.id = ?;`,
      [goalId]
    );
    return row ? mapGoal(row, reportingCurrencyCode) : null;
  }

  async listContributionsForGoal(
    goalId: string,
    conn?: SQLiteConnection
  ): Promise<GoalContributionRecord[]> {
    const client = conn ?? this.db;
    const rows = await client.getAllAsync<GoalContributionRow>(
      `SELECT c.id, c.goal_id, c.amount_minor, c.direction, c.account_id,
              a.name AS account_name, a.currency_code AS account_currency,
              c.contribution_date, c.note, c.created_at_utc
       FROM goal_contributions c
       LEFT JOIN accounts a ON a.id = c.account_id
       WHERE c.goal_id = ?
       ORDER BY c.contribution_date DESC, c.created_at_utc DESC
       LIMIT 200;`,
      [goalId]
    );
    return rows.map(mapContribution);
  }

  async createInConnection(
    conn: SQLiteConnection,
    input: {
      readonly name: string;
      readonly targetMinor: MoneyMinorUnits;
      readonly targetDate: LocalDate | null;
      readonly linkedAccountId: string | null;
      readonly iconName: string;
      readonly colorHex: string;
      readonly reportingCurrencyCode: string;
      readonly nowUtc: UtcIsoTimestamp;
    }
  ): Promise<SavingsGoalRecord> {
    const id = `gol_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO savings_goals (
         id, name, target_minor, saved_minor, target_date, linked_account_id,
         icon_name, color_hex, status, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, 'ACTIVE', ?, ?);`,
      [
        id,
        input.name,
        input.targetMinor,
        input.targetDate,
        input.linkedAccountId,
        input.iconName,
        input.colorHex,
        input.nowUtc,
        input.nowUtc,
      ]
    );
    const created = await this.getById(id, input.reportingCurrencyCode, conn);
    if (!created) throw new Error('Failed to load newly created savings goal.');
    return created;
  }

  async updateGoalInConnection(
    conn: SQLiteConnection,
    goalId: string,
    input: {
      readonly name: string;
      readonly targetMinor: MoneyMinorUnits;
      readonly targetDate: LocalDate | null;
      readonly linkedAccountId: string | null;
      readonly iconName: string;
      readonly colorHex: string;
      readonly status: GoalStatus;
      readonly reportingCurrencyCode: string;
      readonly nowUtc: UtcIsoTimestamp;
    }
  ): Promise<SavingsGoalRecord> {
    await conn.runAsync(
      `UPDATE savings_goals
       SET name = ?, target_minor = ?, target_date = ?, linked_account_id = ?,
           icon_name = ?, color_hex = ?, status = ?, updated_at_utc = ?
       WHERE id = ?;`,
      [
        input.name,
        input.targetMinor,
        input.targetDate,
        input.linkedAccountId,
        input.iconName,
        input.colorHex,
        input.status,
        input.nowUtc,
        goalId,
      ]
    );
    const updated = await this.getById(goalId, input.reportingCurrencyCode, conn);
    if (!updated) throw new Error('Updated savings goal disappeared.');
    return updated;
  }

  async insertContributionInConnection(
    conn: SQLiteConnection,
    input: {
      readonly goalId: string;
      readonly amountMinor: MoneyMinorUnits;
      readonly direction: GoalContributionDirection;
      readonly accountId: string | null;
      readonly contributionDate: LocalDate;
      readonly note: string | null;
      readonly nowUtc: UtcIsoTimestamp;
    }
  ): Promise<GoalContributionRecord> {
    const id = `gct_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO goal_contributions (
         id, goal_id, amount_minor, direction, account_id,
         contribution_date, note, created_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        input.goalId,
        input.amountMinor,
        input.direction,
        input.accountId,
        input.contributionDate,
        input.note,
        input.nowUtc,
      ]
    );
    const row = await conn.getFirstAsync<GoalContributionRow>(
      `SELECT c.id, c.goal_id, c.amount_minor, c.direction, c.account_id,
              a.name AS account_name, a.currency_code AS account_currency,
              c.contribution_date, c.note, c.created_at_utc
       FROM goal_contributions c
       LEFT JOIN accounts a ON a.id = c.account_id
       WHERE c.id = ?;`,
      [id]
    );
    if (!row) throw new Error('Failed to load newly inserted goal contribution.');
    return mapContribution(row);
  }

  async updateSavedAndStatusInConnection(
    conn: SQLiteConnection,
    goalId: string,
    savedMinor: MoneyMinorUnits,
    status: GoalStatus,
    reportingCurrencyCode: string,
    nowUtc: UtcIsoTimestamp
  ): Promise<SavingsGoalRecord> {
    await conn.runAsync(
      `UPDATE savings_goals
       SET saved_minor = ?, status = ?, updated_at_utc = ?
       WHERE id = ?;`,
      [savedMinor, status, nowUtc, goalId]
    );
    const updated = await this.getById(goalId, reportingCurrencyCode, conn);
    if (!updated) throw new Error('Savings goal disappeared during progress update.');
    return updated;
  }

  async setStatusInConnection(
    conn: SQLiteConnection,
    goalId: string,
    status: GoalStatus,
    nowUtc: UtcIsoTimestamp
  ): Promise<void> {
    await conn.runAsync(
      `UPDATE savings_goals SET status = ?, updated_at_utc = ? WHERE id = ?;`,
      [status, nowUtc, goalId]
    );
  }

  async deleteInConnection(conn: SQLiteConnection, goalId: string): Promise<void> {
    await conn.runAsync(`DELETE FROM savings_goals WHERE id = ?;`, [goalId]);
  }
}
