import { parseLocalDate, parseUtcIsoTimestamp, type LocalDate, type UtcIsoTimestamp } from '@core/domain/LocalDate';
import { normalizeCurrencyCode } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import { generateUuidV4 } from '@shared/utils/uuid';

export type FxRateType = 'MANUAL' | 'CACHED_PROVIDER';

export type FxRateSourceId =
  | 'MANUAL'
  | 'FRANKFURTER_V2'
  | 'CURRENCY_API'
  | 'IDENTITY'
  | 'EXPLICIT_TRANSFER';

export type FxRateHistoryAction = 'CREATED' | 'UPDATED' | 'CLEARED';

export interface StoredFxRateRecord {
  readonly id: string;
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCode: string;
  readonly effectiveDate: LocalDate;
  readonly rateNumerator: string;
  readonly rateDenominator: string;
  readonly rateScale: number;
  readonly rateType: FxRateType;
  readonly source: string;
  readonly providerName: string | null;
  readonly retrievedAtUtc: UtcIsoTimestamp;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export interface FxRateHistoryRecord {
  readonly id: string;
  readonly fxRateId: string | null;
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCode: string;
  readonly effectiveDate: LocalDate;
  readonly rateNumerator: string;
  readonly rateDenominator: string;
  readonly rateScale: number;
  readonly rateType: FxRateType;
  readonly source: string;
  readonly providerName: string | null;
  readonly retrievedAtUtc: UtcIsoTimestamp;
  readonly action: FxRateHistoryAction;
  readonly recordedAtUtc: UtcIsoTimestamp;
}

export interface UpsertFxRateInput {
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCode: string;
  readonly effectiveDate: LocalDate;
  readonly rateNumerator: bigint;
  readonly rateDenominator: bigint;
  readonly rateScale: number;
  readonly source: string;
  readonly providerName: string | null;
  readonly retrievedAtUtc: UtcIsoTimestamp;
}

interface FxRateSqlRow {
  id: string;
  base_currency_code: string;
  quote_currency_code: string;
  effective_date: string;
  rate_numerator: string;
  rate_denominator: string;
  rate_scale: number;
  rate_type: FxRateType;
  source: string;
  provider_name: string | null;
  retrieved_at_utc: string;
  created_at_utc: string;
  updated_at_utc: string;
}

interface FxRateHistorySqlRow {
  id: string;
  fx_rate_id: string | null;
  base_currency_code: string;
  quote_currency_code: string;
  effective_date: string;
  rate_numerator: string;
  rate_denominator: string;
  rate_scale: number;
  rate_type: FxRateType;
  source: string;
  provider_name: string | null;
  retrieved_at_utc: string;
  action: FxRateHistoryAction;
  recorded_at_utc: string;
}

function validateAndNormalizeInput(input: UpsertFxRateInput): {
  baseCurrencyCode: string;
  quoteCurrencyCode: string;
  effectiveDate: LocalDate;
  rateNumeratorStr: string;
  rateDenominatorStr: string;
  rateScale: number;
  source: string;
  providerName: string | null;
  retrievedAtUtc: UtcIsoTimestamp;
} {
  const baseCurrencyCode = normalizeCurrencyCode(input.baseCurrencyCode);
  const quoteCurrencyCode = normalizeCurrencyCode(input.quoteCurrencyCode);
  if (baseCurrencyCode === quoteCurrencyCode) {
    throw new ValidationError(`Base and quote currency codes cannot match (${baseCurrencyCode}).`);
  }
  const effectiveDate = parseLocalDate(input.effectiveDate);
  if (input.rateNumerator <= 0n || input.rateDenominator <= 0n) {
    throw new ValidationError('FX rate numerator and denominator must be strictly positive.');
  }
  if (!Number.isInteger(input.rateScale) || input.rateScale < 0 || input.rateScale > 12) {
    throw new ValidationError(`FX rate scale must be between 0 and 12 (got ${input.rateScale}).`);
  }
  const source = input.source.trim();
  if (!source) {
    throw new ValidationError('FX rate source metadata cannot be empty.');
  }
  const providerName = input.providerName ? input.providerName.trim() : null;
  const retrievedAtUtc = parseUtcIsoTimestamp(input.retrievedAtUtc);

  return {
    baseCurrencyCode,
    quoteCurrencyCode,
    effectiveDate,
    rateNumeratorStr: input.rateNumerator.toString(),
    rateDenominatorStr: input.rateDenominator.toString(),
    rateScale: input.rateScale,
    source,
    providerName,
    retrievedAtUtc,
  };
}

function mapFxRateRow(row: FxRateSqlRow): StoredFxRateRecord {
  return {
    id: row.id,
    baseCurrencyCode: row.base_currency_code,
    quoteCurrencyCode: row.quote_currency_code,
    effectiveDate: parseLocalDate(row.effective_date),
    rateNumerator: row.rate_numerator,
    rateDenominator: row.rate_denominator,
    rateScale: row.rate_scale,
    rateType: row.rate_type,
    source: row.source,
    providerName: row.provider_name,
    retrievedAtUtc: parseUtcIsoTimestamp(row.retrieved_at_utc),
    createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
    updatedAtUtc: parseUtcIsoTimestamp(row.updated_at_utc),
  };
}

function mapFxRateHistoryRow(row: FxRateHistorySqlRow): FxRateHistoryRecord {
  return {
    id: row.id,
    fxRateId: row.fx_rate_id,
    baseCurrencyCode: row.base_currency_code,
    quoteCurrencyCode: row.quote_currency_code,
    effectiveDate: parseLocalDate(row.effective_date),
    rateNumerator: row.rate_numerator,
    rateDenominator: row.rate_denominator,
    rateScale: row.rate_scale,
    rateType: row.rate_type,
    source: row.source,
    providerName: row.provider_name,
    retrievedAtUtc: parseUtcIsoTimestamp(row.retrieved_at_utc),
    action: row.action,
    recordedAtUtc: parseUtcIsoTimestamp(row.recorded_at_utc),
  };
}

export class FxRateRepository extends BaseRepository {
  async listAll(conn: SQLiteConnection = this.db): Promise<StoredFxRateRecord[]> {
    const rows = await conn.getAllAsync<FxRateSqlRow>(
      `SELECT
         id, base_currency_code, quote_currency_code, effective_date,
         rate_numerator, rate_denominator, rate_scale, rate_type,
         source, provider_name, retrieved_at_utc, created_at_utc, updated_at_utc
       FROM fx_rates
       ORDER BY
         CASE WHEN rate_type = 'MANUAL' THEN 0 ELSE 1 END ASC,
         effective_date DESC,
         updated_at_utc DESC;`
    );
    return rows.map(mapFxRateRow);
  }

