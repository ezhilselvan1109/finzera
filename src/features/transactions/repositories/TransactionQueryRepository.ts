import type { LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  toMoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';
import {
  escapeSqlLikePattern,
  validateFilterSpec,
  type CurrencyCashflowSubtotal,
  type LedgerTypeTab,
  type TransactionFilterSpec,
} from '../domain/TransactionFilterPolicy';
import type { TransactionRecord } from '../domain/TransactionPolicy';
import {
  loadSplitsForTransactionIds,
  loadTagsForTransactionIds,
  mapJoinedTransactionRow,
  TRANSACTION_JOIN_SELECT,
  type JoinedTransactionSqlRow,
} from './transactionRowMapper';

export interface LedgerQueryOptions {
  readonly typeTab?: LedgerTypeTab;
  readonly startDate?: LocalDate | null;
  readonly endDate?: LocalDate | null;
  readonly searchQuery?: string;
  readonly filterSpec?: TransactionFilterSpec;
  readonly limit?: number;
  readonly offset?: number;
  readonly skipTagLoad?: boolean;
}

export type { CurrencyCashflowSubtotal };

export interface LedgerQueryResult {
  readonly items: readonly TransactionRecord[];
  readonly cashflowByCurrency: readonly CurrencyCashflowSubtotal[];
}

interface CashflowSqlRow {
  currency_code: string;
  income_minor: number;
  expense_minor: number;
}

function buildAmountSearchClause(rawQuery: string): {
  readonly sql: string;
  readonly amountParams: (string | number)[];
} {
  const cleaned = rawQuery.replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return { sql: '', amountParams: [] };
  }
  const amountParams: (string | number)[] = [];
  const extraMatches: string[] = [];
  const digitsOnly = cleaned.replace('.', '');
  if (digitsOnly.length > 0) {
    extraMatches.push(`CAST(t.amount_minor AS TEXT) LIKE ? ESCAPE '\\'`);
    amountParams.push(escapeSqlLikePattern(digitsOnly));
  }
  for (const decimals of [0, 2, 3]) {
    const code = decimals === 0 ? 'JPY' : decimals === 3 ? 'KWD' : 'INR';
    if ((cleaned.split('.')[1]?.length ?? 0) <= getCurrencyMinorUnitsDecimals(code)) {
      try {
        const exactMinor = parseMajorAmountToMinorUnits(
          cleaned,
          getCurrencyMinorUnitsDecimals(code),
          false
        );
        extraMatches.push('t.amount_minor = ?');
        amountParams.push(exactMinor);
      } catch {
        // Ignore unparseable candidate.
      }
    }
  }
  return {
    sql: extraMatches.length > 0 ? ` OR ${extraMatches.join(' OR ')}` : '',
    amountParams,
  };
}

