import { parseLocalDate, parseUtcIsoTimestamp } from '@core/domain/LocalDate';
import { toMoneyMinorUnits, toPositiveMinorUnits } from '@core/domain/MoneyMinorUnits';
import type { SQLiteConnection } from '@database/types';
import type { AccountType } from '@features/accounts/domain/AccountPolicy';
import type {
  LedgerTxType,
  TransactionRecord,
  TransactionSplitRecord,
  TransactionTagSummary,
} from '../domain/TransactionPolicy';

export interface JoinedTransactionSqlRow {
  id: string;
  tx_type: LedgerTxType;
  amount_minor: number;
  signed_delta_minor: number | null;
  currency_code: string;
  to_amount_minor: number | null;
  to_currency_code: string | null;
  fee_minor: number | null;
  fee_currency_code: string | null;
  applied_fx_numerator: string | null;
  applied_fx_denominator: string | null;
  fx_rate_scale: number | null;
  fx_effective_date: string | null;
  fx_retrieved_utc: string | null;
  fx_source: string | null;
  fx_provider_name: string | null;
  reporting_currency_at_post: string | null;
  converted_reporting_minor: number | null;
  account_id: string;
  account_name: string;
  account_type: AccountType;
  account_is_archived: number;
  to_account_id: string | null;
  to_account_name: string | null;
  to_account_type: AccountType | null;
  to_account_is_archived: number | null;
  category_id: string | null;
  category_name: string | null;
  category_icon_name: string | null;
  category_color_hex: string | null;
  category_is_archived: number | null;
  subcategory_id: string | null;
  subcategory_name: string | null;
  subcategory_is_archived: number | null;
  parent_transaction_id: string | null;
  scheduled_transaction_id: string | null;
  occurrence_date: string | null;
  contact_id: string | null;
  debt_id: string | null;
  is_split: number;
  tx_date: string;
  tx_time: string;
  title: string | null;
  notes: string | null;
  deleted_at_utc: string | null;
  created_at_utc: string;
  updated_at_utc: string;
}

export const TRANSACTION_JOIN_SELECT = `
  SELECT
    t.id,
    t.tx_type,
    t.amount_minor,
    t.signed_delta_minor,
    t.currency_code,
    t.to_amount_minor,
    t.to_currency_code,
    t.fee_minor,
    t.fee_currency_code,
    t.applied_fx_numerator,
    t.applied_fx_denominator,
    t.fx_rate_scale,
    t.fx_effective_date,
    t.fx_retrieved_utc,
    t.fx_source,
    t.fx_provider_name,
    t.reporting_currency_at_post,
    t.converted_reporting_minor,
    t.account_id,
    a.name AS account_name,
    a.account_type AS account_type,
    a.is_archived AS account_is_archived,
    t.to_account_id,
    to_a.name AS to_account_name,
    to_a.account_type AS to_account_type,
    to_a.is_archived AS to_account_is_archived,
    t.category_id,
    c.name AS category_name,
    c.icon_name AS category_icon_name,
    c.color_hex AS category_color_hex,
    c.is_archived AS category_is_archived,
    t.subcategory_id,
    sc.name AS subcategory_name,
    sc.is_archived AS subcategory_is_archived,
    t.parent_transaction_id,
    t.scheduled_transaction_id,
    t.occurrence_date,
    t.contact_id,
    t.debt_id,
    t.is_split,
    t.tx_date,
    t.tx_time,
    t.title,
    t.notes,
    t.deleted_at_utc,
    t.created_at_utc,
    t.updated_at_utc
  FROM transactions t
  INNER JOIN accounts a ON a.id = t.account_id
  LEFT JOIN accounts to_a ON to_a.id = t.to_account_id
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN categories sc ON sc.id = t.subcategory_id
`;

interface TagJoinSqlRow {
  transaction_id: string;
  tag_id: string;
  tag_name: string;
  tag_color_hex: string | null;
}

export async function loadTagsForTransactionIds(
  conn: SQLiteConnection,
  txIds: readonly string[]
): Promise<Map<string, TransactionTagSummary[]>> {
  const result = new Map<string, TransactionTagSummary[]>();
  if (txIds.length === 0) {
    return result;
  }

  // Chunk parameters defensively under SQLite 999 bind-parameter limit.
  const chunkSize = 400;
  for (let i = 0; i < txIds.length; i += chunkSize) {
    const slice = txIds.slice(i, i + chunkSize);
    const placeholders = slice.map(() => '?').join(', ');
    const rows = await conn.getAllAsync<TagJoinSqlRow>(
      `SELECT tt.transaction_id, tg.id AS tag_id, tg.name AS tag_name, tg.color_hex AS tag_color_hex
       FROM transaction_tags tt
       INNER JOIN tags tg ON tg.id = tt.tag_id
       WHERE tt.transaction_id IN (${placeholders})
       ORDER BY tg.name COLLATE NOCASE ASC;`,
      [...slice]
    );
    for (const row of rows) {
      const existing = result.get(row.transaction_id) ?? [];
      existing.push({
        id: row.tag_id,
        name: row.tag_name,
        colorHex: row.tag_color_hex,
      });
      result.set(row.transaction_id, existing);
    }
  }
  return result;
}

