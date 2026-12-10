import type { LocalDate } from '@core/domain/LocalDate';
import type { MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError } from '@core/errors/AppError';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';
import type { TransactionFxSnapshotFields } from '@features/fx/domain/FxConversionPolicy';
import type { TransactionRecord, UserEditableTxType } from '../domain/TransactionPolicy';
import {
  loadTagsForTransactionIds,
  mapJoinedTransactionRow,
  TRANSACTION_JOIN_SELECT,
  type JoinedTransactionSqlRow,
} from './transactionRowMapper';

export interface PersistTransactionRowInput {
  readonly txType: UserEditableTxType;
  readonly amountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly toAmountMinor: MoneyMinorUnits | null;
  readonly toCurrencyCode: string | null;
  readonly feeMinor: MoneyMinorUnits | null;
  readonly feeCurrencyCode: string | null;
  readonly fxSnapshot: TransactionFxSnapshotFields;
  readonly accountId: string;
  readonly toAccountId: string | null;
  readonly categoryId: string | null;
  readonly subcategoryId: string | null;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly title: string | null;
  readonly notes: string | null;
  readonly tagIds: readonly string[];
}

export class TransactionRepository extends BaseRepository {
  async getById(
    id: string,
    conn: SQLiteConnection = this.db,
    options: { readonly includeDeleted?: boolean } = {}
  ): Promise<TransactionRecord | null> {
    const deletedClause = options.includeDeleted ? '' : 'AND t.deleted_at_utc IS NULL';
    const row = await conn.getFirstAsync<JoinedTransactionSqlRow>(
      `${TRANSACTION_JOIN_SELECT}
       WHERE t.id = ? ${deletedClause}
       LIMIT 1;`,
      [id]
    );
    if (!row) return null;
    const tagsMap = await loadTagsForTransactionIds(conn, [row.id]);
    return mapJoinedTransactionRow(row, tagsMap);
  }

