import { parseLocalDate, parseUtcIsoTimestamp } from '@core/domain/LocalDate';
import {
  parseExchangeRateString,
  toMoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import {
  buildImmutableTransactionFxSnapshot,
  calculateCrossCurrencyTransfer,
  convertMinorUnitsWithLookup,
  evaluateFxRateFreshness,
  evaluateHomeMultiCurrencyValuation,
  formatRationalRateDecimal,
  manualFxRateFormSchema,
  resolveCurrentValuationRate,
  resolveHistoricalExactDateRate,
  resolveTransactionReportingAmount,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';

const D_TODAY = parseLocalDate('2026-12-10');
const D_HIST = parseLocalDate('2026-11-01');
const T_NOW = parseUtcIsoTimestamp('2026-12-10T10:00:00.000Z');
const T_FRESH_12H = parseUtcIsoTimestamp('2026-12-09T22:00:00.000Z');
const T_STALE_3D = parseUtcIsoTimestamp('2026-12-07T09:00:00.000Z');
const T_EXPIRED_8D = parseUtcIsoTimestamp('2026-12-02T09:00:00.000Z');
const T_YEAR_OLD = parseUtcIsoTimestamp('2025-12-01T00:00:00.000Z');

function makeRate(overrides: Partial<FxRateEntry> & Pick<FxRateEntry, 'baseCurrencyCode' | 'quoteCurrencyCode' | 'rateNumerator' | 'rateDenominator'>): FxRateEntry {
  return {
    id: overrides.id ?? `fx_${overrides.baseCurrencyCode}_${overrides.quoteCurrencyCode}`,
    baseCurrencyCode: overrides.baseCurrencyCode,
    quoteCurrencyCode: overrides.quoteCurrencyCode,
    effectiveDate: overrides.effectiveDate ?? D_TODAY,
    rateNumerator: overrides.rateNumerator,
    rateDenominator: overrides.rateDenominator,
    rateScale: overrides.rateScale ?? 4,
    rateType: overrides.rateType ?? 'CACHED_PROVIDER',
    source: overrides.source ?? 'FRANKFURTER_V2',
    providerName: overrides.providerName ?? 'Frankfurter v2',
    retrievedAtUtc: overrides.retrievedAtUtc ?? T_FRESH_12H,
    updatedAtUtc: overrides.updatedAtUtc ?? T_FRESH_12H,
  };
}

describe('FxConversionPolicy — Pure Domain Fixed-Point FX Engine (TSK-0505-02, TC-CUR-001..004, TC-FIN-014)', () => {
  it('converts across 0-, 2-, and 3-decimal currencies accurately using BigInt half-up rounding', () => {
    const rates: FxRateEntry[] = [
      // 1 USD = 84.50 INR -> inverse 1 INR = 100/8450 USD
      makeRate({ baseCurrencyCode: 'USD', quoteCurrencyCode: 'INR', rateNumerator: '8450', rateDenominator: '100', rateScale: 2 }),
      // 1 INR = 1.80 JPY
      makeRate({ baseCurrencyCode: 'INR', quoteCurrencyCode: 'JPY', rateNumerator: '180', rateDenominator: '100', rateScale: 2 }),
      // 1 BHD = 224.125 INR
      makeRate({ baseCurrencyCode: 'BHD', quoteCurrencyCode: 'INR', rateNumerator: '224125', rateDenominator: '1000', rateScale: 3 }),
      // 1 KWD = 3.25 USD
      makeRate({ baseCurrencyCode: 'KWD', quoteCurrencyCode: 'USD', rateNumerator: '325', rateDenominator: '100', rateScale: 2 }),
    ];

    // 1. USD -> INR: $10.00 (1000 minor) * 84.50 = ₹845.00 (84500 minor)
    const usdToInr = convertMinorUnitsWithLookup(
      toMoneyMinorUnits(1000),
      resolveCurrentValuationRate({ fromCurrencyCode: 'USD', toCurrencyCode: 'INR', rates, referenceNowUtc: T_NOW })
    );
    expect(usdToInr.available).toBe(true);
    if (usdToInr.available) expect(usdToInr.convertedAmountMinor).toBe(84500);

    // 2. INR -> USD (via exact inverse 100/8450): ₹845.00 (84500) -> $10.00 (1000 minor)
    const inrToUsd = convertMinorUnitsWithLookup(
      toMoneyMinorUnits(84500),
      resolveCurrentValuationRate({ fromCurrencyCode: 'INR', toCurrencyCode: 'USD', rates, referenceNowUtc: T_NOW })
    );
    expect(inrToUsd.available).toBe(true);
    if (inrToUsd.available) {
      expect(inrToUsd.lookup.isInverse).toBe(true);
      expect(inrToUsd.convertedAmountMinor).toBe(1000);
    }

    // 3. INR (2 decimals) -> JPY (0 decimals): ₹100.00 (10000 minor) * 1.80 = 180 JPY (180 minor)
    const inrToJpy = convertMinorUnitsWithLookup(
      toMoneyMinorUnits(10000),
      resolveCurrentValuationRate({ fromCurrencyCode: 'INR', toCurrencyCode: 'JPY', rates, referenceNowUtc: T_NOW })
    );
    expect(inrToJpy.available && inrToJpy.convertedAmountMinor).toBe(180);

    // 4. BHD (3 decimals) -> INR (2 decimals): 1.000 BHD (1000 minor) * 224.125 = ₹224.125 -> half-up 22413 minor (₹224.13)
    const bhdToInr = convertMinorUnitsWithLookup(
      toMoneyMinorUnits(1000),
      resolveCurrentValuationRate({ fromCurrencyCode: 'BHD', toCurrencyCode: 'INR', rates, referenceNowUtc: T_NOW })
    );
    expect(bhdToInr.available && bhdToInr.convertedAmountMinor).toBe(22413);

    // 5. INR (2 decimals) -> BHD (3 decimals) inverse: ₹224.13 (22413 minor) / 224.125 ≈ 1.000 BHD (1000 minor)
    const inrToBhd = convertMinorUnitsWithLookup(
      toMoneyMinorUnits(22413),
      resolveCurrentValuationRate({ fromCurrencyCode: 'INR', toCurrencyCode: 'BHD', rates, referenceNowUtc: T_NOW })
    );
    expect(inrToBhd.available && inrToBhd.convertedAmountMinor).toBe(1000);

    // 6. KWD (3 decimals) -> USD (2 decimals): 2.000 KWD (2000 minor) * 3.25 = $6.50 (650 minor)
    const kwdToUsd = convertMinorUnitsWithLookup(
      toMoneyMinorUnits(2000),
      resolveCurrentValuationRate({ fromCurrencyCode: 'KWD', toCurrencyCode: 'USD', rates, referenceNowUtc: T_NOW })
    );
    expect(kwdToUsd.available && kwdToUsd.convertedAmountMinor).toBe(650);
  });

  it('handles half-up rounding, very small (1 minor) and very large amounts safely in BigInt', () => {
    const rate = makeRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateNumerator: '1',
      rateDenominator: '2',
      rateScale: 1,
    });
    const lookup = resolveCurrentValuationRate({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'INR',
      rates: [rate],
      referenceNowUtc: T_NOW,
    });

    // 1 minor * 0.5 = 0.5 -> half-up rounds to 1 minor
    const tiny = convertMinorUnitsWithLookup(toMoneyMinorUnits(1), lookup);
    expect(tiny.available && tiny.convertedAmountMinor).toBe(1);

    // Very large safe integer test: 1,000,000,000.00 USD = 100_000_000_000 minor * 0.5 = 50_000_000_000 minor
    const huge = convertMinorUnitsWithLookup(toMoneyMinorUnits(100_000_000_000), lookup);
    expect(huge.available && huge.convertedAmountMinor).toBe(50_000_000_000);
  });

  it('enforces Contract 3A precedence: Direct Manual > Inverse Manual > Direct Provider > Inverse Provider', () => {
    const rates: FxRateEntry[] = [
      makeRate({ id: 'prov-dir', baseCurrencyCode: 'USD', quoteCurrencyCode: 'INR', rateNumerator: '8400', rateDenominator: '100', rateType: 'CACHED_PROVIDER' }),
      makeRate({ id: 'prov-inv', baseCurrencyCode: 'INR', quoteCurrencyCode: 'USD', rateNumerator: '12', rateDenominator: '1000', rateType: 'CACHED_PROVIDER' }),
      makeRate({ id: 'man-inv', baseCurrencyCode: 'INR', quoteCurrencyCode: 'USD', rateNumerator: '115', rateDenominator: '10000', rateType: 'MANUAL', source: 'MANUAL', retrievedAtUtc: T_YEAR_OLD }),
      makeRate({ id: 'man-dir', baseCurrencyCode: 'USD', quoteCurrencyCode: 'INR', rateNumerator: '8600', rateDenominator: '100', rateType: 'MANUAL', source: 'MANUAL', retrievedAtUtc: T_YEAR_OLD }),
    ];

    // When both direct & inverse MANUAL exist -> Direct MANUAL wins (86.00)
    const r1 = resolveCurrentValuationRate({ fromCurrencyCode: 'USD', toCurrencyCode: 'INR', rates, referenceNowUtc: T_NOW });
    expect(r1.available && r1.storedRecordId).toBe('man-dir');

    // Without man-dir -> Inverse MANUAL beats direct & inverse Provider
    const r2 = resolveCurrentValuationRate({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'INR',
      rates: rates.filter((r) => r.id !== 'man-dir'),
      referenceNowUtc: T_NOW,
    });
    expect(r2.available && r2.storedRecordId).toBe('man-inv');
    expect(r2.available && r2.isInverse).toBe(true);

    // Only provider -> Direct Provider beats Inverse Provider
    const r3 = resolveCurrentValuationRate({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'INR',
      rates: rates.filter((r) => r.rateType === 'CACHED_PROVIDER'),
      referenceNowUtc: T_NOW,
    });
    expect(r3.available && r3.storedRecordId).toBe('prov-dir');

    // Only inverse provider -> Inverse Provider used cleanly
    const r4 = resolveCurrentValuationRate({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'INR',
      rates: [rates[1]],
      referenceNowUtc: T_NOW,
    });
    expect(r4.available && r4.storedRecordId).toBe('prov-inv');
    expect(r4.available && r4.isInverse).toBe(true);
  });

  it('evaluates Contract 2A expiry windows accurately: FRESH (0-24h), STALE (24h-7d), EXPIRED (>7d -> Unavailable), MANUAL (never expires)', () => {
    const manualOld = makeRate({ baseCurrencyCode: 'USD', quoteCurrencyCode: 'INR', rateNumerator: '85', rateDenominator: '1', rateType: 'MANUAL', source: 'MANUAL', retrievedAtUtc: T_YEAR_OLD });
    const freshProv = makeRate({ baseCurrencyCode: 'USD', quoteCurrencyCode: 'INR', rateNumerator: '84', rateDenominator: '1', retrievedAtUtc: T_FRESH_12H });
    const staleProv = makeRate({ baseCurrencyCode: 'EUR', quoteCurrencyCode: 'INR', rateNumerator: '89', rateDenominator: '1', retrievedAtUtc: T_STALE_3D });
    const expiredProv = makeRate({ baseCurrencyCode: 'GBP', quoteCurrencyCode: 'INR', rateNumerator: '106', rateDenominator: '1', retrievedAtUtc: T_EXPIRED_8D });

    expect(evaluateFxRateFreshness(manualOld, T_NOW).freshness).toBe('MANUAL');
    expect(evaluateFxRateFreshness(freshProv, T_NOW).freshness).toBe('FRESH');
    expect(evaluateFxRateFreshness(staleProv, T_NOW).freshness).toBe('STALE');
    expect(evaluateFxRateFreshness(expiredProv, T_NOW)).toMatchObject({ freshness: 'EXPIRED', isUsable: false });

    // Expired provider rate returns unavailable (never silently used as current)
    const expLookup = resolveCurrentValuationRate({
      fromCurrencyCode: 'GBP',
      toCurrencyCode: 'INR',
      rates: [expiredProv],
      referenceNowUtc: T_NOW,
    });
    expect(expLookup.available).toBe(false);
    if (!expLookup.available) expect(expLookup.reason).toBe('EXPIRED');

    // Missing pair never returns 1:1
    const missing = resolveCurrentValuationRate({
      fromCurrencyCode: 'CHF',
      toCurrencyCode: 'INR',
      rates: [freshProv],
      referenceNowUtc: T_NOW,
    });
    expect(missing.available).toBe(false);
    if (!missing.available) expect(missing.reason).toBe('MISSING');
  });

  it('enforces Rule 3H-ExactDate & historical snapshot immutability when rates refresh or reporting currency switches', () => {
    const todayRate = makeRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      effectiveDate: D_TODAY,
      rateNumerator: '8600',
      rateDenominator: '100',
      rateType: 'CACHED_PROVIDER',
    });
    const histManualEur = makeRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'EUR',
      effectiveDate: D_HIST,
      rateNumerator: '92',
      rateDenominator: '100',
      rateType: 'MANUAL',
      source: 'MANUAL',
    });

    // Historical lookup on D_HIST does NOT fall back to D_TODAY rate!
    const noHistForTodayRate = resolveHistoricalExactDateRate({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'INR',
      effectiveDate: D_HIST,
      rates: [todayRate],
      referenceNowUtc: T_NOW,
    });
    expect(noHistForTodayRate.available).toBe(false);

    // Build snapshot when expense posted ($100.00 USD -> ₹8,500.00 INR at post rate 85.00)
    const postTimeRate = makeRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      effectiveDate: D_HIST,
      rateNumerator: '8500',
      rateDenominator: '100',
      rateType: 'MANUAL',
      source: 'MANUAL',
    });
    const snap = buildImmutableTransactionFxSnapshot({
      transactionCurrencyCode: 'USD',
      amountMinor: toMoneyMinorUnits(10000),
      reportingCurrencyCode: 'INR',
      txDate: D_HIST,
      rates: [postTimeRate],
      referenceNowUtc: T_NOW,
    });
    expect(snap.convertedReportingMinor).toBe(850000);
    expect(snap.reportingCurrencyAtPost).toBe('INR');

    // Later provider refresh changes today USD/INR to 90.00 -> immutable historical transaction MUST stay 850000!
    const afterRefreshRate = makeRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      effectiveDate: D_TODAY,
      rateNumerator: '9000',
      rateDenominator: '100',
      rateType: 'CACHED_PROVIDER',
    });
    const resolvedSameReporting = resolveTransactionReportingAmount({
      transaction: { txDate: D_HIST, currencyCode: 'USD', amountMinor: toMoneyMinorUnits(10000), fxSnapshot: snap },
      targetReportingCurrencyCode: 'INR',
      rates: [afterRefreshRate],
      referenceNowUtc: T_NOW,
    });
    expect(resolvedSameReporting.available).toBe(true);
    if (resolvedSameReporting.available) {
      expect(resolvedSameReporting.mode).toBe('IMMUTABLE_SNAPSHOT');
      expect(resolvedSameReporting.amountMinor).toBe(850000);
    }

    // Switching reporting currency to EUR checks exact D_HIST rate -> finds histManualEur (€92.00)
    const resolvedEur = resolveTransactionReportingAmount({
      transaction: { txDate: D_HIST, currencyCode: 'USD', amountMinor: toMoneyMinorUnits(10000), fxSnapshot: snap },
      targetReportingCurrencyCode: 'EUR',
      rates: [histManualEur, todayRate],
      referenceNowUtc: T_NOW,
    });
    expect(resolvedEur.available && resolvedEur.amountMinor).toBe(9200);
    expect(resolvedEur.available && resolvedEur.mode).toBe('EXACT_DATE_MANUAL');

    // Switching to GBP without exact-date rate -> unavailable (never fabricates)
    const resolvedGbp = resolveTransactionReportingAmount({
      transaction: { txDate: D_HIST, currencyCode: 'USD', amountMinor: toMoneyMinorUnits(10000), fxSnapshot: snap },
      targetReportingCurrencyCode: 'GBP',
      rates: [histManualEur, todayRate],
      referenceNowUtc: T_NOW,
    });
    expect(resolvedGbp.available).toBe(false);
  });

  it('computes cross-currency transfers with dual exact amounts, implied rational rate, and source fees', () => {
    const parsedRate = parseExchangeRateString('84.50');
    const byRate = calculateCrossCurrencyTransfer({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'INR',
      fromAmountMinor: toMoneyMinorUnits(10000),
      explicitRate: { numerator: parsedRate.numerator, denominator: parsedRate.denominator, rateScale: 2 },
      feeMinor: toMoneyMinorUnits(250),
      feeCurrencyCode: 'USD',
    });
    expect(byRate.toAmountMinor).toBe(845000);
    expect(byRate.feeMinor).toBe(250);
    expect(byRate.totalSourceDebitMinor).toBe(10250);
    expect(formatRationalRateDecimal(byRate.appliedFxNumerator, byRate.appliedFxDenominator, 2)).toBe('84.5');

    // Dual explicit amount entry preserves exact cents/paise without rounding loss
    const byDual = calculateCrossCurrencyTransfer({
      fromCurrencyCode: 'USD',
      toCurrencyCode: 'INR',
      fromAmountMinor: toMoneyMinorUnits(10000),
      explicitToAmountMinor: toMoneyMinorUnits(843713),
    });
    expect(byDual.toAmountMinor).toBe(843713);

    // Missing both rate and destination throws ValidationError (Contract 4)
    expect(() =>
      calculateCrossCurrencyTransfer({
        fromCurrencyCode: 'USD',
        toCurrencyCode: 'INR',
        fromAmountMinor: toMoneyMinorUnits(10000),
      })
    ).toThrow();

    // Mismatched fee currency rejected
    expect(() =>
      calculateCrossCurrencyTransfer({
        fromCurrencyCode: 'USD',
        toCurrencyCode: 'INR',
        fromAmountMinor: toMoneyMinorUnits(10000),
        explicitToAmountMinor: toMoneyMinorUnits(845000),
        feeMinor: toMoneyMinorUnits(100),
        feeCurrencyCode: 'INR',
      })
    ).toThrow();
  });

  it('rejects zero, negative, malformed, self-pair rates and missing currency codes', () => {
    expect(() => parseExchangeRateString('0')).toThrow();
    expect(() => parseExchangeRateString('-12.5')).toThrow();
    expect(() => parseExchangeRateString('abc')).toThrow();
    expect(() =>
      resolveCurrentValuationRate({ fromCurrencyCode: '', toCurrencyCode: 'INR', rates: [], referenceNowUtc: T_NOW })
    ).toThrow();

    const badSelf = manualFxRateFormSchema.safeParse({
      baseCurrencyCode: 'INR',
      quoteCurrencyCode: 'INR',
      rateText: '1',
      effectiveDate: D_TODAY,
    });
    expect(badSelf.success).toBe(false);
  });

  it('evaluates Home OD-012 consolidated balance when rates exist and degrades cleanly when missing (TC-FIN-014)', () => {
    const accounts = [
      { id: 'a1', accountType: 'BANK' as const, currencyCode: 'INR', currentBalanceMinor: toMoneyMinorUnits(1000000), outstandingMinor: toMoneyMinorUnits(0), isArchived: false },
      { id: 'a2', accountType: 'WALLET' as const, currencyCode: 'USD', currentBalanceMinor: toMoneyMinorUnits(20000), outstandingMinor: toMoneyMinorUnits(0), isArchived: false },
      { id: 'a3', accountType: 'CREDIT_CARD' as const, currencyCode: 'EUR', currentBalanceMinor: toMoneyMinorUnits(0), outstandingMinor: toMoneyMinorUnits(5000), isArchived: false },
    ];
    const usdRate = makeRate({ baseCurrencyCode: 'USD', quoteCurrencyCode: 'INR', rateNumerator: '8500', rateDenominator: '100', retrievedAtUtc: T_STALE_3D });
    const eurRate = makeRate({ baseCurrencyCode: 'EUR', quoteCurrencyCode: 'INR', rateNumerator: '9000', rateDenominator: '100', retrievedAtUtc: T_FRESH_12H });

    const validHome = evaluateHomeMultiCurrencyValuation({
      accounts,
      reportingCurrencyCode: 'INR',
      rates: [usdRate, eurRate],
      referenceNowUtc: T_NOW,
    });
    // Liquid = ₹10,000 (1,000,000) + $200*85=₹17,000 (1,700,000) = 2,700,000; Card Due = €50*90=₹4,500 (450,000); Net = 2,250,000
    expect(validHome.consolidatedAvailable).toBe(true);
    expect(validHome.consolidatedLiquidAssetsMinor).toBe(2700000);
    expect(validHome.consolidatedCardOutstandingMinor).toBe(450000);
    expect(validHome.consolidatedNetBalanceMinor).toBe(2250000);
    expect(validHome.hasStaleRates).toBe(true);
    expect(validHome.stalePairs).toEqual(['USD/INR']);

    // Remove EUR rate -> must mark consolidatedAvailable = false while keeping full per-currency buckets
    const incompleteHome = evaluateHomeMultiCurrencyValuation({
      accounts,
      reportingCurrencyCode: 'INR',
      rates: [usdRate],
      referenceNowUtc: T_NOW,
    });
    expect(incompleteHome.consolidatedAvailable).toBe(false);
    expect(incompleteHome.consolidatedNetBalanceMinor).toBeNull();
    expect(incompleteHome.missingPairs).toEqual([{ from: 'EUR', to: 'INR', reason: 'MISSING' }]);
    expect(incompleteHome.buckets.map((b) => b.currencyCode)).toEqual(['EUR', 'INR', 'USD']);
  });
});
