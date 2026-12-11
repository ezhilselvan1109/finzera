jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(false),
  isEnrolledAsync: jest.fn().mockResolvedValue(false),
  authenticateAsync: jest.fn().mockResolvedValue({ success: false }),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';

jest.mock('react', () => {
  const actual = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => [
      typeof initial === 'function' ? (initial as () => T)() : initial,
      jest.fn(),
    ],
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useRef: <T,>(initial: T) => ({ current: initial }),
    useCallback: <T extends (...args: any[]) => unknown>(fn: T) => fn,
    useMemo: <T,>(factory: () => T) => factory(),
    useContext: <T,>(context: React.Context<T> & { _currentValue?: T }) =>
      context._currentValue as T,
    useSyncExternalStore: <T,>(_subscribe: () => () => void, getSnapshot: () => T) =>
      getSnapshot(),
    useDebugValue: () => undefined,
    useId: () => ':finzera-rpt-test:',
  };
});

jest.mock('react-native', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    Platform: { OS: 'android' },
    StyleSheet: {
      create: <T extends Record<string, unknown>>(s: T) => s,
      flatten: (s: unknown) => s,
      absoluteFill: {},
      absoluteFillObject: {},
    },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove: jest.fn() }) },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    Keyboard: { metrics: () => undefined, addListener: () => ({ remove: jest.fn() }), dismiss: jest.fn() },
    BackHandler: { addEventListener: () => ({ remove: jest.fn() }), exitApp: jest.fn() },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: jest.fn() }) },
    NativeModules: {},
    ActivityIndicator: mk('ActivityIndicator'),
    Modal: mk('Modal'),
    Pressable: mk('Pressable'),
    ScrollView: mk('ScrollView'),
    Switch: mk('Switch'),
    Text: mk('Text'),
    TextInput: mk('TextInput'),
    View: mk('View'),
  };
});

