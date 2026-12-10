import {
  addMinorUnits,
  getCurrencyMinorUnitsDecimals,
  normalizeCurrencyCode,
  subtractMinorUnits,
  toMoneyMinorUnits,
  toNonNegativeMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import { normalizeHexColor } from '@features/categories/domain/CategoryPolicy';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  normalizeAccountName,
  normalizeLast4Digits,
  type AccountRecord,
  type AccountType,
} from '../domain/AccountPolicy';

interface AccountRow {
  id: string;
  name: string;
  account_type: AccountType;
  currency_code: string;
  currency_minor_units: number;
  opening_balance_minor: number;
  current_balance_minor: number;
  outstanding_minor: number;
  credit_limit_minor: number | null;
  statement_day: number | null;
  due_day: number | null;
  institution_name: string | null;
  last_4_digits: string | null;
  icon_name: string;
  color_hex: string;
  is_archived: number;
  archived_at_utc: string | null;
  created_at_utc: string;
  updated_at_utc: string;
}

function mapRow(row: AccountRow): AccountRecord {
  return {
    id: row.id,
    name: row.name,
    accountType: row.account_type,
    currencyCode: row.currency_code,
    currencyMinorUnits: row.currency_minor_units,
    openingBalanceMinor: toMoneyMinorUnits(row.opening_balance_minor),
    currentBalanceMinor: toMoneyMinorUnits(row.current_balance_minor),
    outstandingMinor: toMoneyMinorUnits(row.outstanding_minor),
    creditLimitMinor:
      row.credit_limit_minor === null ? null : toMoneyMinorUnits(row.credit_limit_minor),
    statementDay: row.statement_day,
    dueDay: row.due_day,
    institutionName: row.institution_name,
    last4Digits: row.last_4_digits,
    iconName: row.icon_name,
    colorHex: row.color_hex,
    isArchived: row.is_archived === 1,
    archivedAtUtc: row.archived_at_utc,
    createdAtUtc: row.created_at_utc,
    updatedAtUtc: row.updated_at_utc,
  };
}

export interface CreateAccountInput {
  readonly accountType: AccountType;
  readonly name: string;
  readonly currencyCode: string;
  readonly openingMinor: MoneyMinorUnits;
  readonly creditLimitMinor?: MoneyMinorUnits | null;
  readonly statementDay?: number | null;
  readonly dueDay?: number | null;
  readonly institutionName?: string | null;
  readonly last4Digits?: string | null;
  readonly iconName: string;
  readonly colorHex: string;
}

export interface UpdateAccountInput {
  readonly accountType: AccountType;
  readonly name: string;
  readonly currencyCode: string;
  readonly openingMinor: MoneyMinorUnits;
  readonly creditLimitMinor?: MoneyMinorUnits | null;
  readonly statementDay?: number | null;
  readonly dueDay?: number | null;
  readonly institutionName?: string | null;
  readonly last4Digits?: string | null;
  readonly iconName: string;
  readonly colorHex: string;
}

function validateDay(day: number | null | undefined, label: string): number | null {
  if (day === undefined || day === null) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new ValidationError(`${label} must be an integer between 1 and 31.`);
  }
  return day;
}

