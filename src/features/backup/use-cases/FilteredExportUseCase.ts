import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { LocalDate } from '@core/domain/LocalDate';
import { formatMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { Logger } from '@core/logging/Logger';
import {
  cleanupStaleExportFiles,
  escapeSpreadsheetFormula,
  formatMinorToMajorDecimalString,
  shouldMaskReportValues,
} from '@features/analytics/infra/ReportExportAdapter';
import type { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import type { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import type {
  LedgerTypeTab,
  TransactionFilterSpec,
} from '@features/transactions/domain/TransactionFilterPolicy';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import type { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import { bytesToHex, type NativeCryptoProvider } from '@infra/crypto/CryptoService';
import type { AttachmentStoragePort } from '@infra/storage/AttachmentStoragePort';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import { generateUuidV4 } from '@shared/utils/uuid';
import { assertSafeArchiveEntryPath } from '../domain/BackupManifestPolicy';

export type DataExportFormat = 'CSV' | 'XLSX' | 'JSON' | 'PDF';

export interface FilteredDataExportRequest {
  readonly format: DataExportFormat;
  readonly startDate?: LocalDate | null;
  readonly endDate?: LocalDate | null;
  readonly typeTab?: LedgerTypeTab;
  readonly searchQuery?: string;
  readonly filterSpec?: TransactionFilterSpec;
  readonly includeAttachmentsZip?: boolean;
  readonly hideBalances: boolean;
  readonly allowUnmaskedWhenHidden?: boolean;
  readonly exportedAtUtc: string;
}

export interface FilteredDataExportResult {
  readonly format: DataExportFormat;
  readonly rowCount: number;
  readonly fileUri: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly attachmentsZipUri: string | null;
  readonly attachmentsCount: number;
  readonly masked: boolean;
  readonly shared: boolean;
  readonly byteLength: number;
}

const MASKED = '••••••';

function csvCell(raw: string): string {
  const escaped = escapeSpreadsheetFormula(raw);
  if (/[",\r\n]/.test(escaped)) {
    return `"${escaped.replace(/"/g, '""')}"`;
  }
  return escaped;
}

function xmlEscape(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetters(colIdx: number): string {
  let n = colIdx + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildWorksheetXml(rows: ReadonlyArray<ReadonlyArray<string>>): string {
  const body = rows
    .map((cells, rIdx) => {
      const rNum = rIdx + 1;
      const cellXml = cells
        .map((val, cIdx) => {
          const ref = `${colLetters(cIdx)}${rNum}`;
          const safe = escapeSpreadsheetFormula(val);
          return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(safe)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cellXml}</row>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

function formatExportAmount(
  minor: MoneyMinorUnits,
  currencyCode: string,
  masked: boolean
): string {
  return masked ? MASKED : formatMinorToMajorDecimalString(minor, currencyCode);
}

function buildCsvContent(
  txs: readonly TransactionRecord[],
  masked: boolean
): string {
  const headers = [
    'Date',
    'Time',
    'Type',
    'Amount',
    'Currency',
    'Account',
    'ToAccount',
    'Category',
    'Title',
    'Notes',
    'Tags',
  ];
  const lines: string[] = [headers.map(csvCell).join(',')];
  for (const tx of txs) {
    lines.push(
      [
        tx.txDate,
        tx.txTime,
        tx.txType,
        formatExportAmount(tx.amountMinor, tx.currencyCode, masked),
        tx.currencyCode,
        tx.accountName ?? tx.accountId,
        tx.toAccountName ?? tx.toAccountId ?? '',
        tx.categoryName ?? '',
        tx.title ?? '',
        tx.notes ?? '',
        tx.tags.map((t) => t.name).join('; '),
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

function buildXlsxBytes(
  txs: readonly TransactionRecord[],
  masked: boolean
): Uint8Array {
  const sheetRows: string[][] = [
    ['Date', 'Time', 'Type', 'Amount', 'Currency', 'Account', 'Category', 'Title', 'Notes'],
    ...txs.map((tx) => [
      tx.txDate,
      tx.txTime,
      tx.txType,
      formatExportAmount(tx.amountMinor, tx.currencyCode, masked),
      tx.currencyCode,
      tx.accountName ?? tx.accountId,
      tx.categoryName ?? '',
      tx.title ?? '',
      tx.notes ?? '',
    ]),
  ];

  const entries: Zippable = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Transactions" sheetId="1" r:id="rId1"/></sheets></workbook>'
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
    ),
    'xl/worksheets/sheet1.xml': strToU8(buildWorksheetXml(sheetRows)),
  };

  return zipSync(entries, { level: 6 });
}

function buildJsonContent(
  txs: readonly TransactionRecord[],
  masked: boolean,
  exportedAtUtc: string
): string {
  const payload = {
    format: 'finzera-export-v1',
    exportedAtUtc,
    masked,
    recordCount: txs.length,
    transactions: txs.map((tx) => ({
      tx_date: tx.txDate,
      tx_time: tx.txTime,
      tx_type: tx.txType,
      amount: formatExportAmount(tx.amountMinor, tx.currencyCode, masked),
      currency_code: tx.currencyCode,
      account_name: tx.accountName ?? tx.accountId,
      to_account_name: tx.toAccountName ?? tx.toAccountId ?? null,
      category_name: tx.categoryName ?? null,
      title: tx.title ?? '',
      notes: tx.notes ?? null,
      tags: tx.tags.map((t) => t.name),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

function buildPdfHtml(
  txs: readonly TransactionRecord[],
  masked: boolean,
  exportedAtUtc: string
): string {
  const rowsHtml =
    txs.length === 0
      ? '<tr><td colspan="6">No transactions matched selected filters.</td></tr>'
      : txs
          .map((tx) => {
            const amtDisplay = masked
              ? MASKED
              : formatMinorUnits(tx.amountMinor, tx.currencyCode);
            return `<tr><td>${xmlEscape(tx.txDate)}</td><td>${xmlEscape(tx.txType)}</td><td>${xmlEscape(tx.title ?? '')}</td><td>${xmlEscape(tx.categoryName ?? '—')}</td><td>${xmlEscape(tx.accountName ?? '')}</td><td class="num">${xmlEscape(amtDisplay)}</td></tr>`;
          })
          .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Finzera Transactions Export</title><style>body{font-family:-apple-system,Roboto,sans-serif;padding:20px;color:#1F2937}h1{color:#5B21B6;font-size:18px;margin-bottom:4px}p{font-size:12px;color:#6B7280;margin-top:0}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border-bottom:1px solid #E5E7EB;padding:6px 8px;text-align:left}th{background:#F3F4F6}.num{text-align:right;font-variant-numeric:tabular-nums}</style></head><body><h1>Finzera Filtered Ledger Export</h1><p>Exported: ${xmlEscape(exportedAtUtc)} • Rows: ${txs.length}${masked ? ' • Masked (Hide Balances)' : ''}</p><table><thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Category</th><th>Account</th><th class="num">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;
}

export class FilteredExportUseCase {
  constructor(
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly attachmentRepo: AttachmentRepository,
    private readonly attachmentStorage: AttachmentStoragePort,
    private readonly securityEventRepo: SecurityEventRepository,
    private readonly fs: FileSystemPort,
    private readonly crypto: NativeCryptoProvider,
    private readonly cacheDirUri: string
  ) {}

  async execute(req: FilteredDataExportRequest): Promise<FilteredDataExportResult> {
    const masked = shouldMaskReportValues(req.hideBalances, req.allowUnmaskedWhenHidden);
    const ledgerRes = await this.txQueryRepo.queryLedger({
      startDate: req.startDate ?? null,
      endDate: req.endDate ?? null,
      typeTab: req.typeTab ?? 'ALL',
      searchQuery: req.searchQuery,
      filterSpec: req.filterSpec,
      limit: 50000,
    });
    const txs = ledgerRes.items;

    const cleanCache = this.cacheDirUri.replace(/\/+$/, '');
    const exportDir = `${cleanCache}/exports`;
    await this.fs.ensureDirectory(exportDir);
    await cleanupStaleExportFiles(this.fs, cleanCache).catch(() => undefined);

    const stamp = req.exportedAtUtc.replace(/[^0-9]/g, '').slice(0, 14);
    let fileName = '';
    let fileUri = '';
    let mimeType = '';
    let byteLength = 0;

    if (req.format === 'CSV') {
      fileName = `finzera-ledger-${stamp}.csv`;
      fileUri = `${exportDir}/${fileName}`;
      mimeType = 'text/csv';
      const csv = buildCsvContent(txs, masked);
      byteLength = strToU8(csv).byteLength;
      await this.fs.writeTextAtomic(fileUri, csv);
    } else if (req.format === 'XLSX') {
      fileName = `finzera-ledger-${stamp}.xlsx`;
      fileUri = `${exportDir}/${fileName}`;
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const bytes = buildXlsxBytes(txs, masked);
      byteLength = bytes.byteLength;
      if (this.fs.writeBytesAtomic) {
        await this.fs.writeBytesAtomic(fileUri, bytes);
      } else {
        await this.fs.writeTextAtomic(fileUri, strFromU8(bytes, true));
      }
    } else if (req.format === 'JSON') {
      fileName = `finzera-ledger-${stamp}.json`;
      fileUri = `${exportDir}/${fileName}`;
      mimeType = 'application/json';
      const json = buildJsonContent(txs, masked, req.exportedAtUtc);
      byteLength = strToU8(json).byteLength;
      await this.fs.writeTextAtomic(fileUri, json);
    } else {
      fileName = `finzera-ledger-${stamp}.pdf`;
      mimeType = 'application/pdf';
      const html = buildPdfHtml(txs, masked, req.exportedAtUtc);
      const printed = await Print.printToFileAsync({ html });
      fileUri = printed.uri;
      byteLength = strToU8(html).byteLength;
    }

    let attachmentsZipUri: string | null = null;
    let attachmentsCount = 0;
    if (req.includeAttachmentsZip && txs.length > 0 && this.fs.readBytes) {
      const txIdSet = new Set(txs.map((t) => t.id));
      const allActive = await this.attachmentRepo.listAllActive();
      const matching = allActive.filter((a) => txIdSet.has(a.transactionId));
      const zipEntries: Zippable = {};
      for (const att of matching) {
        const uri = this.attachmentStorage.resolveLocalUri(att.relativePath);
        if (!(await this.fs.exists(uri))) continue;
        const data = await this.fs.readBytes(uri);
        const sha = bytesToHex(await this.crypto.sha256(data));
        if (sha !== att.sha256Hex.toLowerCase()) continue;
        const safePath = assertSafeArchiveEntryPath(att.relativePath);
        zipEntries[safePath] = [data, { level: 1 }];
        attachmentsCount += 1;
      }
      if (attachmentsCount > 0) {
        const zipBytes = zipSync(zipEntries);
        attachmentsZipUri = `${exportDir}/finzera-receipts-${stamp}.zip`;
        if (this.fs.writeBytesAtomic) {
          await this.fs.writeBytesAtomic(attachmentsZipUri, zipBytes);
        }
      }
    }

    let shared = false;
    try {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType,
          dialogTitle: `Export Finzera ${req.format}`,
          UTI: req.format === 'PDF' ? 'com.adobe.pdf' : undefined,
        });
        shared = true;
      }
    } catch (err) {
      Logger.warn('FilteredExport', 'Share sheet unavailable cleanly.', {
        format: req.format,
        reason: err instanceof Error ? err.message : 'unknown',
      });
    }

    const secId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      secId,
      'DATA_EXPORTED',
      `Exported ${txs.length} filtered transaction(s) as ${req.format}${masked ? ' (masked)' : ''}.`
    );

    Logger.info('FilteredExport', 'Filtered ledger export generated.', {
      format: req.format,
      rowCount: txs.length,
      masked,
      shared,
      attachmentsCount,
    });

    return {
      format: req.format,
      rowCount: txs.length,
      fileUri,
      fileName,
      mimeType,
      attachmentsZipUri,
      attachmentsCount,
      masked,
      shared,
      byteLength,
    };
  }
}