  async countActiveRefundsForParent(
    parentTxId: string,
    conn: SQLiteConnection = this.db
  ): Promise<number> {
    const row = await conn.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM transactions
       WHERE parent_transaction_id = ? AND tx_type = 'REFUND' AND deleted_at_utc IS NULL;`,
      [parentTxId]
    );
    return row?.cnt ?? 0;
  }

  async insertTransactionInConnection(
    conn: SQLiteConnection,
    input: PersistTransactionRowInput,
    nowUtc: string
  ): Promise<TransactionRecord> {
    const id = `tx_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO transactions (
         id, tx_type, amount_minor, signed_delta_minor, currency_code,
         to_amount_minor, to_currency_code, fee_minor, fee_currency_code,
         applied_fx_numerator, applied_fx_denominator, fx_rate_scale,
         fx_effective_date, fx_retrieved_utc, fx_source, fx_provider_name,
         reporting_currency_at_post, converted_reporting_minor,
         account_id, to_account_id, category_id, subcategory_id,
         parent_transaction_id, scheduled_transaction_id, occurrence_date,
         contact_id, debt_id, is_split, tx_date, tx_time, title, notes,
         deleted_at_utc, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, 0, ?, ?, ?, ?, NULL, ?, ?);`,
      [
        id,
        input.txType,
        input.amountMinor,
        input.currencyCode,
        input.toAmountMinor,
        input.toCurrencyCode,
        input.feeMinor,
        input.feeCurrencyCode,
        input.fxSnapshot.appliedFxNumerator,
        input.fxSnapshot.appliedFxDenominator,
        input.fxSnapshot.fxRateScale,
        input.fxSnapshot.fxEffectiveDate,
        input.fxSnapshot.fxRetrievedUtc,
        input.fxSnapshot.fxSource,
        input.fxSnapshot.fxProviderName,
        input.fxSnapshot.reportingCurrencyAtPost,
        input.fxSnapshot.convertedReportingMinor,
        input.accountId,
        input.toAccountId,
        input.categoryId,
        input.subcategoryId,
        input.txDate,
        input.txTime,
        input.title,
        input.notes,
        nowUtc,
        nowUtc,
      ]
    );

    await this.replaceTagsInConnection(conn, id, input.tagIds);

    const created = await this.getById(id, conn);
    if (!created) {
      throw new DomainRuleError('Created transaction could not be loaded.');
    }
    return created;
  }

  async updateTransactionInConnection(
    conn: SQLiteConnection,
    id: string,
    input: PersistTransactionRowInput,
    nowUtc: string
  ): Promise<TransactionRecord> {
    await conn.runAsync(
      `UPDATE transactions
       SET tx_type = ?,
           amount_minor = ?,
           currency_code = ?,
           to_amount_minor = ?,
           to_currency_code = ?,
           fee_minor = ?,
           fee_currency_code = ?,
           applied_fx_numerator = ?,
           applied_fx_denominator = ?,
           fx_rate_scale = ?,
           fx_effective_date = ?,
           fx_retrieved_utc = ?,
           fx_source = ?,
           fx_provider_name = ?,
           reporting_currency_at_post = ?,
           converted_reporting_minor = ?,
           account_id = ?,
           to_account_id = ?,
           category_id = ?,
           subcategory_id = ?,
           tx_date = ?,
           tx_time = ?,
           title = ?,
           notes = ?,
           updated_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [
        input.txType,
        input.amountMinor,
        input.currencyCode,
        input.toAmountMinor,
        input.toCurrencyCode,
        input.feeMinor,
        input.feeCurrencyCode,
        input.fxSnapshot.appliedFxNumerator,
        input.fxSnapshot.appliedFxDenominator,
        input.fxSnapshot.fxRateScale,
        input.fxSnapshot.fxEffectiveDate,
        input.fxSnapshot.fxRetrievedUtc,
        input.fxSnapshot.fxSource,
        input.fxSnapshot.fxProviderName,
        input.fxSnapshot.reportingCurrencyAtPost,
        input.fxSnapshot.convertedReportingMinor,
        input.accountId,
        input.toAccountId,
        input.categoryId,
        input.subcategoryId,
        input.txDate,
        input.txTime,
        input.title,
        input.notes,
        nowUtc,
        id,
      ]
    );

    await this.replaceTagsInConnection(conn, id, input.tagIds);

    const updated = await this.getById(id, conn);
    if (!updated) {
      throw new DomainRuleError(`Transaction "${id}" disappeared after update.`);
    }
    return updated;
  }

  async replaceTagsInConnection(
    conn: SQLiteConnection,
    transactionId: string,
    tagIds: readonly string[]
  ): Promise<void> {
    await conn.runAsync(`DELETE FROM transaction_tags WHERE transaction_id = ?;`, [transactionId]);
    const uniqueTagIds = [...new Set(tagIds)];
    for (const tagId of uniqueTagIds) {
      await conn.runAsync(
        `INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?);`,
        [transactionId, tagId]
      );
    }
  }

  async softDeleteInConnection(
    conn: SQLiteConnection,
    id: string,
    nowUtc: string
  ): Promise<void> {
    const res = await conn.runAsync(
      `UPDATE transactions
       SET deleted_at_utc = ?, updated_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NULL;`,
      [nowUtc, nowUtc, id]
    );
    if (res.changes === 0) {
      throw new DomainRuleError(`Transaction "${id}" is already deleted or missing.`);
    }
  }

  async restoreSoftDeletedInConnection(
    conn: SQLiteConnection,
    id: string,
    nowUtc: string
  ): Promise<TransactionRecord> {
    const res = await conn.runAsync(
      `UPDATE transactions
       SET deleted_at_utc = NULL, updated_at_utc = ?
       WHERE id = ? AND deleted_at_utc IS NOT NULL;`,
      [nowUtc, id]
    );
    if (res.changes === 0) {
      throw new DomainRuleError(`Deleted transaction "${id}" could not be restored.`);
    }
    const restored = await this.getById(id, conn);
    if (!restored) {
      throw new DomainRuleError(`Restored transaction "${id}" disappeared.`);
    }
    return restored;
  }
}