export class AccountRepository extends BaseRepository {
  async listAll(
    options: { readonly accountType?: AccountType; readonly includeArchived?: boolean } = {},
    conn: SQLiteConnection = this.db
  ): Promise<AccountRecord[]> {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (options.accountType) {
      clauses.push('account_type = ?');
      params.push(options.accountType);
    }
    if (options.includeArchived === false) {
      clauses.push('is_archived = 0');
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await conn.getAllAsync<AccountRow>(
      `SELECT id, name, account_type, currency_code, currency_minor_units,
              opening_balance_minor, current_balance_minor, outstanding_minor,
              credit_limit_minor, statement_day, due_day, institution_name,
              last_4_digits, icon_name, color_hex, is_archived, archived_at_utc,
              created_at_utc, updated_at_utc
       FROM accounts
       ${where}
       ORDER BY is_archived ASC, account_type ASC, name COLLATE NOCASE ASC;`,
      params
    );
    return rows.map(mapRow);
  }

  async getById(id: string, conn: SQLiteConnection = this.db): Promise<AccountRecord | null> {
    const row = await conn.getFirstAsync<AccountRow>(
      `SELECT id, name, account_type, currency_code, currency_minor_units,
              opening_balance_minor, current_balance_minor, outstanding_minor,
              credit_limit_minor, statement_day, due_day, institution_name,
              last_4_digits, icon_name, color_hex, is_archived, archived_at_utc,
              created_at_utc, updated_at_utc
       FROM accounts
       WHERE id = ?;`,
      [id]
    );
    return row ? mapRow(row) : null;
  }

  async getReferenceCounts(
    id: string,
    conn: SQLiteConnection = this.db
  ): Promise<{
    readonly transactions: number;
    readonly scheduledTransactions: number;
    readonly debts: number;
    readonly total: number;
  }> {
    const [txRow, schedRow, debtRow, repayRow, subRow] = await Promise.all([
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM transactions WHERE account_id = ? OR to_account_id = ?;`,
        [id, id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM scheduled_transactions WHERE account_id = ? OR to_account_id = ?;`,
        [id, id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM debts WHERE account_id = ?;`,
        [id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM debt_repayments WHERE account_id = ?;`,
        [id]
      ),
      conn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM subscriptions WHERE account_id = ?;`,
        [id]
      ),
    ]);

    const transactions = txRow?.cnt ?? 0;
    const scheduledTransactions = schedRow?.cnt ?? 0;
    const debts = (debtRow?.cnt ?? 0) + (repayRow?.cnt ?? 0);
    const total = transactions + scheduledTransactions + debts + (subRow?.cnt ?? 0);
    return { transactions, scheduledTransactions, debts, total };
  }

  private async assertUniqueActiveName(
    conn: SQLiteConnection,
    name: string,
    excludeId?: string
  ): Promise<void> {
    const existing = await conn.getFirstAsync<{ id: string }>(
      `SELECT id FROM accounts
       WHERE lower(trim(name)) = lower(trim(?))
         AND is_archived = 0
         ${excludeId ? 'AND id <> ?' : ''}
       LIMIT 1;`,
      excludeId ? [name, excludeId] : [name]
    );
    if (existing) {
      throw new DomainRuleError(`An active account named "${name}" already exists.`);
    }
  }

  async createAccount(input: CreateAccountInput): Promise<AccountRecord> {
    const name = normalizeAccountName(input.name);
    const currencyCode = normalizeCurrencyCode(input.currencyCode);
    const minorUnits = getCurrencyMinorUnitsDecimals(currencyCode);
    const openingMinor = toNonNegativeMinorUnits(input.openingMinor);
    const colorHex = normalizeHexColor(input.colorHex);
    const iconName = input.iconName.trim() || 'bank';
    const institutionName = input.institutionName?.trim() ? input.institutionName.trim() : null;
    const last4Digits = normalizeLast4Digits(input.last4Digits);

    const isCard = input.accountType === 'CREDIT_CARD';
    const creditLimitMinor = isCard ? toPositiveMinorUnits(input.creditLimitMinor ?? 0) : null;
    const statementDay = isCard ? validateDay(input.statementDay, 'Statement day') : null;
    const dueDay = isCard ? validateDay(input.dueDay, 'Due day') : null;

    const currentBalanceMinor = isCard ? toMoneyMinorUnits(0) : openingMinor;
    const outstandingMinor = isCard ? openingMinor : toMoneyMinorUnits(0);

    return this.txManager.runInTransaction(async (conn) => {
      await this.assertUniqueActiveName(conn, name);

      const id = `acc_${generateUuidV4()}`;
      const now = this.utcNow();
      await conn.runAsync(
        `INSERT INTO accounts (
           id, name, account_type, currency_code, currency_minor_units,
           opening_balance_minor, current_balance_minor, outstanding_minor,
           credit_limit_minor, statement_day, due_day, institution_name,
           last_4_digits, icon_name, color_hex, is_archived, archived_at_utc,
           created_at_utc, updated_at_utc
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?);`,
        [
          id,
          name,
          input.accountType,
          currencyCode,
          minorUnits,
          openingMinor,
          currentBalanceMinor,
          outstandingMinor,
          creditLimitMinor,
          statementDay,
          dueDay,
          institutionName,
          last4Digits,
          iconName,
          colorHex,
          now,
          now,
        ]
      );

      const created = await this.getById(id, conn);
      if (!created) {
        throw new DomainRuleError('Newly created account could not be loaded.');
      }
      return created;
    });
  }

  async updateAccount(id: string, input: UpdateAccountInput): Promise<AccountRecord> {
    const name = normalizeAccountName(input.name);
    const currencyCode = normalizeCurrencyCode(input.currencyCode);
    const minorUnits = getCurrencyMinorUnitsDecimals(currencyCode);
    const openingMinor = toNonNegativeMinorUnits(input.openingMinor);
    const colorHex = normalizeHexColor(input.colorHex);
    const iconName = input.iconName.trim() || 'bank';
    const institutionName = input.institutionName?.trim() ? input.institutionName.trim() : null;
    const last4Digits = normalizeLast4Digits(input.last4Digits);

    return this.txManager.runInTransaction(async (conn) => {
      const existing = await this.getById(id, conn);
      if (!existing) {
        throw new DomainRuleError(`Account "${id}" was not found.`);
      }

      if (existing.accountType !== input.accountType) {
        throw new ValidationError('Account type cannot be changed after creation.');
      }

      const refs = await this.getReferenceCounts(id, conn);
      if (refs.total > 0 && existing.currencyCode !== currencyCode) {
        throw new ValidationError(
          `Account currency cannot be changed after financial transactions exist (${existing.currencyCode}).`
        );
      }

      if (!existing.isArchived) {
        await this.assertUniqueActiveName(conn, name, id);
      }

      const isCard = existing.accountType === 'CREDIT_CARD';
      const creditLimitMinor = isCard ? toPositiveMinorUnits(input.creditLimitMinor ?? 0) : null;
      const statementDay = isCard ? validateDay(input.statementDay, 'Statement day') : null;
      const dueDay = isCard ? validateDay(input.dueDay, 'Due day') : null;

      const openingDelta = subtractMinorUnits(openingMinor, existing.openingBalanceMinor);
      const nextCurrentBalanceMinor = isCard
        ? toMoneyMinorUnits(0)
        : addMinorUnits(existing.currentBalanceMinor, openingDelta);
      const nextOutstandingMinor = isCard
        ? addMinorUnits(existing.outstandingMinor, openingDelta)
        : toMoneyMinorUnits(0);

      const now = this.utcNow();
      await conn.runAsync(
        `UPDATE accounts
         SET name = ?,
             currency_code = ?,
             currency_minor_units = ?,
             opening_balance_minor = ?,
             current_balance_minor = ?,
             outstanding_minor = ?,
             credit_limit_minor = ?,
             statement_day = ?,
             due_day = ?,
             institution_name = ?,
             last_4_digits = ?,
             icon_name = ?,
             color_hex = ?,
             updated_at_utc = ?
         WHERE id = ?;`,
        [
          name,
          currencyCode,
          minorUnits,
          openingMinor,
          nextCurrentBalanceMinor,
          nextOutstandingMinor,
          creditLimitMinor,
          statementDay,
          dueDay,
          institutionName,
          last4Digits,
          iconName,
          colorHex,
          now,
          id,
        ]
      );

      const updated = await this.getById(id, conn);
      if (!updated) {
        throw new DomainRuleError(`Account "${id}" disappeared after update.`);
      }
      return updated;
    });
  }

  async archiveAccount(id: string): Promise<AccountRecord> {
    return this.txManager.runInTransaction(async (conn) => {
      const existing = await this.getById(id, conn);
      if (!existing) {
        throw new DomainRuleError(`Account "${id}" was not found.`);
      }
      if (!existing.isArchived) {
        const now = this.utcNow();
        await conn.runAsync(
          `UPDATE accounts
           SET is_archived = 1, archived_at_utc = ?, updated_at_utc = ?
           WHERE id = ?;`,
          [now, now, id]
        );
      }
      const archived = await this.getById(id, conn);
      if (!archived) {
        throw new DomainRuleError(`Account "${id}" disappeared after archive.`);
      }
      return archived;
    });
  }

  async unarchiveAccount(id: string): Promise<AccountRecord> {
    return this.txManager.runInTransaction(async (conn) => {
      const existing = await this.getById(id, conn);
      if (!existing) {
        throw new DomainRuleError(`Account "${id}" was not found.`);
      }
      if (existing.isArchived) {
        await this.assertUniqueActiveName(conn, existing.name, id);
        const now = this.utcNow();
        await conn.runAsync(
          `UPDATE accounts
           SET is_archived = 0, archived_at_utc = NULL, updated_at_utc = ?
           WHERE id = ?;`,
          [now, id]
        );
      }
      const restored = await this.getById(id, conn);
      if (!restored) {
        throw new DomainRuleError(`Account "${id}" disappeared after unarchive.`);
      }
      return restored;
    });
  }

  async deleteUnusedAccount(id: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.getById(id, conn);
      if (!existing) {
        throw new DomainRuleError(`Account "${id}" was not found.`);
      }
      const refs = await this.getReferenceCounts(id, conn);
      if (refs.total > 0) {
        throw new DomainRuleError(
          'This account is referenced by historical financial records and cannot be permanently deleted. Archive it instead.'
        );
      }
      await conn.runAsync(`DELETE FROM accounts WHERE id = ?;`, [id]);
    });
  }

  /**
   * Applies signed integer balance/outstanding deltas inside an active TransactionManager lock.
   * Negative card outstanding is permitted per BR-FIN-003 credit-surplus overpayment rules.
   */
  async applyBalanceDeltasInConnection(
    conn: SQLiteConnection,
    accountId: string,
    currentBalanceDeltaMinor: number,
    outstandingDeltaMinor: number,
    updatedAtUtc: string
  ): Promise<AccountRecord> {
    const existing = await this.getById(accountId, conn);
    if (!existing) {
      throw new DomainRuleError(`Account "${accountId}" was not found.`);
    }

    const nextCurrentBalanceMinor = addMinorUnits(
      existing.currentBalanceMinor,
      toMoneyMinorUnits(currentBalanceDeltaMinor)
    );
    const nextOutstandingMinor = addMinorUnits(
      existing.outstandingMinor,
      toMoneyMinorUnits(outstandingDeltaMinor)
    );

    await conn.runAsync(
      `UPDATE accounts
       SET current_balance_minor = ?,
           outstanding_minor = ?,
           updated_at_utc = ?
       WHERE id = ?;`,
      [nextCurrentBalanceMinor, nextOutstandingMinor, updatedAtUtc, accountId]
    );

    const updated = await this.getById(accountId, conn);
    if (!updated) {
      throw new DomainRuleError(`Account "${accountId}" could not be reloaded after update.`);
    }
    return updated;
  }
}
