import { parseLocalDate, parseUtcIsoTimestamp, type LocalDate } from '@core/domain/LocalDate';
import {
  toNonNegativeMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { DomainRuleError } from '@core/errors/AppError';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import type { AccountType } from '@features/accounts/domain/AccountPolicy';
import { generateUuidV4 } from '@shared/utils/uuid';
import type {
  DebtDirection,
  DebtRecord,
  DebtRepaymentRecord,
  DebtStatus,
} from '../domain/DebtPolicy';

interface DebtSqlRow {
  id: string;
  contact_id: string;
  contact_name: string;
  contact_is_archived: number;
  direction: DebtDirection;
  principal_minor: number;
  remaining_minor: number;
  account_id: string;
  account_name: string;
  account_type: AccountType;
  account_currency: string;
  account_is_archived: number;
  principal_tx_id: string;
  debt_date: string;
  due_date: string | null;
  status: DebtStatus;
  note: string | null;
  deleted_at_utc: string | null;
  created_at_utc: string;
  updated_at_utc: string;
}

interface RepaymentSqlRow {
  id: string;
  debt_id: string;
  amount_minor: number;
  account_id: string;
  account_name: string;
  account_type: AccountType;
  account_currency: string;
  account_is_archived: number;
  ledger_tx_id: string;
  repayment_date: string;
  note: string | null;
  deleted_at_utc: string | null;
  created_at_utc: string;
  updated_at_utc: string;
}

const DEBT_JOIN_SELECT = `
  SELECT
    d.id,
    d.contact_id,
    c.name AS contact_name,
    c.is_archived AS contact_is_archived,
    d.direction,
    d.principal_minor,
    d.remaining_minor,
    d.account_id,
    a.name AS account_name,
    a.account_type AS account_type,
    a.currency_code AS account_currency,
    a.is_archived AS account_is_archived,
    d.principal_tx_id,
    d.debt_date,
    d.due_date,
    d.status,
    d.note,
    d.deleted_at_utc,
    d.created_at_utc,
    d.updated_at_utc
  FROM debts d
  INNER JOIN contacts c ON c.id = d.contact_id
  INNER JOIN accounts a ON a.id = d.account_id
`;

const REPAYMENT_JOIN_SELECT = `
  SELECT
    r.id,
    r.debt_id,
    r.amount_minor,
    r.account_id,
    a.name AS account_name,
    a.account_type AS account_type,
    a.currency_code AS account_currency,
    a.is_archived AS account_is_archived,
    r.ledger_tx_id,
    r.repayment_date,
    r.note,
    r.deleted_at_utc,
    r.created_at_utc,
    r.updated_at_utc
  FROM debt_repayments r
  INNER JOIN accounts a ON a.id = r.account_id
`;

function mapDebtRow(row: DebtSqlRow): DebtRecord {
  return {
    id: row.id,
    contactId: row.contact_id,
    contactName: row.contact_name,
    contactIsArchived: row.contact_is_archived === 1,
    direction: row.direction,
    principalMinor: toPositiveMinorUnits(row.principal_minor),
    remainingMinor: toNonNegativeMinorUnits(row.remaining_minor),
    currencyCode: row.account_currency,
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    accountIsArchived: row.account_is_archived === 1,
    principalTxId: row.principal_tx_id,
    debtDate: parseLocalDate(row.debt_date),
    dueDate: row.due_date ? parseLocalDate(row.due_date) : null,
    status: row.status,
    note: row.note,
    deletedAtUtc: row.deleted_at_utc ? parseUtcIsoTimestamp(row.deleted_at_utc) : null,
    createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
    updatedAtUtc: parseUtcIsoTimestamp(row.updated_at_utc),
  };
}

function mapRepaymentRow(row: RepaymentSqlRow): DebtRepaymentRecord {
  return {
    id: row.id,
    debtId: row.debt_id,
    amountMinor: toPositiveMinorUnits(row.amount_minor),
    currencyCode: row.account_currency,
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    accountIsArchived: row.account_is_archived === 1,
    ledgerTxId: row.ledger_tx_id,
    repaymentDate: parseLocalDate(row.repayment_date),
    note: row.note,
    deletedAtUtc: row.deleted_at_utc ? parseUtcIsoTimestamp(row.deleted_at_utc) : null,
    createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
    updatedAtUtc: parseUtcIsoTimestamp(row.updated_at_utc),
  };
}

export class DebtRepository extends BaseRepository {
  async listDebts(
    options: {
      readonly direction?: DebtDirection;
      readonly contactId?: string;
      readonly status?: DebtStatus | 'ACTIVE_ONLY';
    } = {},
    conn: SQLiteConnection = this.db
  ): Promise<DebtRecord[]> {
    const clauses: string[] = ['d.deleted_at_utc IS NULL'];
    const params: string[] = [];

    if (options.direction) {
      clauses.push('d.direction = ?');
      params.push(options.direction);
    }
    if (options.contactId) {
      clauses.push('d.contact_id = ?');
      params.push(options.contactId);
    }
    if (options.status === 'ACTIVE_ONLY') {
      clauses.push(`d.status IN ('OPEN', 'PARTIALLY_REPAID')`);
    } else if (options.status) {
      clauses.push('d.status = ?');
      params.push(options.status);
    }

    const rows = await conn.getAllAsync<DebtSqlRow>(
      `${DEBT_JOIN_SELECT}
       WHERE ${clauses.join(' AND ')}
       ORDER BY CASE d.status WHEN 'OPEN' THEN 0 WHEN 'PARTIALLY_REPAID' THEN 1 ELSE 2 END,
                COALESCE(d.due_date, d.debt_date) ASC,
                d.created_at_utc DESC;`,
      params
    );
    return rows.map(mapDebtRow);
  }

  async listDebtsWithDueDateUpTo(
    maxDueDate: LocalDate,
    conn: SQLiteConnection = this.db
  ): Promise<DebtRecord[]> {
    const rows = await conn.getAllAsync<DebtSqlRow>(
      `${DEBT_JOIN_SELECT}
       WHERE d.deleted_at_utc IS NULL
         AND d.status IN ('OPEN', 'PARTIALLY_REPAID')
         AND d.due_date IS NOT NULL
         AND d.due_date <= ?
       ORDER BY d.due_date ASC;`,
      [maxDueDate]
    );
    return rows.map(mapDebtRow);
  }

  async getById(id: string, conn: SQLiteConnection = this.db): Promise<DebtRecord | null> {
    const row = await conn.getFirstAsync<DebtSqlRow>(
      `${DEBT_JOIN_SELECT}
       WHERE d.id = ? AND d.deleted_at_utc IS NULL
       LIMIT 1;`,
      [id]
    );
    return row ? mapDebtRow(row) : null;
  }

  async listRepaymentsForDebt(
    debtId: string,
    conn: SQLiteConnection = this.db
  ): Promise<DebtRepaymentRecord[]> {
    const rows = await conn.getAllAsync<RepaymentSqlRow>(
      `${REPAYMENT_JOIN_SELECT}
       WHERE r.debt_id = ? AND r.deleted_at_utc IS NULL
       ORDER BY r.repayment_date DESC, r.created_at_utc DESC;`,
      [debtId]
    );
    return rows.map(mapRepaymentRow);
  }

  async getRepaymentById(
    repaymentId: string,
    conn: SQLiteConnection = this.db
  ): Promise<DebtRepaymentRecord | null> {
    const row = await conn.getFirstAsync<RepaymentSqlRow>(
      `${REPAYMENT_JOIN_SELECT}
       WHERE r.id = ? AND r.deleted_at_utc IS NULL
       LIMIT 1;`,
      [repaymentId]
    );
    return row ? mapRepaymentRow(row) : null;
  }

  async createDebtInConnection(
    conn: SQLiteConnection,
    params: {
      readonly contactId: string;
      readonly direction: DebtDirection;
      readonly principalMinor: MoneyMinorUnits;
      readonly accountId: string;
      readonly principalTxId: string;
      readonly debtDate: LocalDate;
      readonly dueDate: LocalDate | null;
      readonly note: string | null;
      readonly nowUtc: string;
    }
  ): Promise<DebtRecord> {
    const id = `dbt_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO debts (
         id, contact_id, direction, principal_minor, remaining_minor,
         account_id, principal_tx_id, debt_date, due_date, status, note,
         deleted_at_utc, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, NULL, ?, ?);`,
      [
        id,
        params.contactId,
        params.direction,
        params.principalMinor,
        params.principalMinor,
        params.accountId,
        params.principalTxId,
        params.debtDate,
        params.dueDate,
        params.note,
        params.nowUtc,
        params.nowUtc,
      ]
    );
    const created = await this.getById(id, conn);
    if (!created) {
      throw new DomainRuleError('Created debt could not be loaded.');
    }
    return created;
  }

  async updateDebtRemainingAndStatusInConnection(
    conn: SQLiteConnection,
    debtId: string,
    remainingMinor: MoneyMinorUnits,
    status: DebtStatus,
    nowUtc: string
  ): Promise<DebtRecord> {
    await conn.runAsync(
      `UPDATE debts
       SET remaining_minor = ?, status = ?, updated_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [remainingMinor, status, nowUtc, debtId]
    );
    const updated = await this.getById(debtId, conn);
    if (!updated) {
      throw new DomainRuleError(`Debt "${debtId}" was not found.`);
    }
    return updated;
  }

  async createRepaymentInConnection(
    conn: SQLiteConnection,
    params: {
      readonly debtId: string;
      readonly amountMinor: MoneyMinorUnits;
      readonly accountId: string;
      readonly ledgerTxId: string;
      readonly repaymentDate: LocalDate;
      readonly note: string | null;
      readonly nowUtc: string;
    }
  ): Promise<DebtRepaymentRecord> {
    const id = `drp_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO debt_repayments (
         id, debt_id, amount_minor, account_id, ledger_tx_id, repayment_date, note,
         deleted_at_utc, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?);`,
      [
        id,
        params.debtId,
        params.amountMinor,
        params.accountId,
        params.ledgerTxId,
        params.repaymentDate,
        params.note,
        params.nowUtc,
        params.nowUtc,
      ]
    );
    const created = await this.getRepaymentById(id, conn);
    if (!created) {
      throw new DomainRuleError('Created repayment could not be loaded.');
    }
    return created;
  }

  async updateRepaymentInConnection(
    conn: SQLiteConnection,
    repaymentId: string,
    params: {
      readonly amountMinor: MoneyMinorUnits;
      readonly accountId: string;
      readonly repaymentDate: LocalDate;
      readonly note: string | null;
      readonly nowUtc: string;
    }
  ): Promise<DebtRepaymentRecord> {
    await conn.runAsync(
      `UPDATE debt_repayments
       SET amount_minor = ?, account_id = ?, repayment_date = ?, note = ?, updated_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [
        params.amountMinor,
        params.accountId,
        params.repaymentDate,
        params.note,
        params.nowUtc,
        repaymentId,
      ]
    );
    const updated = await this.getRepaymentById(repaymentId, conn);
    if (!updated) {
      throw new DomainRuleError(`Repayment "${repaymentId}" was not found.`);
    }
    return updated;
  }

  async softDeleteRepaymentInConnection(
    conn: SQLiteConnection,
    repaymentId: string,
    nowUtc: string
  ): Promise<void> {
    await conn.runAsync(
      `UPDATE debt_repayments
       SET deleted_at_utc = ?, updated_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [nowUtc, nowUtc, repaymentId]
    );
  }

  async softDeleteDebtInConnection(
    conn: SQLiteConnection,
    debtId: string,
    nowUtc: string
  ): Promise<void> {
    await conn.runAsync(
      `UPDATE debts
       SET deleted_at_utc = ?, updated_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [nowUtc, nowUtc, debtId]
    );
  }
}
