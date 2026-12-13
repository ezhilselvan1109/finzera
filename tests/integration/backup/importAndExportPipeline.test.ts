jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(async () => ({ uri: 'file:///cache/exports/finzera-ledger-mock.pdf' })),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

import nodeCrypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import { parseImportFileToTable } from '@features/backup/domain/SpreadsheetImportParser';
import { ImportHistoryRepository } from '@features/backup/repositories/ImportHistoryRepository';
import { FilteredExportUseCase } from '@features/backup/use-cases/FilteredExportUseCase';
import { GuidedImportUseCase } from '@features/backup/use-cases/GuidedImportUseCase';
import { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import type { AttachmentStoragePort } from '@infra/storage/AttachmentStoragePort';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import { NodeSQLiteConnection } from '../../helpers/nodeSqliteConnection';

class LocalDiskFs implements FileSystemPort {
  async exists(p: string): Promise<boolean> {
    return fs.existsSync(p);
  }
  async readText(p: string): Promise<string> {
    return fs.readFileSync(p, 'utf8');
  }
  async writeTextAtomic(p: string, contents: string): Promise<void> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp`;
    fs.writeFileSync(tmp, contents, 'utf8');
    fs.renameSync(tmp, p);
  }
  async copyFile(fromPath: string, toPath: string): Promise<void> {
    fs.mkdirSync(path.dirname(toPath), { recursive: true });
    fs.copyFileSync(fromPath, toPath);
  }
  async deleteFileIfExists(p: string): Promise<void> {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  async ensureDirectory(dirPath: string): Promise<void> {
    fs.mkdirSync(dirPath, { recursive: true });
  }
  async listFilesRecursive(dirPath: string): Promise<string[]> {
    if (!fs.existsSync(dirPath)) return [];
    const results: string[] = [];
    const walk = (cur: string, rel: string) => {
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) walk(full, nextRel);
        else results.push(nextRel);
      }
    };
    walk(dirPath, '');
    return results;
  }
  async readBytes(p: string): Promise<Uint8Array> {
    return new Uint8Array(fs.readFileSync(p));
  }
  async writeBytesAtomic(p: string, bytes: Uint8Array): Promise<void> {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.tmp`;
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, p);
  }
}