function buildWhereClause(options: LedgerQueryOptions): {
  readonly whereSql: string;
  readonly params: (string | number)[];
} {
  const clauses: string[] = ['t.deleted_at_utc IS NULL'];
  const params: (string | number)[] = [];

  if (options.filterSpec) {
    validateFilterSpec(options.filterSpec);
  }

  // Date range precedence: filterSpec explicit dates narrow or combine cleanly with view period bounds.
  const effectiveStart = options.filterSpec?.fromDate ?? options.startDate ?? null;
  const effectiveEnd = options.filterSpec?.toDate ?? options.endDate ?? null;
  if (options.startDate && options.filterSpec?.fromDate) {
    clauses.push('t.tx_date >= ?');
    params.push(
      options.startDate > options.filterSpec.fromDate
        ? options.startDate
        : options.filterSpec.fromDate
    );
  } else if (effectiveStart) {
    clauses.push('t.tx_date >= ?');
    params.push(effectiveStart);
  }

  if (options.endDate && options.filterSpec?.toDate) {
    clauses.push('t.tx_date <= ?');
    params.push(
      options.endDate < options.filterSpec.toDate ? options.endDate : options.filterSpec.toDate
    );
  } else if (effectiveEnd) {
    clauses.push('t.tx_date <= ?');
    params.push(effectiveEnd);
  }

  // OD-P5-04 Option A: Expense tab includes both EXPENSE and REFUND offset rows so rows match Expense KPI.
  if (options.typeTab === 'EXPENSE') {
    clauses.push(`t.tx_type IN ('EXPENSE', 'REFUND')`);
  } else if (options.typeTab && options.typeTab !== 'ALL') {
    clauses.push('t.tx_type = ?');
    params.push(options.typeTab);
  }

  const filterTypes = options.filterSpec?.txTypes ?? [];
  if (filterTypes.length > 0) {
    const ph = filterTypes.map(() => '?').join(', ');
    clauses.push(`t.tx_type IN (${ph})`);
    params.push(...filterTypes);
  }

  const accountIds = options.filterSpec?.accountIds ?? [];
  if (accountIds.length > 0) {
    const ph = accountIds.map(() => '?').join(', ');
    clauses.push(`(t.account_id IN (${ph}) OR t.to_account_id IN (${ph}))`);
    params.push(...accountIds, ...accountIds);
  }

  const categoryIds = options.filterSpec?.categoryIds ?? [];
  if (categoryIds.length > 0) {
    const ph = categoryIds.map(() => '?').join(', ');
    clauses.push(
      `(t.category_id IN (${ph}) OR t.subcategory_id IN (${ph}) OR EXISTS (
         SELECT 1 FROM transaction_splits ts
         WHERE ts.transaction_id = t.id
           AND (ts.category_id IN (${ph}) OR ts.subcategory_id IN (${ph}))
       ))`
    );
    params.push(...categoryIds, ...categoryIds, ...categoryIds, ...categoryIds);
  }

  const tagIds = options.filterSpec?.tagIds ?? [];
  if (tagIds.length > 0) {
    const ph = tagIds.map(() => '?').join(', ');
    clauses.push(
      `EXISTS (
         SELECT 1 FROM transaction_tags tt
         WHERE tt.transaction_id = t.id AND tt.tag_id IN (${ph})
       )`
    );
    params.push(...tagIds);
  }

  if (
    options.filterSpec?.minAmountMinor !== null &&
    options.filterSpec?.minAmountMinor !== undefined
  ) {
    clauses.push('t.amount_minor >= ?');
    params.push(options.filterSpec.minAmountMinor);
  }
  if (
    options.filterSpec?.maxAmountMinor !== null &&
    options.filterSpec?.maxAmountMinor !== undefined
  ) {
    clauses.push('t.amount_minor <= ?');
    params.push(options.filterSpec.maxAmountMinor);
  }

  if (options.filterSpec?.includeScheduledOnly) {
    clauses.push('t.scheduled_transaction_id IS NOT NULL');
  }

  const rawSearch = options.searchQuery?.trim() ?? '';
  if (rawSearch.length > 0) {
    const likePattern = escapeSqlLikePattern(rawSearch);
    const { sql: amountClause, amountParams } = buildAmountSearchClause(rawSearch);
    const likeParams: (string | number)[] = [
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      likePattern,
      likePattern,
    ];
    params.push(...likeParams, ...amountParams);

    clauses.push(
      `(
         COALESCE(t.title, '') LIKE ? ESCAPE '\\'
         OR COALESCE(t.notes, '') LIKE ? ESCAPE '\\'
         OR COALESCE(c.name, '') LIKE ? ESCAPE '\\'
         OR COALESCE(sc.name, '') LIKE ? ESCAPE '\\'
         OR a.name LIKE ? ESCAPE '\\'
         OR COALESCE(to_a.name, '') LIKE ? ESCAPE '\\'
         OR EXISTS (
           SELECT 1 FROM contacts co
           WHERE co.id = t.contact_id AND co.name LIKE ? ESCAPE '\\'
         )
         OR EXISTS (
           SELECT 1 FROM transaction_tags tt
           INNER JOIN tags tg ON tg.id = tt.tag_id
           WHERE tt.transaction_id = t.id AND tg.name LIKE ? ESCAPE '\\'
         )
         OR EXISTS (
           SELECT 1 FROM transaction_splits ts
           INNER JOIN categories sc2 ON sc2.id = ts.category_id
           LEFT JOIN categories ssc2 ON ssc2.id = ts.subcategory_id
           WHERE ts.transaction_id = t.id
             AND (
               sc2.name LIKE ? ESCAPE '\\'
               OR COALESCE(ssc2.name, '') LIKE ? ESCAPE '\\'
               OR COALESCE(ts.note, '') LIKE ? ESCAPE '\\'
             )
         )
         ${amountClause}
       )`
    );
  }

  return {
    whereSql: `WHERE ${clauses.join(' AND ')}`,
    params,
  };
}

