import { strFromU8, unzipSync } from 'fflate';
import { parseLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  normalizeCurrencyCode,
  parseMajorAmountToMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import { validateAndParseMinimalXlsx } from '@features/analytics/infra/ReportExportAdapter';
import type { ImportSourceFormat } from '../repositories/ImportHistoryRepository';

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 50_000;

export type ImportTargetField =
  | 'txDate'
  | 'txTime'
  | 'txType'
  | 'amount'
  | 'currencyCode'
  | 'title'
  | 'notes'
  | 'categoryName'
  | 'accountName';

export type ImportColumnMapping = Readonly<Partial<Record<ImportTargetField, string | null>>>;

export interface ParsedImportTable {
  readonly format: ImportSourceFormat;
  readonly fileName: string;
  readonly headers: readonly string[];
  readonly rows: readonly Record<string, string>[];
  readonly suggestedMapping: ImportColumnMapping;
}

export interface NormalizedImportRowCandidate {
  readonly rowNumber: number;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly txType: 'INCOME' | 'EXPENSE';
  readonly amountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly title: string;
  readonly notes: string | null;
  readonly categoryName: string | null;
  readonly accountId: string;
  readonly accountName: string;
  readonly fingerprint: string;
}

export interface ImportRowValidationIssue {
  readonly rowNumber: number;
  readonly reason: string;
  readonly rawPreview: string;
}

export interface ImportDryRunSummary {
  readonly sourceFormat: ImportSourceFormat;
  readonly fileName: string;
  readonly targetAccountId: string;
  readonly totalRows: number;
  readonly validCandidates: readonly NormalizedImportRowCandidate[];
  readonly duplicateRows: readonly ImportRowValidationIssue[];
  readonly errorRows: readonly ImportRowValidationIssue[];
}

function unescapeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function columnLettersToZeroBasedIndex(cellRef: string): number {
  const letters = /^[A-Z]+/.exec(cellRef.toUpperCase())?.[0] ?? '';
  if (!letters) return 0;
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export function inferImportFormatFromName(fileName: string): ImportSourceFormat {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.csv')) return 'CSV';
  if (lower.endsWith('.xlsx')) return 'XLSX';
  if (lower.endsWith('.json')) return 'JSON';
  throw new ValidationError(
    `Unsupported file format for "${fileName}". Select a .csv, .xlsx, or .json file.`
  );
}

export function parseCsvMatrix(csvTextRaw: string): string[][] {
  const text = csvTextRaw.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (inQuotes) {
    throw new ValidationError('Malformed CSV: unclosed quoted cell.');
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    matrix.push(row);
  }

  return matrix.filter((r) => r.some((v) => v.trim().length > 0));
}

function parseSharedStringsXml(xml: string | undefined): string[] {
  if (!xml) return [];
  const items: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const inner = siMatch[1] ?? '';
    const parts: string[] = [];
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      parts.push(unescapeXmlEntities(tMatch[1] ?? ''));
    }
    items.push(parts.join(''));
  }
  return items;
}

function parseXlsxWorksheetMatrix(
  sheetXml: string,
  sharedStrings: readonly string[]
): string[][] {
  const rows: string[][] = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowBody = rowMatch[1] ?? '';
    const cells: string[] = [];
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cellMatch: RegExpExecArray | null;
    let sequentialIdx = 0;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1] ?? '';
      const body = cellMatch[2] ?? '';
      const refMatch = /\br="([A-Z]+\d+)"/i.exec(attrs);
      const colIdx = refMatch ? columnLettersToZeroBasedIndex(refMatch[1]!) : sequentialIdx;
      sequentialIdx = colIdx + 1;

      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const cellType = typeMatch?.[1] ?? 'n';

      let value = '';
      if (cellType === 'inlineStr') {
        const inlineMatch = /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body);
        value = inlineMatch ? unescapeXmlEntities(inlineMatch[1]!) : '';
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
        const rawV = vMatch ? unescapeXmlEntities(vMatch[1]!) : '';
        if (cellType === 's') {
          const idx = Number.parseInt(rawV, 10);
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx]! : '';
        } else {
          value = rawV;
        }
      }
      while (cells.length <= colIdx) {
        cells.push('');
      }
      cells[colIdx] = value;
    }

    if (cells.some((c) => c.trim().length > 0)) {
      rows.push(cells);
    }
  }
  return rows;
}

