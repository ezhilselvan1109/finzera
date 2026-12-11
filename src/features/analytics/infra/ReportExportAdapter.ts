import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatMinorUnits, getCurrencyMinorUnitsDecimals, toMoneyMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import { Logger } from '@core/logging/Logger';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import type { BudgetUtilizationSummary } from '@features/budgets/domain/BudgetPolicy';
import type { NetWorthBalanceSheetSnapshot } from '@features/wealth/domain/NetWorthPolicy';
import type { AnalyticsPeriodSnapshot } from '../domain/AnalyticsPolicy';
import type { DeterministicInsightCard } from '../domain/DeterministicInsightsEngine';

export type ReportExportFormat = 'CSV' | 'XLSX' | 'PDF';

export interface ReportExportPayload {
  readonly format: ReportExportFormat;
  readonly snapshot: AnalyticsPeriodSnapshot;
  readonly netWorth: NetWorthBalanceSheetSnapshot | null;
  readonly budgets: readonly BudgetUtilizationSummary[];
  readonly insights: readonly DeterministicInsightCard[];
  readonly hideBalances: boolean;
  readonly allowUnmaskedWhenHidden?: boolean;
  readonly exportedAtUtc: string;
}

export interface ExportReportResult {
  readonly format: ReportExportFormat;
  readonly fileUri: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly masked: boolean;
  readonly shared: boolean;
  readonly byteLength: number;
}

export interface XlsxValidationLimits {
  readonly maxCompressedBytes?: number;
  readonly maxUncompressedBytes?: number;
  readonly maxEntries?: number;
}

export interface ParsedMinimalXlsxWorkbook {
  readonly entryNames: readonly string[];
  readonly sheetXmlByPath: Readonly<Record<string, string>>;
  readonly totalUncompressedBytes: number;
}

const DEFAULT_MAX_COMPRESSED_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
const DEFAULT_MAX_ENTRIES = 64;
const MASKED_TEXT = '••••••';

function isFormulaDangerous(value: string): boolean {
  return /^[=+\-@\t\r]/.test(value) || /^\s+[=+\-@]/.test(value);
}

/**
 * Neutralizes OWASP spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR)
 * across CSV and OOXML string cells by prepending an apostrophe `'`.
 */
export function escapeSpreadsheetFormula(raw: string): string {
  if (raw.length === 0) {
    return '';
  }
  return isFormulaDangerous(raw) ? `'${raw}` : raw;
}