  async listRateHistory(
    filters: { readonly baseCurrencyCode?: string; readonly quoteCurrencyCode?: string; readonly limit?: number } = {},
    conn: SQLiteConnection = this.db
  ): Promise<FxRateHistoryRecord[]> {
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (filters.baseCurrencyCode && filters.quoteCurrencyCode) {
      const base = normalizeCurrencyCode(filters.baseCurrencyCode);
      const quote = normalizeCurrencyCode(filters.quoteCurrencyCode);
      where.push(
        `((base_currency_code = ? AND quote_currency_code = ?) OR (base_currency_code = ? AND quote_currency_code = ?))`
      );
      params.push(base, quote, quote, base);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.max(1, Math.min(200, filters.limit ?? 50));
    params.push(limit);

    const rows = await conn.getAllAsync<FxRateHistorySqlRow>(
      `SELECT
         id, fx_rate_id, base_currency_code, quote_currency_code, effective_date,
         rate_numerator, rate_denominator, rate_scale, rate_type,
         source, provider_name, retrieved_at_utc, action, recorded_at_utc
       FROM fx_rate_history
       ${whereSql}
       ORDER BY recorded_at_utc DESC, rowid DESC
       LIMIT ?;`,
      params
    );
    return rows.map(mapFxRateHistoryRow);
  }

  async upsertManualRate(input: UpsertFxRateInput): Promise<StoredFxRateRecord> {
    return this.txManager.runInTransaction((conn) => this.upsertManualRateInConnection(conn, input));
  }

  async upsertManualRateInConnection(
    conn: SQLiteConnection,
    input: UpsertFxRateInput
  ): Promise<StoredFxRateRecord> {
    const clean = validateAndNormalizeInput(input);
    const now = this.utcNow();

    const existing = await conn.getFirstAsync<FxRateSqlRow>(
      `SELECT
         id, base_currency_code, quote_currency_code, effective_date,
         rate_numerator, rate_denominator, rate_scale, rate_type,
         source, provider_name, retrieved_at_utc, created_at_utc, updated_at_utc
       FROM fx_rates
       WHERE base_currency_code = ?
         AND quote_currency_code = ?
         AND effective_date = ?
         AND rate_type = 'MANUAL'
       LIMIT 1;`,
      [clean.baseCurrencyCode, clean.quoteCurrencyCode, clean.effectiveDate]
    );

    if (existing) {
      await conn.runAsync(
        `INSERT INTO fx_rate_history (
           id, fx_rate_id, base_currency_code, quote_currency_code, effective_date,
           rate_numerator, rate_denominator, rate_scale, rate_type,
           source, provider_name, retrieved_at_utc, action, recorded_at_utc
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UPDATED', ?);`,
        [
          `fxh_${generateUuidV4()}`,
          existing.id,
          existing.base_currency_code,
          existing.quote_currency_code,
          existing.effective_date,
          existing.rate_numerator,
          existing.rate_denominator,
          existing.rate_scale,
          existing.rate_type,
          existing.source,
          existing.provider_name,
          existing.retrieved_at_utc,
          now,
        ]
      );

      await conn.runAsync(
        `UPDATE fx_rates
         SET
           rate_numerator = ?,
           rate_denominator = ?,
           rate_scale = ?,
           source = ?,
           provider_name = ?,
           retrieved_at_utc = ?,
           updated_at_utc = ?
         WHERE id = ?;`,
        [
          clean.rateNumeratorStr,
          clean.rateDenominatorStr,
          clean.rateScale,
          clean.source,
          clean.providerName,
          clean.retrievedAtUtc,
          now,
          existing.id,
        ]
      );

      const updated = await conn.getFirstAsync<FxRateSqlRow>(
        `SELECT * FROM fx_rates WHERE id = ? LIMIT 1;`,
        [existing.id]
      );
      if (!updated) {
        throw new DomainRuleError('Updated manual FX rate could not be reloaded.');
      }
      return mapFxRateRow(updated);
    }

    const id = `fxr_${generateUuidV4()}`;
    await conn.runAsync(
      `INSERT INTO fx_rates (
         id, base_currency_code, quote_currency_code, effective_date,
         rate_numerator, rate_denominator, rate_scale, rate_type,
         source, provider_name, retrieved_at_utc, created_at_utc, updated_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'MANUAL', ?, ?, ?, ?, ?);`,
      [
        id,
        clean.baseCurrencyCode,
        clean.quoteCurrencyCode,
        clean.effectiveDate,
        clean.rateNumeratorStr,
        clean.rateDenominatorStr,
        clean.rateScale,
        clean.source,
        clean.providerName,
        clean.retrievedAtUtc,
        now,
        now,
      ]
    );

    await conn.runAsync(
      `INSERT INTO fx_rate_history (
         id, fx_rate_id, base_currency_code, quote_currency_code, effective_date,
         rate_numerator, rate_denominator, rate_scale, rate_type,
         source, provider_name, retrieved_at_utc, action, recorded_at_utc
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', ?, ?, ?, 'CREATED', ?);`,
      [
        `fxh_${generateUuidV4()}`,
        id,
        clean.baseCurrencyCode,
        clean.quoteCurrencyCode,
        clean.effectiveDate,
        clean.rateNumeratorStr,
        clean.rateDenominatorStr,
        clean.rateScale,
        clean.source,
        clean.providerName,
        clean.retrievedAtUtc,
        now,
      ]
    );

    const created = await conn.getFirstAsync<FxRateSqlRow>(
      `SELECT * FROM fx_rates WHERE id = ? LIMIT 1;`,
      [id]
    );
    if (!created) {
      throw new DomainRuleError('Created manual FX rate could not be reloaded.');
    }
    return mapFxRateRow(created);
  }

  /**
   * Contract 1 & 3 guarantee:
   * - Single atomic TransactionManager write for an entire validated batch from ONE provider.
   * - Never inserts, modifies, or deletes any 'MANUAL' rows (`ON CONFLICT ... WHERE rate_type = 'CACHED_PROVIDER'`).
   */
  async upsertProviderRatesBatch(inputs: readonly UpsertFxRateInput[]): Promise<StoredFxRateRecord[]> {
    if (inputs.length === 0) {
      return [];
    }

    const normalized = inputs.map((item) => validateAndNormalizeInput(item));
    const distinctSources = new Set(normalized.map((item) => item.source));
    if (distinctSources.size !== 1) {
      throw new DomainRuleError(
        'Provider refresh batch cannot silently mix rates from multiple providers (Contract 1).'
      );
    }

    return this.txManager.runInTransaction(async (conn) => {
      const now = this.utcNow();
      const written: StoredFxRateRecord[] = [];

      for (const clean of normalized) {
        const candidateId = `fxr_${generateUuidV4()}`;
        await conn.runAsync(
          `INSERT INTO fx_rates (
             id, base_currency_code, quote_currency_code, effective_date,
             rate_numerator, rate_denominator, rate_scale, rate_type,
             source, provider_name, retrieved_at_utc, created_at_utc, updated_at_utc
           ) VALUES (?, ?, ?, ?, ?, ?, ?, 'CACHED_PROVIDER', ?, ?, ?, ?, ?)
           ON CONFLICT(base_currency_code, quote_currency_code, effective_date, rate_type)
           DO UPDATE SET
             rate_numerator = excluded.rate_numerator,
             rate_denominator = excluded.rate_denominator,
             rate_scale = excluded.rate_scale,
             source = excluded.source,
             provider_name = excluded.provider_name,
             retrieved_at_utc = excluded.retrieved_at_utc,
             updated_at_utc = excluded.updated_at_utc;`,
          [
            candidateId,
            clean.baseCurrencyCode,
            clean.quoteCurrencyCode,
            clean.effectiveDate,
            clean.rateNumeratorStr,
            clean.rateDenominatorStr,
            clean.rateScale,
            clean.source,
            clean.providerName,
            clean.retrievedAtUtc,
            now,
            now,
          ]
        );

        const row = await conn.getFirstAsync<FxRateSqlRow>(
          `SELECT *
           FROM fx_rates
           WHERE base_currency_code = ?
             AND quote_currency_code = ?
             AND effective_date = ?
             AND rate_type = 'CACHED_PROVIDER'
           LIMIT 1;`,
          [clean.baseCurrencyCode, clean.quoteCurrencyCode, clean.effectiveDate]
        );
        if (row) {
          written.push(mapFxRateRow(row));
        }
      }

      return written;
    });
  }

  async deleteManualRate(id: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await conn.getFirstAsync<FxRateSqlRow>(
        `SELECT * FROM fx_rates WHERE id = ? AND rate_type = 'MANUAL' LIMIT 1;`,
        [id]
      );
      if (!existing) {
        return;
      }

      const now = this.utcNow();
      await conn.runAsync(
        `INSERT INTO fx_rate_history (
           id, fx_rate_id, base_currency_code, quote_currency_code, effective_date,
           rate_numerator, rate_denominator, rate_scale, rate_type,
           source, provider_name, retrieved_at_utc, action, recorded_at_utc
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', ?, ?, ?, 'CLEARED', ?);`,
        [
          `fxh_${generateUuidV4()}`,
          existing.id,
          existing.base_currency_code,
          existing.quote_currency_code,
          existing.effective_date,
          existing.rate_numerator,
          existing.rate_denominator,
          existing.rate_scale,
          existing.source,
          existing.provider_name,
          existing.retrieved_at_utc,
          now,
        ]
      );

      await conn.runAsync(`DELETE FROM fx_rates WHERE id = ? AND rate_type = 'MANUAL';`, [id]);
    });
  }
}