export class TransactionQueryRepository extends BaseRepository {
  async queryLedger(
    options: LedgerQueryOptions = {},
    conn: SQLiteConnection = this.db
  ): Promise<LedgerQueryResult> {
    const { whereSql, params } = buildWhereClause(options);
    const limit = Math.max(1, Math.min(options.limit ?? 200, 1000));
    const offset = Math.max(0, options.offset ?? 0);

    const rows = await conn.getAllAsync<JoinedTransactionSqlRow>(
      `${TRANSACTION_JOIN_SELECT}
       ${whereSql}
       ORDER BY t.tx_date DESC, t.tx_time DESC, t.created_at_utc DESC
       LIMIT ? OFFSET ?;`,
      [...params, limit, offset]
    );

    const splitTxIds = rows.filter((r) => r.is_split === 1).map((r) => r.id);
    const [tagsMap, splitsMap] = await Promise.all([
      options.skipTagLoad || rows.length === 0
        ? Promise.resolve(new Map())
        : loadTagsForTransactionIds(
            conn,
            rows.map((r) => r.id)
          ),
      splitTxIds.length > 0
        ? loadSplitsForTransactionIds(conn, splitTxIds)
        : Promise.resolve(new Map()),
    ]);

    const items = rows.map((r) => mapJoinedTransactionRow(r, tagsMap, splitsMap));

    // When the entire matching result set fits inside a single page from offset 0,
    // aggregate currency-partitioned KPIs in memory to avoid repeating an expensive 10k-row LIKE scan.
    if (offset === 0 && items.length < limit) {
      const grouped = new Map<string, { income: number; expense: number }>();
      for (const tx of items) {
        if (tx.txType !== 'EXPENSE' && tx.txType !== 'INCOME' && tx.txType !== 'REFUND') {
          continue;
        }
        const entry = grouped.get(tx.currencyCode) ?? { income: 0, expense: 0 };
        if (tx.txType === 'INCOME') {
          entry.income += tx.amountMinor;
        } else if (tx.txType === 'EXPENSE') {
          entry.expense += tx.amountMinor;
        } else if (tx.txType === 'REFUND') {
          entry.expense -= tx.amountMinor;
        }
        grouped.set(tx.currencyCode, entry);
      }
      const cashflowByCurrency: CurrencyCashflowSubtotal[] = Array.from(grouped.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currencyCode, sums]) => ({
          currencyCode,
          incomeMinor: toMoneyMinorUnits(sums.income),
          expenseMinor: toMoneyMinorUnits(sums.expense),
          netSavingsMinor: toMoneyMinorUnits(sums.income - sums.expense),
        }));
      return { items, cashflowByCurrency };
    }

    // KPI aggregate excludes TRANSFER, ADJUSTMENT, and DEBT_* strictly per BR-FIN-001/004/005, partitioned by currency.
    const kpiWhere = `${whereSql} AND t.tx_type IN ('EXPENSE', 'INCOME', 'REFUND')`;
    const kpiRows = await conn.getAllAsync<CashflowSqlRow>(
      `SELECT
         t.currency_code,
         COALESCE(SUM(CASE WHEN t.tx_type = 'INCOME' THEN t.amount_minor ELSE 0 END), 0) AS income_minor,
         COALESCE(SUM(CASE WHEN t.tx_type = 'EXPENSE' THEN t.amount_minor ELSE 0 END), 0)
           - COALESCE(SUM(CASE WHEN t.tx_type = 'REFUND' THEN t.amount_minor ELSE 0 END), 0) AS expense_minor
       FROM transactions t
       INNER JOIN accounts a ON a.id = t.account_id
       LEFT JOIN accounts to_a ON to_a.id = t.to_account_id
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN categories sc ON sc.id = t.subcategory_id
       ${kpiWhere}
       GROUP BY t.currency_code
       ORDER BY t.currency_code ASC;`,
      [...params]
    );

    const cashflowByCurrency: CurrencyCashflowSubtotal[] = kpiRows.map((row) => {
      const incomeMinor = toMoneyMinorUnits(row.income_minor);
      const expenseMinor = toMoneyMinorUnits(row.expense_minor);
      return {
        currencyCode: row.currency_code,
        incomeMinor,
        expenseMinor,
        netSavingsMinor: toMoneyMinorUnits(incomeMinor - expenseMinor),
      };
    });

    return { items, cashflowByCurrency };
  }

  async getPeriodCashflowByCurrency(
    startDate: LocalDate,
    endDate: LocalDate,
    conn: SQLiteConnection = this.db
  ): Promise<CurrencyCashflowSubtotal[]> {
    const rows = await conn.getAllAsync<CashflowSqlRow>(
      `SELECT
         t.currency_code,
         COALESCE(SUM(CASE WHEN t.tx_type = 'INCOME' THEN t.amount_minor ELSE 0 END), 0) AS income_minor,
         COALESCE(SUM(CASE WHEN t.tx_type = 'EXPENSE' THEN t.amount_minor ELSE 0 END), 0)
           - COALESCE(SUM(CASE WHEN t.tx_type = 'REFUND' THEN t.amount_minor ELSE 0 END), 0) AS expense_minor
       FROM transactions t
       WHERE t.deleted_at_utc IS NULL
         AND t.tx_date >= ?
         AND t.tx_date <= ?
         AND t.tx_type IN ('EXPENSE', 'INCOME', 'REFUND')
       GROUP BY t.currency_code
       ORDER BY t.currency_code ASC;`,
      [startDate, endDate]
    );

    return rows.map((row) => {
      const incomeMinor = toMoneyMinorUnits(row.income_minor);
      const expenseMinor = toMoneyMinorUnits(row.expense_minor);
      return {
        currencyCode: row.currency_code,
        incomeMinor,
        expenseMinor,
        netSavingsMinor: toMoneyMinorUnits(incomeMinor - expenseMinor),
      };
    });
  }

  async listRecentTransactions(
    limit = 5,
    conn: SQLiteConnection = this.db
  ): Promise<TransactionRecord[]> {
    const rows = await conn.getAllAsync<JoinedTransactionSqlRow>(
      `${TRANSACTION_JOIN_SELECT}
       WHERE t.deleted_at_utc IS NULL
       ORDER BY t.tx_date DESC, t.tx_time DESC, t.created_at_utc DESC
       LIMIT ?;`,
      [limit]
    );
    const splitTxIds = rows.filter((r) => r.is_split === 1).map((r) => r.id);
    const [tagsMap, splitsMap] = await Promise.all([
      loadTagsForTransactionIds(
        conn,
        rows.map((r) => r.id)
      ),
      splitTxIds.length > 0
        ? loadSplitsForTransactionIds(conn, splitTxIds)
        : Promise.resolve(new Map()),
    ]);
    return rows.map((r) => mapJoinedTransactionRow(r, tagsMap, splitsMap));
  }

  async listTransactionsForAccount(
    accountId: string,
    limit = 20,
    conn: SQLiteConnection = this.db
  ): Promise<TransactionRecord[]> {
    const rows = await conn.getAllAsync<JoinedTransactionSqlRow>(
      `${TRANSACTION_JOIN_SELECT}
       WHERE t.deleted_at_utc IS NULL
         AND (t.account_id = ? OR t.to_account_id = ?)
       ORDER BY t.tx_date DESC, t.tx_time DESC, t.created_at_utc DESC
       LIMIT ?;`,
      [accountId, accountId, limit]
    );
    const splitTxIds = rows.filter((r) => r.is_split === 1).map((r) => r.id);
    const [tagsMap, splitsMap] = await Promise.all([
      loadTagsForTransactionIds(
        conn,
        rows.map((r) => r.id)
      ),
      splitTxIds.length > 0
        ? loadSplitsForTransactionIds(conn, splitTxIds)
        : Promise.resolve(new Map()),
    ]);
    return rows.map((r) => mapJoinedTransactionRow(r, tagsMap, splitsMap));
  }

  async getTransactionsByIds(
    ids: readonly string[],
    conn: SQLiteConnection = this.db
  ): Promise<TransactionRecord[]> {
    const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return [];
    }
    const placeholders = uniqueIds.map(() => '?').join(', ');
    const rows = await conn.getAllAsync<JoinedTransactionSqlRow>(
      `${TRANSACTION_JOIN_SELECT}
       WHERE t.deleted_at_utc IS NULL
         AND t.id IN (${placeholders});`,
      uniqueIds
    );
    const splitTxIds = rows.filter((r) => r.is_split === 1).map((r) => r.id);
    const [tagsMap, splitsMap] = await Promise.all([
      loadTagsForTransactionIds(
        conn,
        rows.map((r) => r.id)
      ),
      splitTxIds.length > 0
        ? loadSplitsForTransactionIds(conn, splitTxIds)
        : Promise.resolve(new Map()),
    ]);
    return rows.map((r) => mapJoinedTransactionRow(r, tagsMap, splitsMap));
  }

  async listByScheduledTransactionId(
    scheduledTransactionId: string,
    limit = 50,
    conn: SQLiteConnection = this.db
  ): Promise<TransactionRecord[]> {
    const rows = await conn.getAllAsync<JoinedTransactionSqlRow>(
      `${TRANSACTION_JOIN_SELECT}
       WHERE t.deleted_at_utc IS NULL
         AND t.scheduled_transaction_id = ?
       ORDER BY t.occurrence_date DESC, t.tx_date DESC, t.created_at_utc DESC
       LIMIT ?;`,
      [scheduledTransactionId, limit]
    );
    const splitTxIds = rows.filter((r) => r.is_split === 1).map((r) => r.id);
    const [tagsMap, splitsMap] = await Promise.all([
      loadTagsForTransactionIds(
        conn,
        rows.map((r) => r.id)
      ),
      splitTxIds.length > 0
        ? loadSplitsForTransactionIds(conn, splitTxIds)
        : Promise.resolve(new Map()),
    ]);
    return rows.map((r) => mapJoinedTransactionRow(r, tagsMap, splitsMap));
  }
}