function escapeCsvField(raw: string): string {
  const neutralized = escapeSpreadsheetFormula(raw);
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function escapeXmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtmlText(raw: string): string {
  return escapeXmlText(raw);
}

export function formatMinorToMajorDecimalString(
  minor: MoneyMinorUnits,
  currencyCode: string
): string {
  const decimals = getCurrencyMinorUnitsDecimals(currencyCode);
  const raw = BigInt(Math.trunc(toMoneyMinorUnits(minor)));
  const sign = raw < 0n ? '-' : '';
  const abs = raw < 0n ? -raw : raw;
  if (decimals === 0) {
    return `${sign}${abs.toString()}`;
  }
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const frac = abs % scale;
  if (frac === 0n) {
    return `${sign}${whole.toString()}`;
  }
  const fracTrimmed = frac.toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${sign}${whole.toString()}.${fracTrimmed}`;
}

function formatMoneyForReport(
  minor: MoneyMinorUnits | null,
  currencyCode: string,
  masked: boolean
): string {
  if (minor === null) {
    return 'Unavailable (Missing FX)';
  }
  if (masked) {
    return MASKED_TEXT;
  }
  return formatMinorUnits(minor, currencyCode);
}

function columnLetters(colIndexZeroBased: number): string {
  let col = colIndexZeroBased;
  let result = '';
  while (col >= 0) {
    result = String.fromCharCode((col % 26) + 65) + result;
    col = Math.floor(col / 26) - 1;
  }
  return result;
}

type CellValue =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'money'; readonly minor: MoneyMinorUnits | null; readonly currencyCode: string };

function serializeWorksheetXml(rows: readonly (readonly CellValue[])[], masked: boolean): string {
  const rowXml = rows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellXml = cells
        .map((cell, cIdx) => {
          const ref = `${columnLetters(cIdx)}${rowNum}`;
          if (cell.kind === 'number') {
            if (!Number.isFinite(cell.value)) {
              return `<c r="${ref}" t="inlineStr"><is><t>N/A</t></is></c>`;
            }
            return `<c r="${ref}" t="n"><v>${cell.value}</v></c>`;
          }
          if (cell.kind === 'money') {
            if (cell.minor === null) {
              return `<c r="${ref}" t="inlineStr"><is><t>Unavailable (Missing FX)</t></is></c>`;
            }
            if (masked) {
              return `<c r="${ref}" t="inlineStr"><is><t>${MASKED_TEXT}</t></is></c>`;
            }
            return `<c r="${ref}" t="n"><v>${formatMinorToMajorDecimalString(cell.minor, cell.currencyCode)}</v></c>`;
          }
          const safe = escapeXmlText(escapeSpreadsheetFormula(cell.value));
          return `<c r="${ref}" t="inlineStr"><is><t>${safe}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowXml}</sheetData>` +
    '</worksheet>'
  );
}

export function shouldMaskReportValues(
  hideBalances: boolean,
  allowUnmaskedWhenHidden?: boolean
): boolean {
  return Boolean(hideBalances && !allowUnmaskedWhenHidden);
}

/**
 * Generates an OWASP formula-escaped CSV report string honoring OD-P7-04 masking.
 */
export function buildCsvReportString(payload: ReportExportPayload): string {
  const masked = shouldMaskReportValues(payload.hideBalances, payload.allowUnmaskedWhenHidden);
  const { snapshot, netWorth, budgets, insights } = payload;
  const ccy = snapshot.reportingCurrencyCode;

  const rows: string[][] = [
    ['Finzera Personal Finance Report'],
    ['Period', snapshot.window.label],
    ['Date Range', `${snapshot.window.startDate} to ${snapshot.window.endDate}`],
    ['Reporting Currency', ccy],
    ['Values Masked', masked ? 'YES (Privacy Policy OD-P7-04)' : 'NO'],
    ['Consolidated Totals Status', snapshot.consolidatedAvailable ? 'Available' : `Unavailable (Missing FX: ${snapshot.missingFxPairs.join('; ')})`],
    [],
    ['KPI Summary', 'Amount'],
    ['Total Income', formatMoneyForReport(snapshot.totalIncomeMinor, ccy, masked)],
    ['Total Expense', formatMoneyForReport(snapshot.totalExpenseMinor, ccy, masked)],
    ['Net Savings', formatMoneyForReport(snapshot.netSavingsMinor, ccy, masked)],
    ['Savings Rate (%)', snapshot.savingsRatePct === null ? 'N/A' : `${snapshot.savingsRatePct}%`],
    [],
    ['Category Spending Breakdown', 'Amount', 'Share (%)', 'Transactions'],
  ];

  for (const slice of snapshot.expenseSlices) {
    rows.push([
      slice.categoryName,
      formatMoneyForReport(slice.amountMinor, ccy, masked),
      `${slice.percentInt}%`,
      String(slice.txCount),
    ]);
  }

  rows.push([], ['Period Cashflow Trend', 'Income', 'Expense', 'Net Savings']);
  for (const pt of snapshot.series) {
    rows.push([
      pt.label,
      formatMoneyForReport(pt.incomeMinor, ccy, masked),
      formatMoneyForReport(pt.expenseMinor, ccy, masked),
      formatMoneyForReport(pt.netSavingsMinor, ccy, masked),
    ]);
  }

  if (budgets.length > 0) {
    rows.push([], ['Budget Performance', 'Allocated', 'Spent', 'Remaining', 'Status']);
    for (const b of budgets) {
      rows.push([
        b.budget.name,
        formatMoneyForReport(b.limitMinor, b.reportingCurrencyCode, masked),
        formatMoneyForReport(b.spentMinor, b.reportingCurrencyCode, masked),
        formatMoneyForReport(b.remainingMinor, b.reportingCurrencyCode, masked),
        b.tone,
      ]);
    }
  }

  if (netWorth) {
    rows.push(
      [],
      ['Balance Sheet Snapshot', 'Value'],
      ['Total Assets', formatMoneyForReport(netWorth.consolidatedAssetsMinor, netWorth.reportingCurrencyCode, masked)],
      ['Total Liabilities', formatMoneyForReport(netWorth.consolidatedLiabilitiesMinor, netWorth.reportingCurrencyCode, masked)],
      ['Net Worth', formatMoneyForReport(netWorth.consolidatedNetWorthMinor, netWorth.reportingCurrencyCode, masked)]
    );
  }

  if (insights.length > 0) {
    rows.push([], ['Deterministic Insights', 'Summary', 'Metric']);
    for (const card of insights) {
      rows.push([card.title, card.description, card.metricBadge ?? '']);
    }
  }

  return rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
}

/**
 * Generates a lightweight Hermes-safe OOXML (.xlsx) archive using pure fflate Uint8Arrays.
 * Contains zero Node Buffer or stream dependencies.
 */
export function buildXlsxReportBytes(payload: ReportExportPayload): Uint8Array {
  const masked = shouldMaskReportValues(payload.hideBalances, payload.allowUnmaskedWhenHidden);
  const { snapshot, netWorth, budgets, insights } = payload;
  const ccy = snapshot.reportingCurrencyCode;

  const summaryRows: CellValue[][] = [
    [{ kind: 'text', value: 'Finzera Personal Finance Report' }],
    [{ kind: 'text', value: 'Period' }, { kind: 'text', value: snapshot.window.label }],
    [{ kind: 'text', value: 'Date Range' }, { kind: 'text', value: `${snapshot.window.startDate} to ${snapshot.window.endDate}` }],
    [{ kind: 'text', value: 'Reporting Currency' }, { kind: 'text', value: ccy }],
    [{ kind: 'text', value: 'Values Masked' }, { kind: 'text', value: masked ? 'YES' : 'NO' }],
    [{ kind: 'text', value: 'Total Income' }, { kind: 'money', minor: snapshot.totalIncomeMinor, currencyCode: ccy }],
    [{ kind: 'text', value: 'Total Expense' }, { kind: 'money', minor: snapshot.totalExpenseMinor, currencyCode: ccy }],
    [{ kind: 'text', value: 'Net Savings' }, { kind: 'money', minor: snapshot.netSavingsMinor, currencyCode: ccy }],
    [
      { kind: 'text', value: 'Savings Rate (%)' },
      snapshot.savingsRatePct === null
        ? { kind: 'text', value: 'N/A' }
        : { kind: 'number', value: snapshot.savingsRatePct },
    ],
  ];

  if (netWorth) {
    summaryRows.push(
      [{ kind: 'text', value: 'Total Assets' }, { kind: 'money', minor: netWorth.consolidatedAssetsMinor, currencyCode: netWorth.reportingCurrencyCode }],
      [{ kind: 'text', value: 'Total Liabilities' }, { kind: 'money', minor: netWorth.consolidatedLiabilitiesMinor, currencyCode: netWorth.reportingCurrencyCode }],
      [{ kind: 'text', value: 'Net Worth' }, { kind: 'money', minor: netWorth.consolidatedNetWorthMinor, currencyCode: netWorth.reportingCurrencyCode }]
    );
  }

  for (const card of insights) {
    summaryRows.push([
      { kind: 'text', value: `Insight: ${card.title}` },
      { kind: 'text', value: card.description },
    ]);
  }

  const categoryRows: CellValue[][] = [
    [
      { kind: 'text', value: 'Category' },
      { kind: 'text', value: `Amount (${ccy})` },
      { kind: 'text', value: 'Share (%)' },
      { kind: 'text', value: 'Entries' },
    ],
    ...snapshot.expenseSlices.map((slice): CellValue[] => [
      { kind: 'text', value: slice.categoryName },
      { kind: 'money', minor: slice.amountMinor, currencyCode: ccy },
      { kind: 'number', value: slice.percentInt },
      { kind: 'number', value: slice.txCount },
    ]),
  ];

  const seriesAndBudgetRows: CellValue[][] = [
    [
      { kind: 'text', value: 'Bucket' },
      { kind: 'text', value: `Income (${ccy})` },
      { kind: 'text', value: `Expense (${ccy})` },
      { kind: 'text', value: `Net Savings (${ccy})` },
    ],
    ...snapshot.series.map((pt): CellValue[] => [
      { kind: 'text', value: pt.label },
      { kind: 'money', minor: pt.incomeMinor, currencyCode: ccy },
      { kind: 'money', minor: pt.expenseMinor, currencyCode: ccy },
      { kind: 'money', minor: pt.netSavingsMinor, currencyCode: ccy },
    ]),
  ];

  if (budgets.length > 0) {
    seriesAndBudgetRows.push(
      [],
      [
        { kind: 'text', value: 'Budget' },
        { kind: 'text', value: 'Allocated' },
        { kind: 'text', value: 'Spent' },
        { kind: 'text', value: 'Status' },
      ],
      ...budgets.map((b): CellValue[] => [
        { kind: 'text', value: b.budget.name },
        { kind: 'money', minor: b.limitMinor, currencyCode: b.reportingCurrencyCode },
        { kind: 'money', minor: b.spentMinor, currencyCode: b.reportingCurrencyCode },
        { kind: 'text', value: b.tone },
      ])
    );
  }

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    '<sheet name="Summary" sheetId="1" r:id="rId1"/>' +
    '<sheet name="Categories" sheetId="2" r:id="rId2"/>' +
    '<sheet name="TrendAndBudgets" sheetId="3" r:id="rId3"/>' +
    '</sheets>' +
    '</workbook>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>' +
    '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>' +
    '</styleSheet>';

  return zipSync(
    {
      '[Content_Types].xml': strToU8(contentTypesXml),
      '_rels/.rels': strToU8(rootRelsXml),
      'xl/workbook.xml': strToU8(workbookXml),
      'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml),
      'xl/styles.xml': strToU8(stylesXml),
      'xl/worksheets/sheet1.xml': strToU8(serializeWorksheetXml(summaryRows, masked)),
      'xl/worksheets/sheet2.xml': strToU8(serializeWorksheetXml(categoryRows, masked)),
      'xl/worksheets/sheet3.xml': strToU8(serializeWorksheetXml(seriesAndBudgetRows, masked)),
    },
    { level: 6 }
  );
}

/**
 * Validates and decodes an OOXML (.xlsx) archive using fflate with explicit ZIP-bomb
 * entry count and uncompressed byte guards (`TC-BAK-009`).
 */
export function validateAndParseMinimalXlsx(
  bytes: Uint8Array,
  limits: XlsxValidationLimits = {}
): ParsedMinimalXlsxWorkbook {
  const maxCompressed = limits.maxCompressedBytes ?? DEFAULT_MAX_COMPRESSED_BYTES;
  const maxUncompressed = limits.maxUncompressedBytes ?? DEFAULT_MAX_UNCOMPRESSED_BYTES;
  const maxEntries = limits.maxEntries ?? DEFAULT_MAX_ENTRIES;

  if (bytes.byteLength === 0 || bytes.byteLength > maxCompressed) {
    throw new ValidationError(
      `Invalid .xlsx archive byte size (${bytes.byteLength} bytes; max ${maxCompressed}).`
    );
  }
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new ValidationError('Selected file is not a valid ZIP-based OOXML (.xlsx) archive.');
  }

  let declaredCount = 0;
  let declaredUncompressed = 0;
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes, {
      filter: (file) => {
        declaredCount += 1;
        if (declaredCount > maxEntries) {
          throw new ValidationError(`OOXML archive exceeds maximum entry count (${maxEntries}).`);
        }
        if (file.name.includes('..')) {
          throw new ValidationError('OOXML archive contains unsafe path traversal entries.');
        }
        declaredUncompressed += file.originalSize;
        if (declaredUncompressed > maxUncompressed) {
          throw new ValidationError(
            `OOXML archive uncompressed size exceeds limit (${maxUncompressed} bytes).`
          );
        }
        return true;
      },
    });
  } catch (err) {
    if (err instanceof ValidationError) {
      throw err;
    }
    throw new ValidationError('Corrupted or unreadable .xlsx archive.');
  }

  const entryNames = Object.keys(unzipped).sort();
  let actualUncompressed = 0;
  for (const name of entryNames) {
    actualUncompressed += unzipped[name]!.byteLength;
    if (actualUncompressed > maxUncompressed) {
      throw new ValidationError(
        `Decompressed OOXML payload exceeds safety budget (${maxUncompressed} bytes).`
      );
    }
  }

  const contentTypes = unzipped['[Content_Types].xml'];
  const workbook = unzipped['xl/workbook.xml'];
  const sheet1 = unzipped['xl/worksheets/sheet1.xml'];
  if (!contentTypes || !workbook || !sheet1) {
    throw new ValidationError('Malformed .xlsx workbook: required OOXML parts are missing.');
  }

  const contentTypesText = strFromU8(contentTypes);
  const workbookText = strFromU8(workbook);
  if (!contentTypesText.includes('<Types') || !workbookText.includes('<workbook')) {
    throw new ValidationError('Malformed .xlsx XML structure.');
  }

  const sheetXmlByPath: Record<string, string> = {};
  for (const name of entryNames) {
    if (name.startsWith('xl/worksheets/') && name.endsWith('.xml')) {
      const sheetText = strFromU8(unzipped[name]!);
      if (!sheetText.includes('<worksheet') || !sheetText.includes('</worksheet>')) {
        throw new ValidationError(`Malformed worksheet XML in "${name}".`);
      }
      sheetXmlByPath[name] = sheetText;
    }
  }

  return {
    entryNames,
    sheetXmlByPath,
    totalUncompressedBytes: actualUncompressed,
  };
}

/**
 * Generates an offline-first printable HTML report for `expo-print` PDF generation.
 */
export function buildPdfReportHtml(payload: ReportExportPayload): string {
  const masked = shouldMaskReportValues(payload.hideBalances, payload.allowUnmaskedWhenHidden);
  const { snapshot, netWorth, budgets, insights } = payload;
  const ccy = snapshot.reportingCurrencyCode;

  const categoryRowsHtml =
    snapshot.expenseSlices.length === 0
      ? '<tr><td colspan="4">No expenses recorded in this period.</td></tr>'
      : snapshot.expenseSlices
          .map(
            (s) =>
              `<tr><td>${escapeHtmlText(s.categoryName)}</td><td class="num">${escapeHtmlText(formatMoneyForReport(s.amountMinor, ccy, masked))}</td><td class="num">${s.percentInt}%</td><td class="num">${s.txCount}</td></tr>`
          )
          .join('');

  const budgetSectionHtml =
    budgets.length === 0
      ? ''
      : `<h2>Budgets</h2><table><thead><tr><th>Name</th><th class="num">Allocated</th><th class="num">Spent</th><th>Status</th></tr></thead><tbody>${budgets
          .map(
            (b) =>
              `<tr><td>${escapeHtmlText(b.budget.name)}</td><td class="num">${escapeHtmlText(formatMoneyForReport(b.limitMinor, b.reportingCurrencyCode, masked))}</td><td class="num">${escapeHtmlText(formatMoneyForReport(b.spentMinor, b.reportingCurrencyCode, masked))}</td><td>${escapeHtmlText(b.tone)}</td></tr>`
          )
          .join('')}</tbody></table>`;

  const netWorthHtml = netWorth
    ? `<h2>Balance Sheet Snapshot (${escapeHtmlText(netWorth.reportingCurrencyCode)})</h2><div class="grid"><div><strong>Assets:</strong> ${escapeHtmlText(formatMoneyForReport(netWorth.consolidatedAssetsMinor, netWorth.reportingCurrencyCode, masked))}</div><div><strong>Liabilities:</strong> ${escapeHtmlText(formatMoneyForReport(netWorth.consolidatedLiabilitiesMinor, netWorth.reportingCurrencyCode, masked))}</div><div><strong>Net Worth:</strong> ${escapeHtmlText(formatMoneyForReport(netWorth.consolidatedNetWorthMinor, netWorth.reportingCurrencyCode, masked))}</div></div>`
    : '';

  const insightsHtml =
    insights.length === 0
      ? ''
      : `<h2>Deterministic Insights</h2><ul>${insights
          .map(
            (c) =>
              `<li><strong>${escapeHtmlText(c.title)}:</strong> ${escapeHtmlText(c.description)}</li>`
          )
          .join('')}</ul>`;

  const fxNoticeHtml = snapshot.consolidatedAvailable
    ? ''
    : `<div class="notice">Consolidated reporting totals are paused because FX rates are missing for: ${escapeHtmlText(snapshot.missingFxPairs.join(', '))}.</div>`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Finzera Financial Report</title>
  <style>
    body { font-family: -apple-system, Roboto, sans-serif; color: #1E1B2E; padding: 24px; line-height: 1.45; }
    .hdr { background: #5B21B6; color: #FFFFFF; padding: 16px 20px; border-radius: 12px; margin-bottom: 18px; }
    .hdr h1 { margin: 0 0 4px 0; font-size: 20px; }
    .hdr p { margin: 0; font-size: 12px; opacity: 0.9; }
    h2 { font-size: 15px; color: #4C1D95; margin: 18px 0 8px 0; border-bottom: 1px solid #E5E7EB; padding-bottom: 4px; }
    .grid { display: flex; flex-wrap: wrap; gap: 14px; background: #F7F5FF; padding: 12px; border-radius: 8px; }
    .notice { background: #FEF3C7; color: #92400E; padding: 10px 12px; border-radius: 8px; margin-bottom: 14px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
    th, td { border-bottom: 1px solid #E5E7EB; padding: 7px 8px; text-align: left; }
    th { background: #F3F4F6; color: #374151; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>Finzera Financial Report</h1>
    <p>${escapeHtmlText(snapshot.window.label)} (${escapeHtmlText(snapshot.window.startDate)} – ${escapeHtmlText(snapshot.window.endDate)}) • Currency: ${escapeHtmlText(ccy)}${masked ? ' • Masked' : ''}</p>
  </div>
  ${fxNoticeHtml}
  <h2>Cashflow Summary</h2>
  <div class="grid">
    <div><strong>Income:</strong> ${escapeHtmlText(formatMoneyForReport(snapshot.totalIncomeMinor, ccy, masked))}</div>
    <div><strong>Expense:</strong> ${escapeHtmlText(formatMoneyForReport(snapshot.totalExpenseMinor, ccy, masked))}</div>
    <div><strong>Net Savings:</strong> ${escapeHtmlText(formatMoneyForReport(snapshot.netSavingsMinor, ccy, masked))}</div>
    <div><strong>Savings Rate:</strong> ${snapshot.savingsRatePct === null ? 'N/A' : `${snapshot.savingsRatePct}%`}</div>
  </div>
  ${netWorthHtml}
  <h2>Category Breakdown</h2>
  <table>
    <thead><tr><th>Category</th><th class="num">Amount</th><th class="num">Share</th><th class="num">Entries</th></tr></thead>
    <tbody>${categoryRowsHtml}</tbody>
  </table>
  ${budgetSectionHtml}
  ${insightsHtml}
</body>
</html>`;
}