jest.mock('react-native-svg', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    __esModule: true,
    default: mk('Svg'),
    Svg: mk('Svg'),
    Circle: mk('Circle'),
    Line: mk('Line'),
    Path: mk('Path'),
    Polyline: mk('Polyline'),
    Rect: mk('Rect'),
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: (props: Record<string, unknown>) =>
    React.createElement('LinearGradient', props, props?.children as React.ReactNode),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: React.createContext({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

import { strToU8, zipSync } from 'fflate';
import type { LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import type { AnalyticsPeriodSnapshot } from '@features/analytics/domain/AnalyticsPolicy';
import {
  buildDeterministicInsights,
  computeBigIntPercentDelta,
} from '@features/analytics/domain/DeterministicInsightsEngine';
import {
  buildCsvReportString,
  buildPdfReportHtml,
  buildXlsxReportBytes,
  cleanupStaleExportFiles,
  escapeSpreadsheetFormula,
  exportFinancialReport,
  formatMinorToMajorDecimalString,
  validateAndParseMinimalXlsx,
} from '@features/analytics/infra/ReportExportAdapter';
import { DetailedReportsScreen } from '@features/analytics/screens/DetailedReportsScreen';
import { ExportOptionsSheet } from '@features/analytics/components/ExportOptionsSheet';
import { __expoPrintMockState } from '../../helpers/expoPrintMock';
import { __expoSharingMockState } from '../../helpers/expoSharingMock';

function collectText(node: unknown): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (typeof node === 'object') {
    const anyNode = node as { type?: unknown; props?: Record<string, unknown> };
    if (typeof anyNode.type === 'function') {
      try {
        return collectText(anyNode.type(anyNode.props ?? {}));
      } catch {
        return '';
      }
    }
    return collectText(anyNode.props?.children);
  }
  return '';
}

class InMemoryFsPort implements FileSystemPort {
  readonly files = new Map<string, Uint8Array>();

  async exists(path: string): Promise<boolean> {
    return this.files.has(path);
  }
  async readText(path: string): Promise<string> {
    const data = this.files.get(path);
    if (!data) throw new Error(`Missing ${path}`);
    return Buffer.from(data).toString('utf8');
  }
  async writeTextAtomic(path: string, contents: string): Promise<void> {
    this.files.set(path, strToU8(contents));
  }
  async writeBytesAtomic(path: string, bytes: Uint8Array): Promise<void> {
    this.files.set(path, bytes);
  }
  async readBytes(path: string): Promise<Uint8Array> {
    const data = this.files.get(path);
    if (!data) throw new Error(`Missing ${path}`);
    return data;
  }
  async copyFile(fromPath: string, toPath: string): Promise<void> {
    const data = this.files.get(fromPath);
    if (data) this.files.set(toPath, data);
  }
  async deleteFileIfExists(path: string): Promise<void> {
    this.files.delete(path);
  }
  async ensureDirectory(): Promise<void> {
    return undefined;
  }
  async listFilesRecursive(dirPath: string): Promise<string[]> {
    const prefix = `${dirPath.replace(/\/+$/, '')}/`;
    return Array.from(this.files.keys())
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length));
  }
}

function makeSampleSnapshot(overrides: Partial<AnalyticsPeriodSnapshot> = {}): AnalyticsPeriodSnapshot {
  return {
    window: {
      mode: 'MONTH',
      label: 'April 2026',
      startDate: '2026-04-01' as LocalDate,
      endDate: '2026-04-30' as LocalDate,
      previousStartDate: '2026-03-01' as LocalDate,
      previousEndDate: '2026-03-31' as LocalDate,
    },
    reportingCurrencyCode: 'INR',
    consolidatedAvailable: true,
    missingFxPairs: [],
    totalIncomeMinor: toMoneyMinorUnits(500_000),
    totalExpenseMinor: toMoneyMinorUnits(250_000),
    netSavingsMinor: toMoneyMinorUnits(250_000),
    savingsRatePct: 50,
    priorIncomeMinor: toMoneyMinorUnits(400_000),
    priorExpenseMinor: toMoneyMinorUnits(200_000),
    priorNetSavingsMinor: toMoneyMinorUnits(200_000),
    expenseSlices: [
      {
        categoryId: 'c_food',
        categoryName: 'Food',
        colorHex: '#7C3AED',
        amountMinor: toMoneyMinorUnits(150_000),
        percentInt: 60,
        txCount: 4,
      },
      {
        categoryId: 'c_inj',
        categoryName: '=SUM(A1:A5)',
        colorHex: '#2563EB',
        amountMinor: toMoneyMinorUnits(100_000),
        percentInt: 40,
        txCount: 2,
      },
    ],
    incomeSlices: [],
    priorExpenseSlices: [
      {
        categoryId: 'c_food',
        categoryName: 'Food',
        colorHex: '#7C3AED',
        amountMinor: toMoneyMinorUnits(100_000),
        percentInt: 50,
        txCount: 3,
      },
    ],
    series: [
      {
        key: 'w1',
        label: 'Week 1',
        incomeMinor: toMoneyMinorUnits(500_000),
        expenseMinor: toMoneyMinorUnits(250_000),
        netSavingsMinor: toMoneyMinorUnits(250_000),
      },
    ],
    nativeSubtotals: [],
    queryDurationMs: 12,
    ...overrides,
  };
}

describe('TSK-1102-01 & TSK-2001-01: Detailed Reports, Exports (CSV/XLSX/PDF), Formula Defense, ZIP Guards & Deterministic Insights', () => {
  beforeEach(() => {
    __expoPrintMockState.reset();
    __expoSharingMockState.reset();
  });

  it('TC-INS-001: computes BigInt % deltas accurately and suppresses % / NaN% cleanly on zero prior baseline or missing FX', () => {
    expect(
      computeBigIntPercentDelta(toMoneyMinorUnits(250_000), toMoneyMinorUnits(200_000))
    ).toBe(25);
    expect(computeBigIntPercentDelta(toMoneyMinorUnits(150_000), toMoneyMinorUnits(0))).toBeNull();

    const zeroBaselineInsights = buildDeterministicInsights({
      snapshot: makeSampleSnapshot({
        priorExpenseMinor: toMoneyMinorUnits(0),
        priorExpenseSlices: [],
        totalIncomeMinor: toMoneyMinorUnits(0),
        savingsRatePct: null,
      }),
    });
    const combinedText = zeroBaselineInsights.map((i) => `${i.title} ${i.description}`).join(' ');
    expect(combinedText).not.toContain('NaN');
    expect(combinedText).not.toContain('Infinity');
    expect(combinedText).toContain('Spending Started This Period');
    expect(combinedText).toContain('Expenses Recorded Without Income');

    const normalInsights = buildDeterministicInsights({
      snapshot: makeSampleSnapshot(),
      activeSubscriptionCount: 2,
      monthlySubscriptionBurnMinor: toMoneyMinorUnits(99_900),
      exceededBudgetNames: ['Dining Out'],
    });
    expect(normalInsights.some((i) => i.title.includes('Spending Up 25%'))).toBe(true);
    expect(normalInsights.some((i) => i.title.includes('Savings Rate: 50%'))).toBe(true);
    expect(normalInsights.some((i) => i.title.includes('1 Budget Over Limit'))).toBe(true);
    expect(normalInsights.some((i) => i.title.includes('2 Active Subscriptions'))).toBe(true);

    const missingFxInsights = buildDeterministicInsights({
      snapshot: makeSampleSnapshot({
        consolidatedAvailable: false,
        missingFxPairs: ['USD->INR'],
        totalIncomeMinor: null,
        totalExpenseMinor: null,
        netSavingsMinor: null,
        savingsRatePct: null,
      }),
    });
    expect(missingFxInsights).toHaveLength(1);
    expect(missingFxInsights[0]?.metricBadge).toBe('FX Needed');
    expect(missingFxInsights[0]?.description).toContain('USD->INR');
  });

  it('TC-FIN-003 & OD-P7-04: neutralizes formula injection in CSV & XLSX and masks amounts cleanly when hideBalances is active', () => {
    expect(escapeSpreadsheetFormula('=cmd|"/C calc"!A0')).toBe("'=cmd|\"/C calc\"!A0");
    expect(escapeSpreadsheetFormula('+SUM(1,2)')).toBe("'+SUM(1,2)");
    expect(escapeSpreadsheetFormula('-2+3')).toBe("'-2+3");
    expect(escapeSpreadsheetFormula('@HYPERLINK("x")')).toBe('\'@HYPERLINK("x")');
    expect(escapeSpreadsheetFormula('  =1+1')).toBe("'  =1+1");
    expect(escapeSpreadsheetFormula('Groceries')).toBe('Groceries');

    const snapshot = makeSampleSnapshot();

    // Masked default under hideBalances: true (OD-P7-04)
    const maskedCsv = buildCsvReportString({
      format: 'CSV',
      snapshot,
      netWorth: null,
      budgets: [],
      insights: [],
      hideBalances: true,
      allowUnmaskedWhenHidden: false,
      exportedAtUtc: '2026-04-30T10:00:00Z',
    });
    expect(maskedCsv).toContain("'=SUM(A1:A5)");
    expect(maskedCsv).toContain('••••••');
    expect(maskedCsv).not.toContain('5000.00');
    expect(maskedCsv).not.toContain('2500.00');

    // Explicit unmasked confirmation -> actual amounts emitted cleanly
    const unmaskedCsv = buildCsvReportString({
      format: 'CSV',
      snapshot,
      netWorth: null,
      budgets: [],
      insights: [],
      hideBalances: true,
      allowUnmaskedWhenHidden: true,
      exportedAtUtc: '2026-04-30T10:00:00Z',
    });
    expect(unmaskedCsv).toContain('INR 5000.00');
    expect(unmaskedCsv).toContain('INR 2500.00');
    expect(unmaskedCsv).toContain("'=SUM(A1:A5)");

    // Masked HTML PDF verification
    const maskedPdfHtml = buildPdfReportHtml({
      format: 'PDF',
      snapshot,
      netWorth: null,
      budgets: [],
      insights: [],
      hideBalances: true,
      exportedAtUtc: '2026-04-30T10:00:00Z',
    });
    expect(maskedPdfHtml).toContain('••••••');
    expect(maskedPdfHtml).not.toContain('INR 5000.00');
  });

  it('TC-ANA-002 & TC-BAK-009: generates Hermes-safe OOXML .xlsx verified round-trip, and rejects malformed archives and ZIP bombs', async () => {
    const snapshot = makeSampleSnapshot();
    const xlsxBytes = buildXlsxReportBytes({
      format: 'XLSX',
      snapshot,
      netWorth: {
        reportingCurrencyCode: 'INR',
        consolidatedAvailable: true,
        missingFxPairs: [],
        consolidatedAssetsMinor: 1_000_000 as MoneyMinorUnits,
        consolidatedLiabilitiesMinor: 200_000 as MoneyMinorUnits,
        consolidatedNetWorthMinor: 800_000 as MoneyMinorUnits,
        hasStaleRates: false,
        nativeByCurrency: [],
        bankItems: [],
        walletItems: [],
        lendingItems: [],
        cardItems: [],
        borrowingItems: [],
        bankTotalReportingMinor: 1_000_000 as MoneyMinorUnits,
        walletTotalReportingMinor: 0 as MoneyMinorUnits,
        lendingTotalReportingMinor: 0 as MoneyMinorUnits,
        cardDueTotalReportingMinor: 200_000 as MoneyMinorUnits,
        borrowingTotalReportingMinor: 0 as MoneyMinorUnits,
      },
      budgets: [],
      insights: [],
      hideBalances: false,
      exportedAtUtc: '2026-04-30T10:00:00Z',
    });

    expect(xlsxBytes).toBeInstanceOf(Uint8Array);
    const parsed = validateAndParseMinimalXlsx(xlsxBytes);
    expect(parsed.entryNames).toContain('[Content_Types].xml');
    expect(parsed.entryNames).toContain('xl/workbook.xml');
    expect(parsed.sheetXmlByPath['xl/worksheets/sheet1.xml']).toContain('<v>5000</v>');
    expect(parsed.sheetXmlByPath['xl/worksheets/sheet2.xml']).toContain('&apos;=SUM(A1:A5)');

    // Masked XLSX removes numeric totals
    const maskedXlsx = buildXlsxReportBytes({
      format: 'XLSX',
      snapshot,
      netWorth: null,
      budgets: [],
      insights: [],
      hideBalances: true,
      exportedAtUtc: '2026-04-30T10:00:00Z',
    });
    const parsedMasked = validateAndParseMinimalXlsx(maskedXlsx);
    expect(parsedMasked.sheetXmlByPath['xl/worksheets/sheet1.xml']).not.toContain('<v>5000</v>');
    expect(parsedMasked.sheetXmlByPath['xl/worksheets/sheet1.xml']).toContain('••••••');

    // Malformed / non-ZIP rejection
    expect(() => validateAndParseMinimalXlsx(strToU8('NOT_A_ZIP_FILE'))).toThrow(ValidationError);

    // Missing required OOXML part rejection
    const incompleteZip = zipSync({ 'foo.txt': strToU8('hello') });
    expect(() => validateAndParseMinimalXlsx(incompleteZip)).toThrow(ValidationError);

    // Path traversal entry rejection
    const traversalZip = zipSync({ '../evil.xml': strToU8('<evil/>') });
    expect(() => validateAndParseMinimalXlsx(traversalZip)).toThrow(ValidationError);

    // ZIP-bomb uncompressed budget enforcement
    const repetitive = new Uint8Array(64 * 1024).fill(65); // compresses very small
    const zipBomb = zipSync(
      {
        '[Content_Types].xml': strToU8('<Types/>'),
        'xl/workbook.xml': strToU8('<workbook/>'),
        'xl/worksheets/sheet1.xml': repetitive,
      },
      { level: 9 }
    );
    expect(() =>
      validateAndParseMinimalXlsx(zipBomb, { maxUncompressedBytes: 16 * 1024 })
    ).toThrow(ValidationError);

    // End-to-end export workflow (CSV, XLSX, PDF) with shareAsync
    const fs = new InMemoryFsPort();
    const pdfRes = await exportFinancialReport(
      { fs, outputDirUri: 'file:///app' },
      {
        format: 'PDF',
        snapshot,
        netWorth: null,
        budgets: [],
        insights: [],
        hideBalances: false,
        exportedAtUtc: '2026-04-30T10:00:00Z',
      }
    );
    expect(pdfRes.shared).toBe(true);
    expect(__expoPrintMockState.getLastHtml()).toContain('Finzera Financial Report');
    expect(__expoSharingMockState.getCalls()).toHaveLength(1);

    const xlsxRes = await exportFinancialReport(
      { fs, outputDirUri: 'file:///app' },
      {
        format: 'XLSX',
        snapshot,
        netWorth: null,
        budgets: [],
        insights: [],
        hideBalances: false,
        exportedAtUtc: '2026-04-30T10:00:00Z',
      }
    );
    expect(xlsxRes.shared).toBe(true);
    const savedXlsxBytes = await fs.readBytes(xlsxRes.fileUri);
    expect(validateAndParseMinimalXlsx(savedXlsxBytes).entryNames).toContain('xl/worksheets/sheet1.xml');

    // DEF-007: Cache stale export cleanup removes older exports while keeping newly exported file available for shareAsync
    const secondCsv = await exportFinancialReport(
      { fs, outputDirUri: 'file:///app' },
      {
        format: 'CSV',
        snapshot,
        netWorth: null,
        budgets: [],
        insights: [],
        hideBalances: false,
        exportedAtUtc: '2026-04-30T10:05:00Z',
      }
    );
    expect(await fs.exists(xlsxRes.fileUri)).toBe(false);
    expect(await fs.exists(secondCsv.fileUri)).toBe(true);
    await expect(cleanupStaleExportFiles(fs, 'file:///app')).resolves.toBe(1);
    expect(await fs.exists(secondCsv.fileUri)).toBe(false);

    // DEF-008: BigInt quotient/remainder decimal serialization preserves exact minor-unit digits cleanly
    expect(formatMinorToMajorDecimalString(toMoneyMinorUnits(500_000), 'INR')).toBe('5000');
    expect(formatMinorToMajorDecimalString(toMoneyMinorUnits(500_050), 'INR')).toBe('5000.5');
    expect(formatMinorToMajorDecimalString(toMoneyMinorUnits(-123_456), 'INR')).toBe('-1234.56');
    expect(formatMinorToMajorDecimalString(toMoneyMinorUnits(10_505), 'BHD')).toBe('10.505');
    expect(formatMinorToMajorDecimalString(toMoneyMinorUnits(1_250), 'JPY')).toBe('1250');
    expect(
      formatMinorToMajorDecimalString(toMoneyMinorUnits(9_007_199_254_740_991), 'INR')
    ).toBe('90071992547409.91');
  });

  it('renders DetailedReportsScreen & ExportOptionsSheet cleanly with OD-P7-04 privacy warning', () => {
    const sheetText = collectText(
      ExportOptionsSheet({
        visible: true,
        hideBalances: true,
        exporting: false,
        onClose: jest.fn(),
        onConfirmExport: jest.fn(),
      })
    );
    expect(sheetText).toContain('Export Financial Report');
    expect(sheetText).toContain('Hide Balances Privacy Active');
    expect(sheetText).toContain('Include Actual Monetary Values');

    type NavProp = Parameters<typeof DetailedReportsScreen>[0]['navigation'];
    type RouteProp = Parameters<typeof DetailedReportsScreen>[0]['route'];
    const screenText = collectText(
      DetailedReportsScreen({
        navigation: { navigate: jest.fn(), goBack: jest.fn() } as unknown as NavProp,
        route: { key: 'DetailedReports', name: 'DetailedReports', params: undefined } as unknown as RouteProp,
      })
    );
    expect(screenText).toContain('Detailed Reports');
    expect(screenText).toContain('Export');
  });
});