function matrixToTableRows(matrix: string[][]): {
  readonly headers: string[];
  readonly rows: Record<string, string>[];
} {
  if (matrix.length < 2) {
    throw new ValidationError(
      'Import file must include a header row and at least one data row.'
    );
  }
  const rawHeaders = matrix[0]!.map((h, idx) => h.trim() || `Column_${idx + 1}`);
  const uniqueHeaders: string[] = [];
  const seen = new Map<string, number>();
  for (const h of rawHeaders) {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    uniqueHeaders.push(count === 0 ? h : `${h}_${count + 1}`);
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new ValidationError(`Import exceeds maximum row limit (${MAX_IMPORT_ROWS} rows).`);
  }

  const rows: Record<string, string>[] = dataRows.map((arr) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < uniqueHeaders.length; i++) {
      obj[uniqueHeaders[i]!] = (arr[i] ?? '').trim();
    }
    return obj;
  });

  return { headers: uniqueHeaders, rows };
}

function assertNoUnsafeKeys(obj: Record<string, unknown>): void {
  for (const key of Object.keys(obj)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      throw new ValidationError(`Unsafe JSON property key rejected: ${key}`);
    }
  }
}

export function detectDefaultColumnMapping(headers: readonly string[]): ImportColumnMapping {
  const findHeader = (candidates: readonly string[]): string | null => {
    for (const candidate of candidates) {
      const exact = headers.find((h) => h.toLowerCase().trim() === candidate);
      if (exact) return exact;
    }
    for (const candidate of candidates) {
      const partial = headers.find((h) => h.toLowerCase().includes(candidate));
      if (partial) return partial;
    }
    return null;
  };

  return {
    txDate: findHeader(['tx_date', 'date', 'transaction date', 'posted_date', 'day']),
    txTime: findHeader(['tx_time', 'time']),
    txType: findHeader(['tx_type', 'type', 'transaction type', 'kind', 'direction']),
    amount: findHeader(['amount', 'amount_major', 'value', 'total', 'debit_credit']),
    currencyCode: findHeader(['currency', 'currency_code', 'ccy']),
    title: findHeader(['title', 'description', 'memo', 'payee', 'merchant', 'narration']),
    notes: findHeader(['notes', 'note', 'remark', 'details']),
    categoryName: findHeader(['category', 'category_name']),
    accountName: findHeader(['account', 'account_name', 'wallet']),
  };
}

export function parseImportFileToTable(params: {
  readonly fileName: string;
  readonly bytes: Uint8Array;
}): ParsedImportTable {
  if (params.bytes.byteLength === 0) {
    throw new ValidationError('Selected import file is empty.');
  }
  if (params.bytes.byteLength > MAX_IMPORT_FILE_BYTES) {
    throw new ValidationError(
      `Import file exceeds maximum supported size (${MAX_IMPORT_FILE_BYTES} bytes).`
    );
  }

  const format = inferImportFormatFromName(params.fileName);

  if (format === 'CSV') {
    const csvText = new TextDecoder().decode(params.bytes);
    const matrix = parseCsvMatrix(csvText);
    const table = matrixToTableRows(matrix);
    return {
      format,
      fileName: params.fileName,
      headers: table.headers,
      rows: table.rows,
      suggestedMapping: detectDefaultColumnMapping(table.headers),
    };
  }

  if (format === 'XLSX') {
    const validated = validateAndParseMinimalXlsx(params.bytes);
    const allZip = unzipSync(params.bytes);
    const sharedStringsXml = allZip['xl/sharedStrings.xml']
      ? strFromU8(allZip['xl/sharedStrings.xml'])
      : undefined;
    const sharedStrings = parseSharedStringsXml(sharedStringsXml);

    const sheetPaths = Object.keys(validated.sheetXmlByPath).sort();
    const firstSheetPath =
      validated.sheetXmlByPath['xl/worksheets/sheet1.xml']
        ? 'xl/worksheets/sheet1.xml'
        : sheetPaths[0];
    if (!firstSheetPath) {
      throw new ValidationError('Workbook contains no readable worksheets.');
    }

    const matrix = parseXlsxWorksheetMatrix(
      validated.sheetXmlByPath[firstSheetPath]!,
      sharedStrings
    );
    const table = matrixToTableRows(matrix);
    return {
      format,
      fileName: params.fileName,
      headers: table.headers,
      rows: table.rows,
      suggestedMapping: detectDefaultColumnMapping(table.headers),
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(new TextDecoder().decode(params.bytes));
  } catch {
    throw new ValidationError('Invalid JSON syntax in selected import file.');
  }

  let rawItems: unknown[] = [];
  if (Array.isArray(parsedJson)) {
    rawItems = parsedJson;
  } else if (parsedJson && typeof parsedJson === 'object') {
    const record = parsedJson as Record<string, unknown>;
    assertNoUnsafeKeys(record);
    if (Array.isArray(record.transactions)) {
      rawItems = record.transactions;
    } else if (Array.isArray(record.rows)) {
      rawItems = record.rows;
    } else {
      throw new ValidationError('JSON import must contain a transaction array or { transactions: [...] }.');
    }
  } else {
    throw new ValidationError('JSON import root must be an array or object.');
  }

  if (rawItems.length === 0) {
    throw new ValidationError('JSON import contains zero rows.');
  }
  if (rawItems.length > MAX_IMPORT_ROWS) {
    throw new ValidationError(`JSON import exceeds maximum row limit (${MAX_IMPORT_ROWS} rows).`);
  }

  const headerSet = new Set<string>();
  const rows: Record<string, string>[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ValidationError('Every JSON import entry must be a key/value object.');
    }
    const rec = item as Record<string, unknown>;
    assertNoUnsafeKeys(rec);
    const rowObj: Record<string, string> = {};
    for (const [k, v] of Object.entries(rec)) {
      headerSet.add(k);
      rowObj[k] = v === null || v === undefined ? '' : String(v).trim();
    }
    rows.push(rowObj);
  }

  const headers = Array.from(headerSet);
  return {
    format,
    fileName: params.fileName,
    headers,
    rows,
    suggestedMapping: detectDefaultColumnMapping(headers),
  };
}