describe('PHASE-08 Waves 8D & 8E: Guided Import & Filtered Export Pipeline', () => {
  const cryptoProvider = new QuickCryptoProvider(
    nodeCrypto as unknown as ConstructorParameters<typeof QuickCryptoProvider>[0]
  );

  it('TC-BAK-007/008: parses CSV + XLSX + JSON, detects duplicates & invalid rows, atomically commits valid batch & updates balances, and rejects prototype-pollution/oversized imports', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'finzera-imp-'));
    const diskFs = new LocalDiskFs();
    const db = new NodeSQLiteConnection(path.join(tmpDir, 'imp.db'));

    try {
      const txManager = new TransactionManager(db);
      await new MigrationRunner(db, txManager, DATABASE_MIGRATIONS).runPendingMigrations();

      const now = '2026-12-13T06:00:00.000Z';
      await db.runAsync(
        `INSERT INTO accounts (id, name, account_type, currency_code, opening_balance_minor, current_balance_minor, icon_name, color_hex, is_archived, created_at_utc, updated_at_utc)
         VALUES ('acc-hdfc', 'HDFC Savings', 'BANK', 'INR', 100000, 100000, 'bank', '#2563EB', 0, ?, ?);`,
        [now, now]
      );
      await db.runAsync(
        `INSERT INTO categories (id, name, tx_type, icon_name, color_hex, is_system, is_archived, created_at_utc, updated_at_utc)
         VALUES ('cat-food', 'Food & Dining', 'EXPENSE', 'utensils', '#DC2626', 1, 0, ?, ?);`,
        [now, now]
      );
      // Pre-existing tx for duplicate detection
      await db.runAsync(
        `INSERT INTO transactions (id, tx_type, account_id, category_id, amount_minor, currency_code, tx_date, tx_time, title, created_at_utc, updated_at_utc)
         VALUES ('tx-existing', 'EXPENSE', 'acc-hdfc', 'cat-food', 25000, 'INR', '2026-12-10', '10:00', 'Coffee Shop', ?, ?);`,
        [now, now]
      );

      const importUseCase = new GuidedImportUseCase(
        txManager,
        new AccountRepository(db, txManager),
        new CategoryRepository(db, txManager),
        new ImportHistoryRepository(db, txManager),
        new ApplicationSettingsRepository(db, txManager),
        new SecurityEventRepository(db, txManager),
        cryptoProvider
      );

      // 1 valid expense, 1 valid income, 1 DB duplicate, 1 bad date, 1 bad currency
      const csvText = [
        'Date,Type,Amount,Currency,Category,Title,Notes',
        '2026-12-11,EXPENSE,150.50,INR,Food & Dining,"Lunch, Cafe","Team meal"',
        '2026-12-12,INCOME,500.00,INR,,Freelance Payout,',
        '2026-12-10,EXPENSE,250.00,INR,Food & Dining,Coffee Shop,Duplicate row',
        '2026-02-31,EXPENSE,100.00,INR,Food & Dining,Invalid Calendar Day,',
        '2026-12-12,EXPENSE,10.00,USD,Food & Dining,Wrong Account Currency,',
      ].join('\r\n');

      const parsedCsv = importUseCase.parseFileBytes('statement.csv', strToU8(csvText));
      expect(parsedCsv.format).toBe('CSV');
      expect(parsedCsv.rows).toHaveLength(5);

      const dryRun = await importUseCase.runDryRunValidation({
        parsed: parsedCsv,
        mapping: parsedCsv.suggestedMapping,
        defaultAccountId: 'acc-hdfc',
      });
      expect(dryRun.validCandidates).toHaveLength(2);
      expect(dryRun.duplicateRows).toHaveLength(1);
      expect(dryRun.errorRows).toHaveLength(2);

      const committed = await importUseCase.commitImportBatch(dryRun);
      expect(committed.importedCount).toBe(2);
      expect(committed.skippedDuplicateCount).toBe(1);
      expect(committed.failedCount).toBe(2);

      // Opening 100000 - 15050 + 50000 = 134950
      const updatedAcc = await db.getFirstAsync<{ current_balance_minor: number }>(
        `SELECT current_balance_minor FROM accounts WHERE id = 'acc-hdfc';`
      );
      expect(updatedAcc?.current_balance_minor).toBe(134950);

      // Export filtered ledger -> verify CSV/XLSX/JSON + formula escaping + masking + XLSX re-import roundtrip
      const attDir = path.join(tmpDir, 'att');
      fs.mkdirSync(attDir, { recursive: true });
      const receiptData = strToU8('PNG-DATA');
      const receiptSha = Buffer.from(await cryptoProvider.sha256(receiptData)).toString('hex');
      fs.writeFileSync(path.join(attDir, 'doc1.png'), receiptData);
      await db.runAsync(
        `INSERT INTO attachments (id, transaction_id, relative_path, file_name, mime_type, file_size_bytes, sha256_hex, created_at_utc)
         VALUES ('att-exp', 'tx-existing', 'doc1.png', 'doc1.png', 'image/png', ?, ?, ?);`,
        [receiptData.byteLength, receiptSha, now]
      );

      // Insert row with spreadsheet formula injection character cleanly to verify neutralization
      await db.runAsync(
        `INSERT INTO transactions (id, tx_type, account_id, amount_minor, currency_code, tx_date, tx_time, title, created_at_utc, updated_at_utc)
         VALUES ('tx-inj', 'EXPENSE', 'acc-hdfc', 1200, 'INR', '2026-12-13', '11:00', '=cmd|calc', ?, ?);`,
        [now, now]
      );

      const attStorage: AttachmentStoragePort = {
        resolveLocalUri: (rel: string) => path.join(attDir, rel),
        storeReceiptFile: async () => {
          throw new Error('unused');
        },
        verifyStoredFile: async () => 'VERIFIED',
        deleteStoredFile: async () => undefined,
        cleanupOrphanFiles: async () => 0,
      };

      const exportUseCase = new FilteredExportUseCase(
        new TransactionQueryRepository(db, txManager),
        new AttachmentRepository(db),
        attStorage,
        new SecurityEventRepository(db, txManager),
        diskFs,
        cryptoProvider,
        path.join(tmpDir, 'cache')
      );

      // Masked CSV export (OD-P7-04 default when Hide Balances is ON)
      const maskedCsvRes = await exportUseCase.execute({
        format: 'CSV',
        hideBalances: true,
        allowUnmaskedWhenHidden: false,
        includeAttachmentsZip: true,
        exportedAtUtc: now,
      });
      expect(maskedCsvRes.masked).toBe(true);
      expect(maskedCsvRes.rowCount).toBe(4);
      expect(maskedCsvRes.attachmentsCount).toBe(1);
      expect(maskedCsvRes.attachmentsZipUri).toBeTruthy();

      const csvOut = fs.readFileSync(maskedCsvRes.fileUri, 'utf8');
      expect(csvOut).toContain('••••••');
      expect(csvOut).toContain("'=cmd|calc");
      expect(csvOut).not.toContain('150.5');

      // Verify accompanying attachments ZIP extracted cleanly before next export sweeps stale cache
      const zipExtracted = unzipSync(new Uint8Array(fs.readFileSync(maskedCsvRes.attachmentsZipUri!)));
      expect(Object.keys(zipExtracted)).toContain('doc1.png');

      // Unmasked XLSX export & parse back cleanly via SpreadsheetImportParser
      const xlsxRes = await exportUseCase.execute({
        format: 'XLSX',
        hideBalances: true,
        allowUnmaskedWhenHidden: true,
        exportedAtUtc: '2026-12-13T06:05:00.000Z',
      });
      const xlsxBytes = new Uint8Array(fs.readFileSync(xlsxRes.fileUri));
      const reparsedXlsx = parseImportFileToTable({ fileName: xlsxRes.fileName, bytes: xlsxBytes });
      expect(reparsedXlsx.format).toBe('XLSX');
      expect(reparsedXlsx.rows).toHaveLength(4);
      expect(reparsedXlsx.rows.some((r) => r.Title === "'=cmd|calc")).toBe(true);

      // JSON prototype pollution rejection check
      const badJson = '{"transactions":[{"__proto__":{"polluted":true},"Date":"2026-12-13","Amount":"10"}]}';
      expect(() =>
        parseImportFileToTable({ fileName: 'bad.json', bytes: strToU8(badJson) })
      ).toThrow('Unsafe JSON property key');

      // JSON export + re-parse roundtrip
      const jsonRes = await exportUseCase.execute({
        format: 'JSON',
        hideBalances: false,
        exportedAtUtc: '2026-12-13T06:06:00.000Z',
      });
      const jsonParsed = parseImportFileToTable({
        fileName: jsonRes.fileName,
        bytes: new Uint8Array(fs.readFileSync(jsonRes.fileUri)),
      });
      expect(jsonParsed.format).toBe('JSON');
      expect(jsonParsed.rows).toHaveLength(4);
      expect(toMoneyMinorUnits(jsonRes.rowCount)).toBe(4);

      // Verify ZIP bomb XLSX rejection on import
      const bombXlsx = zipSync({
        '[Content_Types].xml': [strToU8('<Types>' + 'A'.repeat(26 * 1024 * 1024) + '</Types>'), { level: 9 }],
        'xl/workbook.xml': [strToU8('<workbook/>'), { level: 9 }],
      });
      expect(() =>
        parseImportFileToTable({ fileName: 'bomb.xlsx', bytes: bombXlsx })
      ).toThrow();

      // Confirm prior export files were swept from cache when subsequent exports ran (OD-P7-04 hygiene)
      expect(fs.existsSync(maskedCsvRes.attachmentsZipUri!)).toBe(false);
    } finally {
      await db.closeAsync();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
