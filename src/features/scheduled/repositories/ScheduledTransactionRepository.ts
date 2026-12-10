import { parseLocalDate, parseUtcIsoTimestamp, type LocalDate } from '@core/domain/LocalDate';
import { toPositiveMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError } from '@core/errors/AppError';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import type { AccountType } from '@features/accounts/domain/AccountPolicy';
import type { UserEditableTxType } from '@features/transactions/domain/TransactionPolicy';
import { generateUuidV4 } from '@shared/utils/uuid';
import type {
  NormalizedSaveScheduleInput,
  ScheduleExecutionMode,
  ScheduleFrequency,
  ScheduleStatus,
  ScheduledTransactionRecord,
} from '../domain/RecurrencePolicy';

interface ScheduledSqlRow {
  id: string;
  title: string;
  tx_type: UserEditableTxType;
  amount_minor: number;
  account_id: string;
  account_name: string;
  account_type: AccountType;
  account_currency: string;
  account_is_archived: number;
  to_account_id: string | null;
  to_account_name: string | null;
  to_account_type: AccountType | null;
  to_account_is_archived: number | null;
  category_id: string | null;
  category_name: string | null;
  category_is_archived: number | null;
  subcategory_id: string | null;
  subcategory_name: string | null;
  subcategory_is_archived: number | null;
  frequency: ScheduleFrequency;
  interval_count: number;
  day_of_month: number | null;
  start_date: string;
  end_date: string | null;
  next_due_date: string;
  execution_mode: ScheduleExecutionMode;
  reminder_days_before: number;
  status: ScheduleStatus;
  notes: string | null;
  created_at_utc: string;
  updated_at_utc: string;
}

const SCHEDULED_JOIN_SELECT = `
  SELECT
    st.id,
    st.title,
    st.tx_type,
    st.amount_minor,
    st.account_id,
    a.name AS account_name,
    a.account_type AS account_type,
    a.currency_code AS account_currency,
    a.is_archived AS account_is_archived,
    st.to_account_id,
    ta.name AS to_account_name,
    ta.account_type AS to_account_type,
    ta.is_archived AS to_account_is_archived,
    st.category_id,
    c.name AS category_name,
    c.is_archived AS category_is_archived,
    st.subcategory_id,
    sc.name AS subcategory_name,
    sc.is_archived AS subcategory_is_archived,
    st.frequency,
    st.interval_count,
    st.day_of_month,
    st.start_date,
    st.end_date,
    st.next_due_date,
    st.execution_mode,
    st.reminder_days_before,
    st.status,
    st.notes,
    st.created_at_utc,
    st.updated_at_utc
  FROM scheduled_transactions st
  INNER JOIN accounts a ON a.id = st.account_id
  LEFT JOIN accounts ta ON ta.id = st.to_account_id
  LEFT JOIN categories c ON c.id = st.category_id
  LEFT JOIN categories sc ON sc.id = st.subcategory_id
`;

function mapScheduledRow(row: ScheduledSqlRow): ScheduledTransactionRecord {
  return {
    id: row.id,
    title: row.title,
    txType: row.tx_type,
    amountMinor: toPositiveMinorUnits(row.amount_minor),
    currencyCode: row.account_currency,
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    accountIsArchived: row.account_is_archived === 1,
    toAccountId: row.to_account_id,
    toAccountName: row.to_account_name,
    toAccountType: row.to_account_type,
    toAccountIsArchived: row.to_account_is_archived === 1,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryIsArchived: row.category_is_archived === 1,
    subcategoryId: row.subcategory_id,
    subcategoryName: row.subcategory_name,
    subcategoryIsArchived: row.subcategory_is_archived === 1,
    frequency: row.frequency,
    intervalCount: row.interval_count,
    dayOfMonth: row.day_of_month,
    startDate: parseLocalDate(row.start_date),
    endDate: row.end_date ? parseLocalDate(row.end_date) : null,
    nextDueDate: parseLocalDate(row.next_due_date),
    executionMode: row.execution_mode,
    reminderDaysBefore: row.reminder_days_before,
    status: row.status,
    notes: row.notes,
    createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
    updatedAtUtc: parseUtcIsoTimestamp(row.updated_at_utc),
  };
}

export class ScheduledTransactionRepository extends BaseRepository {
  async listAll(
    options: { readonly status?: ScheduleStatus | 'ALL' } = {},
    conn: SQLiteConnection = this.db
  ): Promise<ScheduledTransactionRecord[]> {
    const statusFilter = options.status && options.status !== 'ALL' ? options.status : null;
    const rows = statusFilter
      ? await conn.getAllAsync<ScheduledSqlRow>(
          `${SCHEDULED_JOIN_SELECT}
           WHERE st.status = ?
           ORDER BY st.next_due_date ASC, st.title COLLATE NOCASE ASC;`,
          [statusFilter]
        )
      : await conn.getAllAsync<ScheduledSqlRow>(
          `${SCHEDULED_JOIN_SELECT}
           ORDER BY CASE st.status WHEN 'ACTIVE' THEN 0 WHEN 'PAUSED' THEN 1 ELSE 2 END,
                    st.next_due_date ASC,
                    st.title COLLATE NOCASE ASC;`
        );
    return rows.map(mapScheduledRow);
  }