function sanitizeFilenameSlug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'period';
}

export async function cleanupStaleExportFiles(
  fs: FileSystemPort,
  rootDirUri: string,
  keepFileUri?: string
): Promise<number> {
  const cleanDir = rootDirUri.replace(/\/+$/, '');
  if (!cleanDir || !fs.listFilesRecursive) {
    return 0;
  }
  const exportDir = `${cleanDir}/exports`;
  const relFiles = await fs.listFilesRecursive(exportDir).catch(() => []);
  let deleted = 0;
  for (const rel of relFiles) {
    const fullUri = `${exportDir}/${rel.replace(/^\/+/, '')}`;
    if (keepFileUri && fullUri === keepFileUri) {
      continue;
    }
    await fs.deleteFileIfExists(fullUri).catch(() => undefined);
    deleted += 1;
  }
  return deleted;
}

export async function exportFinancialReport(
  deps: {
    readonly fs: FileSystemPort;
    readonly outputDirUri: string;
  },
  payload: ReportExportPayload
): Promise<ExportReportResult> {
  const masked = shouldMaskReportValues(payload.hideBalances, payload.allowUnmaskedWhenHidden);
  const slug = sanitizeFilenameSlug(payload.snapshot.window.label);
  const stamp = payload.exportedAtUtc.replace(/[^0-9]/g, '').slice(0, 14);
  const cleanDir = deps.outputDirUri.replace(/\/+$/, '');
  const exportDir = `${cleanDir}/exports`;
  await deps.fs.ensureDirectory(exportDir);
  // Sweep prior stale exports before writing the new export so the active file stays intact during shareAsync.
  await cleanupStaleExportFiles(deps.fs, cleanDir).catch(() => undefined);

  let fileUri = '';
  let fileName = '';
  let mimeType = '';
  let byteLength = 0;

  if (payload.format === 'CSV') {
    fileName = `finzera-report-${slug}-${stamp}.csv`;
    fileUri = `${exportDir}/${fileName}`;
    mimeType = 'text/csv';
    const csv = buildCsvReportString(payload);
    const bytes = strToU8(csv);
    byteLength = bytes.byteLength;
    await deps.fs.writeTextAtomic(fileUri, csv);
  } else if (payload.format === 'XLSX') {
    fileName = `finzera-report-${slug}-${stamp}.xlsx`;
    fileUri = `${exportDir}/${fileName}`;
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const bytes = buildXlsxReportBytes(payload);
    byteLength = bytes.byteLength;
    if (deps.fs.writeBytesAtomic) {
      await deps.fs.writeBytesAtomic(fileUri, bytes);
    } else {
      await deps.fs.writeTextAtomic(fileUri, strFromU8(bytes, true));
    }
  } else {
    fileName = `finzera-report-${slug}-${stamp}.pdf`;
    mimeType = 'application/pdf';
    const html = buildPdfReportHtml(payload);
    const printed = await Print.printToFileAsync({ html });
    fileUri = printed.uri;
    byteLength = strToU8(html).byteLength;
  }

  let shared = false;
  try {
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType,
        dialogTitle: 'Export Finzera Report',
        UTI: payload.format === 'PDF' ? 'com.adobe.pdf' : undefined,
      });
      shared = true;
    }
  } catch (err) {
    Logger.warn('ReportExportAdapter', 'Native share sheet unavailable; file saved locally.', {
      format: payload.format,
      reason: err instanceof Error ? err.message : 'unknown',
    });
  }

  // Never log monetary figures or report line items (privacy compliance)
  Logger.info('ReportExportAdapter', 'Financial report generated.', {
    format: payload.format,
    masked,
    shared,
  });

  return {
    format: payload.format,
    fileUri,
    fileName,
    mimeType,
    masked,
    shared,
    byteLength,
  };
}
