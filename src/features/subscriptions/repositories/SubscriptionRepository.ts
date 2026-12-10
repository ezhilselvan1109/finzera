import { parseLocalDate, parseUtcIsoTimestamp, type LocalDate } from '@core/domain/LocalDate';
import { toPositiveMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError } from '@core/errors/AppError';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import type { AccountType } from '@features/accounts/domain/AccountPolicy';
import { generateUuidV4 } from '@shared/utils/uuid';
import type {
  NormalizedSaveSubscriptionInput,
  SubscriptionBillingCycle,
  SubscriptionRecord,
  SubscriptionStatus,
} from '../domain/SubscriptionPolicy';

interface SubscriptionSqlRow {
  id: string;
  service_name: string;
  amount_minor: number;
  billing_cycle: SubscriptionBillingCycle;
  account_id: string;
  account_name: string;
  account_type: AccountType;
  account_currency: string;
  account_is_archived: number;
  category_id: string;
  category_name: string;
  category_is_archived: number;
  scheduled_transaction_id: string | null;
  next_billing_date: string;
  status: SubscriptionStatus;
  reminder_days_before: number;
  notes: string | null;
  created_at_utc: string;
  updated_at_utc: string;
}

const SUB_JOIN_SELECT = `
  SELECT
    s.id,
    s.service_name,
    s.amount_minor,
    s.billing_cycle,
    s.account_id,
    a.name AS account_name,
    a.account_type AS account_type,
    a.currency_code AS account_currency,
    a.is_archived AS account_is_archived,
    s.category_id,
    c.name AS category_name,
    c.is_archived AS category_is_archived,
    s.scheduled_transaction_id,
    s.next_billing_date,
    s.status,
    s.reminder_days_before,
    s.notes,
    s.created_at_utc,
    s.updated_at_utc
  FROM subscriptions s
  INNER JOIN accounts a ON a.id = s.account_id
  INNER JOIN categories c ON c.id = s.category_id
`;

function mapSubscriptionRow(row: SubscriptionSqlRow): SubscriptionRecord {
  return {
    id: row.id,
    serviceName: row.service_name,
    amountMinor: toPositiveMinorUnits(row.amount_minor),
    currencyCode: row.account_currency,
    billingCycle: row.billing_cycle,
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    accountIsArchived: row.account_is_archived === 1,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryIsArchived: row.category_is_archived === 1,
    scheduledTransactionId: row.scheduled_transaction_id,
    nextBillingDate: parseLocalDate(row.next_billing_date),
    status: row.status,
    reminderDaysBefore: row.reminder_days_before,
    notes: row.notes,
    createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
    updatedAtUtc: parseUtcIsoTimestamp(row.updated_at_utc),
  };
}

export class SubscriptionRepository extends BaseRepository {
  async listAll(
    options: { readonly status?: SubscriptionStatus | 'ALL' } = {},
    conn: SQLiteConnection = this.db
  ): Promise<SubscriptionRecord[]> {
    const statusFilter = options.status && options.status !== 'ALL' ? options.status : null;
    const rows = statusFilter
      ? await conn.getAllAsync<SubscriptionSqlRow>(
          `${SUB_JOIN_SELECT}
           WHERE s.status = ?
           ORDER BY s.next_billing_date ASC, s.service_name COLLATE NOCASE ASC;`,
          [statusFilter]
        )
      : await conn.getAllAsync<SubscriptionSqlRow>(
          `${SUB_JOIN_SELECT}
           ORDER BY CASE s.status WHEN 'ACTIVE' THEN 0 WHEN 'PAUSED' THEN 1 ELSE 2 END,
                    s.next_billing_date ASC,
                    s.service_name COLLATE NOCASE ASC;`
        );
    return rows.map(mapSubscriptionRow);
  }

  async listActiveUpcomingUpTo(
    maxBillingDate: LocalDate,
    conn: SQLiteConnection = this.db
  ): Promise<SubscriptionRecord[]> {
    const rows = await conn.getAllAsync<SubscriptionSqlRow>(
      `${SUB_JOIN_SELECT}
       WHERE s.status = 'ACTIVE'
         AND s.next_billing_date <= ?
       ORDER BY s.next_billing_date ASC;`,
      [maxBillingDate]
    );
    return rows.map(mapSubscriptionRow);
  }

  async getById(id: string, conn: SQLiteConnection = this.db): Promise<SubscriptionRecord | null> {
    const row = await conn.getFirstAsync<SubscriptionSqlRow>(
      `${SUB_JOIN_SELECT}
       WHERE s.id = ?
       LIMIT 1;`,
      [id]
    );
    return row ? mapSubscriptionRow(row) : null;
  }

  async createInConnection(
    conn: SQLiteConnection,
    input: NormalizedSaveSubscriptionInput,
    scheduledTransactionId: string | null,
    nowUtc: string
  ): Promise<SubscriptionRecord> {
    const id = `sub_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO subscriptions (
         id, service_name, amount_minor, billing_cycle, account_id, category_id,
         scheduled_transaction_id, next_billing_date, status, reminder_days_before,
         notes, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?);`,
      [
        id,
        input.serviceName,
        input.amountMinor,
        input.billingCycle,
        input.accountId,
        input.categoryId,
        scheduledTransactionId,
        input.nextBillingDate,
        input.reminderDaysBefore,
        input.notes,
        nowUtc,
        nowUtc,
      ]
    );
    const created = await this.getById(id, conn);
    if (!created) {
      throw new DomainRuleError('Created subscription could not be loaded.');
    }
    return created;
  }

  async updateInConnection(
    conn: SQLiteConnection,
    id: string,
    input: NormalizedSaveSubscriptionInput,
    nowUtc: string
  ): Promise<SubscriptionRecord> {
    await conn.runAsync(
      `UPDATE subscriptions
       SET service_name = ?,
           amount_minor = ?,
           billing_cycle = ?,
           account_id = ?,
           category_id = ?,
           next_billing_date = ?,
           reminder_days_before = ?,
           notes = ?,
           updated_at_utc = ?
       WHERE id = ?;`,
      [
        input.serviceName,
        input.amountMinor,
        input.billingCycle,
        input.accountId,
        input.categoryId,
        input.nextBillingDate,
        input.reminderDaysBefore,
        input.notes,
        nowUtc,
        id,
      ]
    );
    const updated = await this.getById(id, conn);
    if (!updated) {
      throw new DomainRuleError(`Subscription "${id}" was not found.`);
    }
    return updated;
  }

  async updateStatusAndScheduleInConnection(
    conn: SQLiteConnection,
    id: string,
    status: SubscriptionStatus,
    scheduledTransactionId: string | null,
    nowUtc: string
  ): Promise<SubscriptionRecord> {
    await conn.runAsync(
      `UPDATE subscriptions
       SET status = ?,
           scheduled_transaction_id = ?,
           updated_at_utc = ?
       WHERE id = ?;`,
      [status, scheduledTransactionId, nowUtc, id]
    );
    const updated = await this.getById(id, conn);
    if (!updated) {
      throw new DomainRuleError(`Subscription "${id}" was not found.`);
    }
    return updated;
  }

  async deleteInConnection(conn: SQLiteConnection, id: string): Promise<void> {
    await conn.runAsync(`DELETE FROM subscriptions WHERE id = ?;`, [id]);
  }
}