  async listActiveDueOrWithinLead(
    maxDueDate: LocalDate,
    conn: SQLiteConnection = this.db
  ): Promise<ScheduledTransactionRecord[]> {
    const rows = await conn.getAllAsync<ScheduledSqlRow>(
      `${SCHEDULED_JOIN_SELECT}
       WHERE st.status = 'ACTIVE'
         AND st.next_due_date <= ?
       ORDER BY st.next_due_date ASC, st.created_at_utc ASC;`,
      [maxDueDate]
    );
    return rows.map(mapScheduledRow);
  }

  async getById(
    id: string,
    conn: SQLiteConnection = this.db
  ): Promise<ScheduledTransactionRecord | null> {
    const row = await conn.getFirstAsync<ScheduledSqlRow>(
      `${SCHEDULED_JOIN_SELECT}
       WHERE st.id = ?
       LIMIT 1;`,
      [id]
    );
    return row ? mapScheduledRow(row) : null;
  }

  async hasOccurrencePostedInConnection(
    conn: SQLiteConnection,
    scheduleId: string,
    occurrenceDate: LocalDate
  ): Promise<boolean> {
    const row = await conn.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM transactions
       WHERE scheduled_transaction_id = ?
         AND occurrence_date = ?
         AND deleted_at_utc IS NULL;`,
      [scheduleId, occurrenceDate]
    );
    return (row?.cnt ?? 0) > 0;
  }

  async createInConnection(
    conn: SQLiteConnection,
    input: NormalizedSaveScheduleInput,
    nowUtc: string
  ): Promise<ScheduledTransactionRecord> {
    const id = `sch_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO scheduled_transactions (
         id, title, tx_type, amount_minor, account_id, to_account_id,
         category_id, subcategory_id, frequency, interval_count, day_of_month,
         start_date, end_date, next_due_date, execution_mode, reminder_days_before,
         status, notes, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?);`,
      [
        id,
        input.title,
        input.txType,
        input.amountMinor,
        input.accountId,
        input.toAccountId,
        input.categoryId,
        input.subcategoryId,
        input.frequency,
        input.intervalCount,
        input.dayOfMonth,
        input.startDate,
        input.endDate,
        input.nextDueDate,
        input.executionMode,
        input.reminderDaysBefore,
        input.notes,
        nowUtc,
        nowUtc,
      ]
    );
    const created = await this.getById(id, conn);
    if (!created) {
      throw new DomainRuleError('Created scheduled transaction could not be loaded.');
    }
    return created;
  }

  async updateInConnection(
    conn: SQLiteConnection,
    id: string,
    input: NormalizedSaveScheduleInput,
    nextDueDate: LocalDate,
    status: ScheduleStatus,
    nowUtc: string
  ): Promise<ScheduledTransactionRecord> {
    await conn.runAsync(
      `UPDATE scheduled_transactions
       SET title = ?,
           tx_type = ?,
           amount_minor = ?,
           account_id = ?,
           to_account_id = ?,
           category_id = ?,
           subcategory_id = ?,
           frequency = ?,
           interval_count = ?,
           day_of_month = ?,
           start_date = ?,
           end_date = ?,
           next_due_date = ?,
           execution_mode = ?,
           reminder_days_before = ?,
           status = ?,
           notes = ?,
           updated_at_utc = ?
       WHERE id = ?;`,
      [
        input.title,
        input.txType,
        input.amountMinor,
        input.accountId,
        input.toAccountId,
        input.categoryId,
        input.subcategoryId,
        input.frequency,
        input.intervalCount,
        input.dayOfMonth,
        input.startDate,
        input.endDate,
        nextDueDate,
        input.executionMode,
        input.reminderDaysBefore,
        status,
        input.notes,
        nowUtc,
        id,
      ]
    );
    const updated = await this.getById(id, conn);
    if (!updated) {
      throw new DomainRuleError(`Scheduled transaction "${id}" was not found.`);
    }
    return updated;
  }

  async updateStatusAndNextDueInConnection(
    conn: SQLiteConnection,
    id: string,
    status: ScheduleStatus,
    nextDueDate: LocalDate,
    nowUtc: string
  ): Promise<ScheduledTransactionRecord> {
    await conn.runAsync(
      `UPDATE scheduled_transactions
       SET status = ?,
           next_due_date = ?,
           updated_at_utc = ?
       WHERE id = ?;`,
      [status, nextDueDate, nowUtc, id]
    );
    const updated = await this.getById(id, conn);
    if (!updated) {
      throw new DomainRuleError(`Scheduled transaction "${id}" was not found.`);
    }
    return updated;
  }

  async deleteInConnection(conn: SQLiteConnection, id: string): Promise<void> {
    await conn.runAsync(`DELETE FROM scheduled_transactions WHERE id = ?;`, [id]);
  }
}