interface SplitJoinSqlRow {
  id: string;
  transaction_id: string;
  category_id: string;
  category_name: string | null;
  category_icon_name: string | null;
  category_color_hex: string | null;
  category_is_archived: number | null;
  subcategory_id: string | null;
  subcategory_name: string | null;
  subcategory_is_archived: number | null;
  amount_minor: number;
  note: string | null;
  created_at_utc: string;
}

export async function loadSplitsForTransactionIds(
  conn: SQLiteConnection,
  txIds: readonly string[]
): Promise<Map<string, TransactionSplitRecord[]>> {
  const result = new Map<string, TransactionSplitRecord[]>();
  if (txIds.length === 0) {
    return result;
  }

  const chunkSize = 400;
  for (let i = 0; i < txIds.length; i += chunkSize) {
    const slice = txIds.slice(i, i + chunkSize);
    const placeholders = slice.map(() => '?').join(', ');
    const rows = await conn.getAllAsync<SplitJoinSqlRow>(
      `SELECT
         ts.id,
         ts.transaction_id,
         ts.category_id,
         c.name AS category_name,
         c.icon_name AS category_icon_name,
         c.color_hex AS category_color_hex,
         c.is_archived AS category_is_archived,
         ts.subcategory_id,
         sc.name AS subcategory_name,
         sc.is_archived AS subcategory_is_archived,
         ts.amount_minor,
         ts.note,
         ts.created_at_utc
       FROM transaction_splits ts
       INNER JOIN categories c ON c.id = ts.category_id
       LEFT JOIN categories sc ON sc.id = ts.subcategory_id
       WHERE ts.transaction_id IN (${placeholders})
       ORDER BY ts.created_at_utc ASC, ts.rowid ASC;`,
      [...slice]
    );
    for (const row of rows) {
      const existing = result.get(row.transaction_id) ?? [];
      existing.push({
        id: row.id,
        transactionId: row.transaction_id,
        categoryId: row.category_id,
        categoryName: row.category_name,
        categoryIconName: row.category_icon_name,
        categoryColorHex: row.category_color_hex,
        categoryIsArchived: row.category_is_archived === 1,
        subcategoryId: row.subcategory_id,
        subcategoryName: row.subcategory_name,
        subcategoryIsArchived: row.subcategory_is_archived === 1,
        amountMinor: toPositiveMinorUnits(row.amount_minor),
        note: row.note,
        createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
      });
      result.set(row.transaction_id, existing);
    }
  }
  return result;
}

export function mapJoinedTransactionRow(
  row: JoinedTransactionSqlRow,
  tagsMap: ReadonlyMap<string, readonly TransactionTagSummary[]>,
  splitsMap?: ReadonlyMap<string, readonly TransactionSplitRecord[]>
): TransactionRecord {
  return {
    id: row.id,
    txType: row.tx_type,
    amountMinor: toPositiveMinorUnits(row.amount_minor),
    signedDeltaMinor:
      row.signed_delta_minor === null ? null : toMoneyMinorUnits(row.signed_delta_minor),
    currencyCode: row.currency_code,
    toAmountMinor: row.to_amount_minor === null ? null : toPositiveMinorUnits(row.to_amount_minor),
    toCurrencyCode: row.to_currency_code,
    feeMinor: row.fee_minor === null ? null : toMoneyMinorUnits(row.fee_minor),
    feeCurrencyCode: row.fee_currency_code,
    fxSnapshot: {
      appliedFxNumerator: row.applied_fx_numerator,
      appliedFxDenominator: row.applied_fx_denominator,
      fxRateScale: row.fx_rate_scale,
      fxEffectiveDate: row.fx_effective_date ? parseLocalDate(row.fx_effective_date) : null,
      fxRetrievedUtc: row.fx_retrieved_utc ? parseUtcIsoTimestamp(row.fx_retrieved_utc) : null,
      fxSource: row.fx_source,
      fxProviderName: row.fx_provider_name,
      reportingCurrencyAtPost: row.reporting_currency_at_post,
      convertedReportingMinor:
        row.converted_reporting_minor === null
          ? null
          : toMoneyMinorUnits(row.converted_reporting_minor),
    },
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
    categoryIconName: row.category_icon_name,
    categoryColorHex: row.category_color_hex,
    categoryIsArchived: row.category_is_archived === 1,
    subcategoryId: row.subcategory_id,
    subcategoryName: row.subcategory_name,
    subcategoryIsArchived: row.subcategory_is_archived === 1,
    parentTransactionId: row.parent_transaction_id,
    scheduledTransactionId: row.scheduled_transaction_id,
    occurrenceDate: row.occurrence_date ? parseLocalDate(row.occurrence_date) : null,
    contactId: row.contact_id,
    debtId: row.debt_id,
    isSplit: row.is_split === 1,
    splits: splitsMap?.get(row.id) ?? [],
    txDate: parseLocalDate(row.tx_date),
    txTime: row.tx_time,
    title: row.title,
    notes: row.notes,
    deletedAtUtc: row.deleted_at_utc ? parseUtcIsoTimestamp(row.deleted_at_utc) : null,
    createdAtUtc: parseUtcIsoTimestamp(row.created_at_utc),
    updatedAtUtc: parseUtcIsoTimestamp(row.updated_at_utc),
    tags: tagsMap.get(row.id) ?? [],
  };
}
