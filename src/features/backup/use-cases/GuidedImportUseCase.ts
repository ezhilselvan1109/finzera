import { nowUtcIso, type LocalDate } from '@core/domain/LocalDate';
import type { MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import { Logger } from '@core/logging/Logger';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import type { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { computeForwardAccountDeltas } from '@features/transactions/domain/TransactionReversalPolicy';
import type { NativeCryptoProvider } from '@infra/crypto/CryptoService';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  buildImportDuplicateFingerprint,
  normalizeCurrencyForImport,
  normalizeImportTxType,
  parseFlexibleImportDate,
  parseImportAmountMinor,
  parseImportFileToTable,
  sanitizeImportText,
  type ImportColumnMapping,
  type ImportDryRunSummary,
  type ImportRowValidationIssue,
  type NormalizedImportRowCandidate,
  type ParsedImportTable,
} from '../domain/SpreadsheetImportParser';
import type {
  ImportHistoryRecord,
  ImportHistoryRepository,
} from '../repositories/ImportHistoryRepository';

export type { ImportHistoryRecord };

export interface CommitImportResult {
  readonly history: ImportHistoryRecord;
  readonly importedCount: number;
  readonly skippedDuplicateCount: number;
  readonly failedCount: number;
}

export class GuidedImportUseCase {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly accountRepo: AccountRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly importHistoryRepo: ImportHistoryRepository,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly securityEventRepo: SecurityEventRepository,
    private readonly crypto: NativeCryptoProvider,
    private readonly onPostCommitMutation?: () => Promise<void>
  ) {}

  parseFileBytes(fileName: string, bytes: Uint8Array): ParsedImportTable {
    return parseImportFileToTable({ fileName, bytes });
  }

  async runDryRunValidation(params: {
    readonly parsed: ParsedImportTable;
    readonly mapping: ImportColumnMapping;
    readonly defaultAccountId: string;
  }): Promise<ImportDryRunSummary> {
    if (!params.mapping.txDate || !params.mapping.amount) {
      throw new ValidationError('Map both Date and Amount columns before previewing import.');
    }

    const [accounts, categories] = await Promise.all([
      this.accountRepo.listAll({ includeArchived: false }),
      this.categoryRepo.listAll({ includeArchived: false }),
    ]);
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    const accountByName = new Map(accounts.map((a) => [a.name.toLowerCase().trim(), a]));
    const defaultAccount = accountById.get(params.defaultAccountId);
    if (!defaultAccount) {
      throw new ValidationError('Select an active target account for imported transactions.');
    }

    const categoryByName = new Map(
      categories.map((c) => [`${c.txType}:${c.name.toLowerCase().trim()}`, c.id])
    );

    const existingRows = await this.loadExistingFingerprintSet();

    const seenInFile = new Set<string>();
    const validCandidates: NormalizedImportRowCandidate[] = [];
    const duplicateRows: ImportRowValidationIssue[] = [];
    const errorRows: ImportRowValidationIssue[] = [];

    for (let idx = 0; idx < params.parsed.rows.length; idx++) {
      const row = params.parsed.rows[idx]!;
      const rowNumber = idx + 2;
      const previewText = Object.values(row).filter(Boolean).slice(0, 4).join(' | ').slice(0, 120);

      try {
        const rawDate = row[params.mapping.txDate] ?? '';
        const rawAmount = row[params.mapping.amount] ?? '';
        const txDate = parseFlexibleImportDate(rawDate);
        const rawTimeVal = params.mapping.txTime ? (row[params.mapping.txTime] ?? '') : '';
        const txTime = /^\d{2}:\d{2}$/.test(rawTimeVal.trim()) ? rawTimeVal.trim() : '12:00';

        const rawTypeVal = params.mapping.txType ? row[params.mapping.txType] : undefined;
        const txType = normalizeImportTxType(rawTypeVal, rawAmount);

        const rawAccountName = params.mapping.accountName
          ? (row[params.mapping.accountName] ?? '').trim()
          : '';
        const matchedAccount = rawAccountName
          ? accountByName.get(rawAccountName.toLowerCase()) ?? defaultAccount
          : defaultAccount;

        const rawCurrency = params.mapping.currencyCode
          ? row[params.mapping.currencyCode]
          : undefined;
        const currencyCode = normalizeCurrencyForImport(rawCurrency, matchedAccount.currencyCode);
        if (currencyCode !== matchedAccount.currencyCode) {
          throw new ValidationError(
            `Row currency (${currencyCode}) differs from account "${matchedAccount.name}" currency (${matchedAccount.currencyCode}).`
          );
        }

        const amountMinor = parseImportAmountMinor(rawAmount, currencyCode);
        const rawTitle = params.mapping.title ? (row[params.mapping.title] ?? '') : '';
        const title = sanitizeImportText(rawTitle, 120) || `Imported ${txType.toLowerCase()}`;
        const rawNotes = params.mapping.notes ? (row[params.mapping.notes] ?? '') : '';
        const notes = rawNotes ? sanitizeImportText(rawNotes, 300) : null;

        const rawCat = params.mapping.categoryName
          ? (row[params.mapping.categoryName] ?? '').trim()
          : '';
        const categoryId = rawCat
          ? categoryByName.get(`${txType}:${rawCat.toLowerCase()}`) ?? null
          : null;

        const fingerprint = buildImportDuplicateFingerprint({
          accountId: matchedAccount.id,
          txDate,
          txType,
          amountMinor,
          currencyCode,
          title,
        });

        if (existingRows.has(fingerprint) || seenInFile.has(fingerprint)) {
          duplicateRows.push({
            rowNumber,
            reason: 'Matches an existing or earlier row (same account, date, type, amount & title).',
            rawPreview: previewText,
          });
          continue;
        }
        seenInFile.add(fingerprint);

        validCandidates.push({
          rowNumber,
          txDate,
          txTime,
          txType,
          amountMinor,
          currencyCode,
          title,
          notes,
          categoryName: categoryId,
          accountId: matchedAccount.id,
          accountName: matchedAccount.name,
          fingerprint,
        });
      } catch (err) {
        errorRows.push({
          rowNumber,
          reason: err instanceof Error ? err.message : 'Invalid row data.',
          rawPreview: previewText,
        });
      }
    }

    return {
      sourceFormat: params.parsed.format,
      fileName: params.parsed.fileName,
      targetAccountId: defaultAccount.id,
      totalRows: params.parsed.rows.length,
      validCandidates,
      duplicateRows,
      errorRows,
    };
  }

  async commitImportBatch(dryRun: ImportDryRunSummary): Promise<CommitImportResult> {
    if (dryRun.validCandidates.length === 0) {
      throw new ValidationError('No valid non-duplicate rows are available to import.');
    }

    const now = nowUtcIso();
    const importJobId = generateUuidV4(await this.crypto.randomBytes(16));

    // Pre-generate deterministic CSPRNG UUIDs outside the transaction lock cleanly.
    const generatedIds: string[] = [];
    for (let i = 0; i < dryRun.validCandidates.length; i++) {
      generatedIds.push(generateUuidV4(await this.crypto.randomBytes(16)));
    }

    const accounts = await this.accountRepo.listAll({ includeArchived: true });
    const accountMap = new Map(accounts.map((a) => [a.id, a]));

    await this.txManager.runInTransaction(async (conn) => {
      const accountDeltas = new Map<string, { cur: bigint; out: bigint }>();

      for (let i = 0; i < dryRun.validCandidates.length; i++) {
        const candidate = dryRun.validCandidates[i]!;
        const txId = generatedIds[i]!;
        const acc = accountMap.get(candidate.accountId);
        if (!acc) {
          throw new ValidationError(`Target account "${candidate.accountName}" no longer exists.`);
        }

        await conn.runAsync(
          `INSERT INTO transactions (
            id, tx_type, account_id, category_id, amount_minor, currency_code,
            tx_date, tx_time, title, notes, created_at_utc, updated_at_utc
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            txId,
            candidate.txType,
            candidate.accountId,
            candidate.categoryName,
            candidate.amountMinor,
            candidate.currencyCode,
            candidate.txDate,
            candidate.txTime,
            candidate.title,
            candidate.notes,
            now,
            now,
          ]
        );

        const deltas = computeForwardAccountDeltas({
          txType: candidate.txType,
          amountMinor: candidate.amountMinor,
          accountId: acc.id,
          accountType: acc.accountType,
        });
        for (const d of deltas) {
          const prev = accountDeltas.get(d.accountId) ?? { cur: 0n, out: 0n };
          accountDeltas.set(d.accountId, {
            cur: prev.cur + BigInt(d.currentBalanceDeltaMinor),
            out: prev.out + BigInt(d.outstandingDeltaMinor),
          });
        }
      }

      for (const [accId, delta] of accountDeltas.entries()) {
        if (delta.cur !== 0n || delta.out !== 0n) {
          await this.accountRepo.applyBalanceDeltasInConnection(
            conn,
            accId,
            Number(delta.cur),
            Number(delta.out),
            now
          );
        }
      }

      await conn.runAsync(
        `INSERT INTO import_history (
          id, source_format, file_name, target_account_id, total_rows,
          imported_count, skipped_duplicate_count, failed_count, summary_json, imported_at_utc
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          importJobId,
          dryRun.sourceFormat,
          dryRun.fileName,
          dryRun.targetAccountId,
          dryRun.totalRows,
          dryRun.validCandidates.length,
          dryRun.duplicateRows.length,
          dryRun.errorRows.length,
          JSON.stringify({
            imported: dryRun.validCandidates.length,
            duplicates: dryRun.duplicateRows.length,
            failed: dryRun.errorRows.length,
          }),
          now,
        ]
      );
    });

    await this.settingsRepo.setLastLocalMutationUtc(now).catch(() => undefined);

    const secId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      secId,
      'DATA_IMPORTED',
      `Imported ${dryRun.validCandidates.length} transaction(s) from ${dryRun.fileName}.`
    );

    if (this.onPostCommitMutation) {
      await this.onPostCommitMutation().catch(() => undefined);
    }

    useSessionStore.getState().bumpFocusTick();
    Logger.info('GuidedImport', 'Spreadsheet import batch committed.', {
      format: dryRun.sourceFormat,
      importedCount: dryRun.validCandidates.length,
      duplicateCount: dryRun.duplicateRows.length,
      failedCount: dryRun.errorRows.length,
    });

    const recent = await this.importHistoryRepo.listRecent(10);
    const history = recent.find((r) => r.id === importJobId) ?? {
      id: importJobId,
      sourceFormat: dryRun.sourceFormat,
      fileName: dryRun.fileName,
      targetAccountId: dryRun.targetAccountId,
      totalRows: dryRun.totalRows,
      importedCount: dryRun.validCandidates.length,
      skippedDuplicateCount: dryRun.duplicateRows.length,
      failedCount: dryRun.errorRows.length,
      summaryJson: null,
      importedAtUtc: now,
    };

    return {
      history,
      importedCount: dryRun.validCandidates.length,
      skippedDuplicateCount: dryRun.duplicateRows.length,
      failedCount: dryRun.errorRows.length,
    };
  }

  async listImportHistory(): Promise<ImportHistoryRecord[]> {
    return this.importHistoryRepo.listRecent(25);
  }

  private async loadExistingFingerprintSet(): Promise<Set<string>> {
    const db = (this.importHistoryRepo as unknown as { db: { getAllAsync: <T>(s: string) => Promise<T[]> } }).db;
    const rows = await db.getAllAsync<{
      account_id: string;
      tx_date: LocalDate;
      tx_type: string;
      amount_minor: MoneyMinorUnits;
      currency_code: string;
      title: string | null;
    }>(
      `SELECT account_id, tx_date, tx_type, amount_minor, currency_code, title
       FROM transactions
       WHERE deleted_at_utc IS NULL AND tx_type IN ('INCOME', 'EXPENSE');`
    );
    const set = new Set<string>();
    for (const r of rows) {
      set.add(
        buildImportDuplicateFingerprint({
          accountId: r.account_id,
          txDate: r.tx_date,
          txType: r.tx_type as 'INCOME' | 'EXPENSE',
          amountMinor: r.amount_minor,
          currencyCode: r.currency_code,
          title: r.title ?? `Imported ${r.tx_type.toLowerCase()}`,
        })
      );
    }
    return set;
  }
}
