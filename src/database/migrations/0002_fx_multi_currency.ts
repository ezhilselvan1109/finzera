import type { DatabaseMigration } from './types';

export const migration0002FxMultiCurrency: DatabaseMigration = {
  version: 2,
  name: '0002_fx_multi_currency',
  checksumSha256: 'finzera-mig-002-v2-fx-rates-and-tx-snapshots',
  async up(conn): Promise<void> {
    await conn.execAsync(`
      CREATE TABLE IF NOT EXISTS fx_rates (
        id TEXT PRIMARY KEY,
        base_currency_code TEXT NOT NULL,
        quote_currency_code TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        rate_numerator TEXT NOT NULL,
        rate_denominator TEXT NOT NULL,
        rate_scale INTEGER NOT NULL CHECK (rate_scale >= 0 AND rate_scale <= 12),
        rate_type TEXT NOT NULL CHECK (rate_type IN ('MANUAL', 'CACHED_PROVIDER')),
        source TEXT NOT NULL,
        provider_name TEXT NULL,
        retrieved_at_utc TEXT NOT NULL,
        created_at_utc TEXT NOT NULL,
        updated_at_utc TEXT NOT NULL,
        CHECK (length(base_currency_code) = 3),
        CHECK (length(quote_currency_code) = 3),
        CHECK (base_currency_code <> quote_currency_code),
        CHECK (length(rate_numerator) > 0 AND length(rate_denominator) > 0)
      );

      CREATE UNIQUE INDEX IF NOT EXISTS ux_fx_rates_pair_date_type
        ON fx_rates(base_currency_code, quote_currency_code, effective_date, rate_type);

      CREATE INDEX IF NOT EXISTS idx_fx_rates_lookup
        ON fx_rates(
          base_currency_code,
          quote_currency_code,
          rate_type,
          effective_date DESC,
          updated_at_utc DESC
        );

      CREATE INDEX IF NOT EXISTS idx_fx_rates_retrieved
        ON fx_rates(rate_type, retrieved_at_utc DESC);

      CREATE TABLE IF NOT EXISTS fx_rate_history (
        id TEXT PRIMARY KEY,
        fx_rate_id TEXT NULL,
        base_currency_code TEXT NOT NULL,
        quote_currency_code TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        rate_numerator TEXT NOT NULL,
        rate_denominator TEXT NOT NULL,
        rate_scale INTEGER NOT NULL CHECK (rate_scale >= 0 AND rate_scale <= 12),
        rate_type TEXT NOT NULL CHECK (rate_type IN ('MANUAL', 'CACHED_PROVIDER')),
        source TEXT NOT NULL,
        provider_name TEXT NULL,
        retrieved_at_utc TEXT NOT NULL,
        action TEXT NOT NULL CHECK (action IN ('CREATED', 'UPDATED', 'CLEARED')),
        recorded_at_utc TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_fx_history_pair_recorded
        ON fx_rate_history(base_currency_code, quote_currency_code, recorded_at_utc DESC);
    `);

    const existingCols = await conn.getAllAsync<{ name: string }>('PRAGMA table_info(transactions);');
    const colNames = new Set(existingCols.map((c) => c.name));

    const addColumnIfMissing = async (colName: string, definitionSql: string): Promise<void> => {
      if (!colNames.has(colName)) {
        await conn.execAsync(`ALTER TABLE transactions ADD COLUMN ${definitionSql};`);
        colNames.add(colName);
      }
    };

    await addColumnIfMissing(
      'to_amount_minor',
      'to_amount_minor INTEGER NULL CHECK (to_amount_minor IS NULL OR to_amount_minor > 0)'
    );
    await addColumnIfMissing('to_currency_code', 'to_currency_code TEXT NULL');
    await addColumnIfMissing(
      'fee_minor',
      'fee_minor INTEGER NULL CHECK (fee_minor IS NULL OR fee_minor >= 0)'
    );
    await addColumnIfMissing('fee_currency_code', 'fee_currency_code TEXT NULL');
    await addColumnIfMissing('applied_fx_numerator', 'applied_fx_numerator TEXT NULL');
    await addColumnIfMissing('applied_fx_denominator', 'applied_fx_denominator TEXT NULL');
    await addColumnIfMissing(
      'fx_rate_scale',
      'fx_rate_scale INTEGER NULL CHECK (fx_rate_scale IS NULL OR (fx_rate_scale >= 0 AND fx_rate_scale <= 12))'
    );
    await addColumnIfMissing('fx_effective_date', 'fx_effective_date TEXT NULL');
    await addColumnIfMissing('fx_retrieved_utc', 'fx_retrieved_utc TEXT NULL');
    await addColumnIfMissing('fx_source', 'fx_source TEXT NULL');
    await addColumnIfMissing('fx_provider_name', 'fx_provider_name TEXT NULL');
    await addColumnIfMissing('reporting_currency_at_post', 'reporting_currency_at_post TEXT NULL');
    await addColumnIfMissing('converted_reporting_minor', 'converted_reporting_minor INTEGER NULL');

    // Backfill destination transfer amount & currency onto existing v1 same-currency transfers without altering amount_minor.
    await conn.execAsync(`
      UPDATE transactions
      SET
        to_amount_minor = COALESCE(to_amount_minor, amount_minor),
        to_currency_code = COALESCE(
          to_currency_code,
          (SELECT a.currency_code FROM accounts a WHERE a.id = transactions.to_account_id),
          currency_code
        )
      WHERE tx_type = 'TRANSFER'
        AND to_account_id IS NOT NULL
        AND (to_amount_minor IS NULL OR to_currency_code IS NULL);
    `);
  },
};