export function parseFlexibleImportDate(raw: string): LocalDate {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return parseLocalDate(trimmed);
  }
  const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const [, dd, mm, yyyy] = slashMatch;
    return parseLocalDate(`${yyyy}-${mm}-${dd}`);
  }
  const dashMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
  if (dashMatch) {
    const [, dd, mm, yyyy] = dashMatch;
    return parseLocalDate(`${yyyy}-${mm}-${dd}`);
  }
  throw new ValidationError(`Invalid date "${raw}" (expected YYYY-MM-DD or DD/MM/YYYY).`);
}

export function normalizeImportTxType(
  rawType: string | undefined,
  rawAmount: string
): 'INCOME' | 'EXPENSE' {
  const cleaned = (rawType ?? '').trim().toUpperCase();
  if (cleaned === 'INCOME' || cleaned === 'CR' || cleaned === 'CREDIT' || cleaned === 'IN') {
    return 'INCOME';
  }
  if (cleaned === 'EXPENSE' || cleaned === 'DR' || cleaned === 'DEBIT' || cleaned === 'OUT') {
    return 'EXPENSE';
  }
  if (!cleaned) {
    return rawAmount.trim().startsWith('+') ? 'INCOME' : 'EXPENSE';
  }
  throw new ValidationError(
    `Unsupported import transaction type "${rawType}". Expected INCOME or EXPENSE.`
  );
}

export function sanitizeImportText(raw: string, maxLen = 200): string {
  let clean = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    clean += code < 32 || code === 127 ? ' ' : raw[i]!;
  }
  return clean.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function parseImportAmountMinor(rawAmount: string, currencyCode: string): MoneyMinorUnits {
  const cleaned = rawAmount
    .trim()
    .replace(/^[+-]/, '')
    .replace(/[^0-9.,]/g, '')
    .replace(/,/g, '');
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new ValidationError(`Invalid monetary amount "${rawAmount}".`);
  }
  const decimals = getCurrencyMinorUnitsDecimals(currencyCode);
  return parseMajorAmountToMinorUnits(cleaned, decimals, false);
}

export function normalizeCurrencyForImport(raw: string | undefined, fallbackCurrency: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return fallbackCurrency;
  }
  return normalizeCurrencyCode(trimmed);
}

export function buildImportDuplicateFingerprint(params: {
  readonly accountId: string;
  readonly txDate: LocalDate;
  readonly txType: 'INCOME' | 'EXPENSE';
  readonly amountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly title: string;
}): string {
  const normTitle = params.title.toLowerCase().replace(/\s+/g, ' ').trim();
  return [
    params.accountId,
    params.txDate,
    params.txType,
    String(params.amountMinor),
    params.currencyCode.toUpperCase(),
    normTitle,
  ].join('|');
}
