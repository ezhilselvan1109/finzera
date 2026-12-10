import { z } from 'zod';
import {
  parseLocalDate,
  parseUtcIsoTimestamp,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import {
  addMinorUnits,
  convertMinorUnitsByRate,
  getCurrencyMinorUnitsDecimals,
  normalizeCurrencyCode,
  parseExchangeRateString,
  roundHalfUpBigInt,
  subtractMinorUnits,
  toMoneyMinorUnits,
  toNonNegativeMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';

export type FxRateKind = 'MANUAL' | 'CACHED_PROVIDER';
export type FxFreshnessStatus = 'IDENTITY' | 'MANUAL' | 'FRESH' | 'STALE' | 'EXPIRED';
export type FxUnavailableReason = 'MISSING' | 'EXPIRED' | 'HISTORICAL_RATE_UNAVAILABLE';

export const FX_FRESH_WINDOW_MS = 24 * 60 * 60 * 1000;
export const FX_EXPIRY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const FX_CLOCK_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

export interface FxRateEntry {
  readonly id: string;
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCode: string;
  readonly effectiveDate: LocalDate;
  readonly rateNumerator: string;
  readonly rateDenominator: string;
  readonly rateScale: number;
  readonly rateType: FxRateKind;
  readonly source: string;
  readonly providerName: string | null;
  readonly retrievedAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export type FxRateLookupResult =
  | {
      readonly available: true;
      readonly isIdentity: boolean;
      readonly isInverse: boolean;
      readonly fromCurrencyCode: string;
      readonly toCurrencyCode: string;
      readonly rateNumerator: bigint;
      readonly rateDenominator: bigint;
      readonly rateScale: number;
      readonly rateType: FxRateKind;
      readonly freshness: FxFreshnessStatus;
      readonly ageMs: number | null;
      readonly effectiveDate: LocalDate;
      readonly retrievedAtUtc: UtcIsoTimestamp;
      readonly source: string;
      readonly providerName: string | null;
      readonly storedRecordId: string | null;
    }
  | {
      readonly available: false;
      readonly reason: FxUnavailableReason;
      readonly fromCurrencyCode: string;
      readonly toCurrencyCode: string;
      readonly expiredRecord: FxRateEntry | null;
    };

export type FxMoneyConversionResult =
  | {
      readonly available: true;
      readonly sourceCurrencyCode: string;
      readonly targetCurrencyCode: string;
      readonly sourceAmountMinor: MoneyMinorUnits;
      readonly convertedAmountMinor: MoneyMinorUnits;
      readonly lookup: Extract<FxRateLookupResult, { available: true }>;
    }
  | {
      readonly available: false;
      readonly sourceCurrencyCode: string;
      readonly targetCurrencyCode: string;
      readonly sourceAmountMinor: MoneyMinorUnits;
      readonly reason: FxUnavailableReason;
    };

export interface TransactionFxSnapshotFields {
  readonly appliedFxNumerator: string | null;
  readonly appliedFxDenominator: string | null;
  readonly fxRateScale: number | null;
  readonly fxEffectiveDate: LocalDate | null;
  readonly fxRetrievedUtc: UtcIsoTimestamp | null;
  readonly fxSource: string | null;
  readonly fxProviderName: string | null;
  readonly reportingCurrencyAtPost: string | null;
  readonly convertedReportingMinor: MoneyMinorUnits | null;
}

export interface TransactionSnapshotSource {
  readonly txDate: LocalDate;
  readonly currencyCode: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly fxSnapshot: TransactionFxSnapshotFields;
}

export interface CrossCurrencyTransferCalculation {
  readonly fromCurrencyCode: string;
  readonly toCurrencyCode: string;
  readonly fromAmountMinor: MoneyMinorUnits;
  readonly toAmountMinor: MoneyMinorUnits;
  readonly feeMinor: MoneyMinorUnits | null;
  readonly feeCurrencyCode: string | null;
  readonly totalSourceDebitMinor: MoneyMinorUnits;
  readonly appliedFxNumerator: bigint;
  readonly appliedFxDenominator: bigint;
  readonly fxRateScale: number;
  readonly formattedRateText: string;
}

export interface AccountBalanceInput {
  readonly id: string;
  readonly accountType: 'BANK' | 'WALLET' | 'CREDIT_CARD';
  readonly currencyCode: string;
  readonly currentBalanceMinor: MoneyMinorUnits;
  readonly outstandingMinor: MoneyMinorUnits;
  readonly isArchived: boolean;
}

export interface CurrencyValuationBucket {
  readonly currencyCode: string;
  readonly liquidAssetsMinor: MoneyMinorUnits;
  readonly cardOutstandingMinor: MoneyMinorUnits;
  readonly netBalanceMinor: MoneyMinorUnits;
  readonly convertedLiquidAssetsMinor: MoneyMinorUnits | null;
  readonly convertedCardOutstandingMinor: MoneyMinorUnits | null;
  readonly convertedNetBalanceMinor: MoneyMinorUnits | null;
  readonly rateLookup: FxRateLookupResult;
}

export interface HomeMultiCurrencyValuationSummary {
  readonly reportingCurrencyCode: string;
  readonly consolidatedAvailable: boolean;
  readonly consolidatedLiquidAssetsMinor: MoneyMinorUnits | null;
  readonly consolidatedCardOutstandingMinor: MoneyMinorUnits | null;
  readonly consolidatedNetBalanceMinor: MoneyMinorUnits | null;
  readonly hasStaleRates: boolean;
  readonly stalePairs: readonly string[];
  readonly missingPairs: readonly { readonly from: string; readonly to: string; readonly reason: FxUnavailableReason }[];
  readonly buckets: readonly CurrencyValuationBucket[];
}

export const manualFxRateFormSchema = z
  .object({
    baseCurrencyCode: z.string().trim().min(3, 'Select base currency.').max(3),
    quoteCurrencyCode: z.string().trim().min(3, 'Select target currency.').max(3),
    rateText: z.string().trim().min(1, 'Enter exchange rate.'),
    effectiveDate: z.custom<LocalDate>(
      (val) => {
        if (typeof val !== 'string') return false;
        try {
          parseLocalDate(val);
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Enter valid effective date.' }
    ),
  })
  .superRefine((data, ctx) => {
    let base = '';
    let quote = '';
    try {
      base = normalizeCurrencyCode(data.baseCurrencyCode);
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        path: ['baseCurrencyCode'],
        message: err instanceof Error ? err.message : 'Invalid base currency.',
      });
    }
    try {
      quote = normalizeCurrencyCode(data.quoteCurrencyCode);
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        path: ['quoteCurrencyCode'],
        message: err instanceof Error ? err.message : 'Invalid quote currency.',
      });
    }
    if (base && quote && base === quote) {
      ctx.addIssue({
        code: 'custom',
        path: ['quoteCurrencyCode'],
        message: 'Base and target currencies must be different.',
      });
    }
    try {
      parseExchangeRateString(data.rateText);
    } catch (err) {
      ctx.addIssue({
        code: 'custom',
        path: ['rateText'],
        message: err instanceof Error ? err.message : 'Invalid exchange rate.',
      });
    }
  });

const POSITIVE_INT_STR_RE = /^[1-9]\d*$/;

export function parsePositiveBigIntString(raw: string, label: string): bigint {
  const trimmed = raw.trim();
  if (!POSITIVE_INT_STR_RE.test(trimmed)) {
    throw new ValidationError(`${label} must be a strictly positive integer (got "${raw}").`);
  }
  return BigInt(trimmed);
}

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const r = x % y;
    x = y;
    y = r;
  }
  return x === 0n ? 1n : x;
}

export function formatRationalRateDecimal(
  numerator: bigint,
  denominator: bigint,
  decimals = 6
): string {
  if (numerator <= 0n || denominator <= 0n) {
    throw new ValidationError('FX rate ratio must be strictly positive.');
  }
  const safeDecimals = Math.max(0, Math.min(12, Math.trunc(decimals)));
  const factor = 10n ** BigInt(safeDecimals);
  const scaled = (numerator * factor * 2n + denominator) / (denominator * 2n);
  if (safeDecimals === 0) {
    return scaled.toString();
  }
  const whole = scaled / factor;
  const fracRaw = (scaled % factor).toString().padStart(safeDecimals, '0');
  const trimmedFrac = fracRaw.replace(/0+$/, '');
  return trimmedFrac.length > 0 ? `${whole.toString()}.${trimmedFrac}` : whole.toString();
}

export function evaluateFxRateFreshness(
  rate: Pick<FxRateEntry, 'rateType' | 'retrievedAtUtc'>,
  referenceNowUtc: UtcIsoTimestamp
): { readonly freshness: FxFreshnessStatus; readonly isUsable: boolean; readonly ageMs: number | null } {
  if (rate.rateType === 'MANUAL') {
    return { freshness: 'MANUAL', isUsable: true, ageMs: null };
  }

  const retrievedMs = Date.parse(parseUtcIsoTimestamp(rate.retrievedAtUtc));
  const nowMs = Date.parse(parseUtcIsoTimestamp(referenceNowUtc));
  const rawAgeMs = nowMs - retrievedMs;
  if (rawAgeMs < -FX_CLOCK_SKEW_TOLERANCE_MS) {
    return { freshness: 'FRESH', isUsable: true, ageMs: 0 };
  }
  const ageMs = Math.max(0, rawAgeMs);

  if (ageMs <= FX_FRESH_WINDOW_MS) {
    return { freshness: 'FRESH', isUsable: true, ageMs };
  }
  if (ageMs <= FX_EXPIRY_WINDOW_MS) {
    return { freshness: 'STALE', isUsable: true, ageMs };
  }
  return { freshness: 'EXPIRED', isUsable: false, ageMs };
}

function compareCandidatesNewestFirst(a: FxRateEntry, b: FxRateEntry): number {
  if (a.effectiveDate !== b.effectiveDate) {
    return b.effectiveDate.localeCompare(a.effectiveDate);
  }
  if (a.updatedAtUtc !== b.updatedAtUtc) {
    return b.updatedAtUtc.localeCompare(a.updatedAtUtc);
  }
  return b.retrievedAtUtc.localeCompare(a.retrievedAtUtc);
}

function toFoundLookupResult(params: {
  rate: FxRateEntry;
  fromCurrencyCode: string;
  toCurrencyCode: string;
  isInverse: boolean;
  freshness: FxFreshnessStatus;
  ageMs: number | null;
}): Extract<FxRateLookupResult, { available: true }> {
  const storedNum = parsePositiveBigIntString(params.rate.rateNumerator, 'FX numerator');
  const storedDen = parsePositiveBigIntString(params.rate.rateDenominator, 'FX denominator');
  const rawNum = params.isInverse ? storedDen : storedNum;
  const rawDen = params.isInverse ? storedNum : storedDen;
  const g = gcdBigInt(rawNum, rawDen);

  return {
    available: true,
    isIdentity: false,
    isInverse: params.isInverse,
    fromCurrencyCode: params.fromCurrencyCode,
    toCurrencyCode: params.toCurrencyCode,
    rateNumerator: rawNum / g,
    rateDenominator: rawDen / g,
    rateScale: params.rate.rateScale,
    rateType: params.rate.rateType,
    freshness: params.freshness,
    ageMs: params.ageMs,
    effectiveDate: params.rate.effectiveDate,
    retrievedAtUtc: params.rate.retrievedAtUtc,
    source: params.rate.source,
    providerName: params.rate.providerName,
    storedRecordId: params.rate.id,
  };
}

/**
 * Contract 3A (Manual > Cached Provider, Direct Pair > Swapped Inverse Pair, Zero Silent Triangulation)
 * + Contract 2A (24h Fresh, 24h-7d Stale, >7d Expired/Unavailable, Manual Never Expires).
 */
export function resolveCurrentValuationRate(params: {
  readonly fromCurrencyCode: string;
  readonly toCurrencyCode: string;
  readonly rates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}): FxRateLookupResult {
  const from = normalizeCurrencyCode(params.fromCurrencyCode);
  const to = normalizeCurrencyCode(params.toCurrencyCode);

  if (from === to) {
    const todayDate = params.referenceNowUtc.slice(0, 10) as LocalDate;
    return {
      available: true,
      isIdentity: true,
      isInverse: false,
      fromCurrencyCode: from,
      toCurrencyCode: to,
      rateNumerator: 1n,
      rateDenominator: 1n,
      rateScale: 0,
      rateType: 'MANUAL',
      freshness: 'IDENTITY',
      ageMs: null,
      effectiveDate: todayDate,
      retrievedAtUtc: params.referenceNowUtc,
      source: 'IDENTITY',
      providerName: null,
      storedRecordId: null,
    };
  }

  const directManual = params.rates
    .filter((r) => r.rateType === 'MANUAL' && r.baseCurrencyCode === from && r.quoteCurrencyCode === to)
    .sort(compareCandidatesNewestFirst);
  if (directManual[0]) {
    return toFoundLookupResult({
      rate: directManual[0],
      fromCurrencyCode: from,
      toCurrencyCode: to,
      isInverse: false,
      freshness: 'MANUAL',
      ageMs: null,
    });
  }

  const inverseManual = params.rates
    .filter((r) => r.rateType === 'MANUAL' && r.baseCurrencyCode === to && r.quoteCurrencyCode === from)
    .sort(compareCandidatesNewestFirst);
  if (inverseManual[0]) {
    return toFoundLookupResult({
      rate: inverseManual[0],
      fromCurrencyCode: from,
      toCurrencyCode: to,
      isInverse: true,
      freshness: 'MANUAL',
      ageMs: null,
    });
  }

  let expiredCandidate: FxRateEntry | null = null;

  const directProvider = params.rates
    .filter(
      (r) =>
        r.rateType === 'CACHED_PROVIDER' &&
        r.baseCurrencyCode === from &&
        r.quoteCurrencyCode === to
    )
    .sort(compareCandidatesNewestFirst);
  for (const cand of directProvider) {
    const evalRes = evaluateFxRateFreshness(cand, params.referenceNowUtc);
    if (evalRes.isUsable) {
      return toFoundLookupResult({
        rate: cand,
        fromCurrencyCode: from,
        toCurrencyCode: to,
        isInverse: false,
        freshness: evalRes.freshness,
        ageMs: evalRes.ageMs,
      });
    }
    if (!expiredCandidate) expiredCandidate = cand;
  }

  const inverseProvider = params.rates
    .filter(
      (r) =>
        r.rateType === 'CACHED_PROVIDER' &&
        r.baseCurrencyCode === to &&
        r.quoteCurrencyCode === from
    )
    .sort(compareCandidatesNewestFirst);
  for (const cand of inverseProvider) {
    const evalRes = evaluateFxRateFreshness(cand, params.referenceNowUtc);
    if (evalRes.isUsable) {
      return toFoundLookupResult({
        rate: cand,
        fromCurrencyCode: from,
        toCurrencyCode: to,
        isInverse: true,
        freshness: evalRes.freshness,
        ageMs: evalRes.ageMs,
      });
    }
    if (!expiredCandidate) expiredCandidate = cand;
  }

  return {
    available: false,
    reason: expiredCandidate ? 'EXPIRED' : 'MISSING',
    fromCurrencyCode: from,
    toCurrencyCode: to,
    expiredRecord: expiredCandidate,
  };
}

/**
 * Contract 3 Rule 3H-ExactDate:
 * Used when looking up a rate specifically tied to a historical `effectiveDate`
 * (e.g. when reporting currency switches after past transactions were saved).
 * Never substitutes today's spot rate for a past date.
 */
export function resolveHistoricalExactDateRate(params: {
  readonly fromCurrencyCode: string;
  readonly toCurrencyCode: string;
  readonly effectiveDate: LocalDate;
  readonly rates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
  readonly allowProviderOnExactDate?: boolean;
}): FxRateLookupResult {
  const from = normalizeCurrencyCode(params.fromCurrencyCode);
  const to = normalizeCurrencyCode(params.toCurrencyCode);
  const targetDate = parseLocalDate(params.effectiveDate);

  if (from === to) {
    return {
      available: true,
      isIdentity: true,
      isInverse: false,
      fromCurrencyCode: from,
      toCurrencyCode: to,
      rateNumerator: 1n,
      rateDenominator: 1n,
      rateScale: 0,
      rateType: 'MANUAL',
      freshness: 'IDENTITY',
      ageMs: null,
      effectiveDate: targetDate,
      retrievedAtUtc: params.referenceNowUtc,
      source: 'IDENTITY',
      providerName: null,
      storedRecordId: null,
    };
  }

  const directManual = params.rates
    .filter(
      (r) =>
        r.rateType === 'MANUAL' &&
        r.effectiveDate === targetDate &&
        r.baseCurrencyCode === from &&
        r.quoteCurrencyCode === to
    )
    .sort(compareCandidatesNewestFirst);
  if (directManual[0]) {
    return toFoundLookupResult({
      rate: directManual[0],
      fromCurrencyCode: from,
      toCurrencyCode: to,
      isInverse: false,
      freshness: 'MANUAL',
      ageMs: null,
    });
  }

  const inverseManual = params.rates
    .filter(
      (r) =>
        r.rateType === 'MANUAL' &&
        r.effectiveDate === targetDate &&
        r.baseCurrencyCode === to &&
        r.quoteCurrencyCode === from
    )
    .sort(compareCandidatesNewestFirst);
  if (inverseManual[0]) {
    return toFoundLookupResult({
      rate: inverseManual[0],
      fromCurrencyCode: from,
      toCurrencyCode: to,
      isInverse: true,
      freshness: 'MANUAL',
      ageMs: null,
    });
  }

  if (params.allowProviderOnExactDate) {
    const directProv = params.rates
      .filter(
        (r) =>
          r.rateType === 'CACHED_PROVIDER' &&
          r.effectiveDate === targetDate &&
          r.baseCurrencyCode === from &&
          r.quoteCurrencyCode === to
      )
      .sort(compareCandidatesNewestFirst);
    if (directProv[0]) {
      const evalRes = evaluateFxRateFreshness(directProv[0], params.referenceNowUtc);
      if (evalRes.isUsable) {
        return toFoundLookupResult({
          rate: directProv[0],
          fromCurrencyCode: from,
          toCurrencyCode: to,
          isInverse: false,
          freshness: evalRes.freshness,
          ageMs: evalRes.ageMs,
        });
      }
    }

    const inverseProv = params.rates
      .filter(
        (r) =>
          r.rateType === 'CACHED_PROVIDER' &&
          r.effectiveDate === targetDate &&
          r.baseCurrencyCode === to &&
          r.quoteCurrencyCode === from
      )
      .sort(compareCandidatesNewestFirst);
    if (inverseProv[0]) {
      const evalRes = evaluateFxRateFreshness(inverseProv[0], params.referenceNowUtc);
      if (evalRes.isUsable) {
        return toFoundLookupResult({
          rate: inverseProv[0],
          fromCurrencyCode: from,
          toCurrencyCode: to,
          isInverse: true,
          freshness: evalRes.freshness,
          ageMs: evalRes.ageMs,
        });
      }
    }
  }

  return {
    available: false,
    reason: 'HISTORICAL_RATE_UNAVAILABLE',
    fromCurrencyCode: from,
    toCurrencyCode: to,
    expiredRecord: null,
  };
}

export function convertMinorUnitsWithLookup(
  amountMinor: MoneyMinorUnits,
  lookup: FxRateLookupResult
): FxMoneyConversionResult {
  const safeMinor = toMoneyMinorUnits(amountMinor);
  if (!lookup.available) {
    return {
      available: false,
      sourceCurrencyCode: lookup.fromCurrencyCode,
      targetCurrencyCode: lookup.toCurrencyCode,
      sourceAmountMinor: safeMinor,
      reason: lookup.reason,
    };
  }

  if (lookup.isIdentity) {
    return {
      available: true,
      sourceCurrencyCode: lookup.fromCurrencyCode,
      targetCurrencyCode: lookup.toCurrencyCode,
      sourceAmountMinor: safeMinor,
      convertedAmountMinor: safeMinor,
      lookup,
    };
  }

  const srcDecimals = getCurrencyMinorUnitsDecimals(lookup.fromCurrencyCode);
  const dstDecimals = getCurrencyMinorUnitsDecimals(lookup.toCurrencyCode);
  const converted = convertMinorUnitsByRate(safeMinor, srcDecimals, dstDecimals, {
    numerator: lookup.rateNumerator,
    denominator: lookup.rateDenominator,
  });

  return {
    available: true,
    sourceCurrencyCode: lookup.fromCurrencyCode,
    targetCurrencyCode: lookup.toCurrencyCode,
    sourceAmountMinor: safeMinor,
    convertedAmountMinor: converted,
    lookup,
  };
}

export function calculateCrossCurrencyTransfer(params: {
  readonly fromCurrencyCode: string;
  readonly toCurrencyCode: string;
  readonly fromAmountMinor: MoneyMinorUnits;
  readonly explicitToAmountMinor?: MoneyMinorUnits | null;
  readonly explicitRate?: { readonly numerator: bigint; readonly denominator: bigint; readonly rateScale: number } | null;
  readonly feeMinor?: MoneyMinorUnits | null;
  readonly feeCurrencyCode?: string | null;
}): CrossCurrencyTransferCalculation {
  const from = normalizeCurrencyCode(params.fromCurrencyCode);
  const to = normalizeCurrencyCode(params.toCurrencyCode);
  const fromAmountMinor = toPositiveMinorUnits(params.fromAmountMinor);
  const srcDec = getCurrencyMinorUnitsDecimals(from);
  const dstDec = getCurrencyMinorUnitsDecimals(to);

  let feeMinor: MoneyMinorUnits | null = null;
  let feeCurrencyCode: string | null = null;
  if (params.feeMinor !== undefined && params.feeMinor !== null) {
    const checkedFee = toNonNegativeMinorUnits(params.feeMinor);
    if (checkedFee > 0) {
      const normalizedFeeCurrency = params.feeCurrencyCode
        ? normalizeCurrencyCode(params.feeCurrencyCode)
        : from;
      if (normalizedFeeCurrency !== from) {
        throw new ValidationError(
          `Transfer fee currency (${normalizedFeeCurrency}) must match source account currency (${from}).`
        );
      }
      feeMinor = checkedFee;
      feeCurrencyCode = normalizedFeeCurrency;
    }
  }

  const totalSourceDebitMinor = feeMinor
    ? addMinorUnits(fromAmountMinor, feeMinor)
    : fromAmountMinor;

  if (from === to) {
    return {
      fromCurrencyCode: from,
      toCurrencyCode: to,
      fromAmountMinor,
      toAmountMinor: fromAmountMinor,
      feeMinor,
      feeCurrencyCode,
      totalSourceDebitMinor,
      appliedFxNumerator: 1n,
      appliedFxDenominator: 1n,
      fxRateScale: 0,
      formattedRateText: '1',
    };
  }

  if (params.explicitToAmountMinor !== undefined && params.explicitToAmountMinor !== null) {
    const toAmountMinor = toPositiveMinorUnits(params.explicitToAmountMinor);
    const srcScale = 10n ** BigInt(srcDec);
    const dstScale = 10n ** BigInt(dstDec);
    const rawNum = BigInt(toAmountMinor) * srcScale;
    const rawDen = BigInt(fromAmountMinor) * dstScale;
    const g = gcdBigInt(rawNum, rawDen);
    const appliedFxNumerator = rawNum / g;
    const appliedFxDenominator = rawDen / g;

    return {
      fromCurrencyCode: from,
      toCurrencyCode: to,
      fromAmountMinor,
      toAmountMinor,
      feeMinor,
      feeCurrencyCode,
      totalSourceDebitMinor,
      appliedFxNumerator,
      appliedFxDenominator,
      fxRateScale: Math.max(srcDec, dstDec, 6),
      formattedRateText: formatRationalRateDecimal(appliedFxNumerator, appliedFxDenominator, 6),
    };
  }

  if (params.explicitRate) {
    if (params.explicitRate.numerator <= 0n || params.explicitRate.denominator <= 0n) {
      throw new ValidationError('Cross-currency transfer exchange rate must be strictly positive.');
    }
    const computedTo = convertMinorUnitsByRate(fromAmountMinor, srcDec, dstDec, {
      numerator: params.explicitRate.numerator,
      denominator: params.explicitRate.denominator,
    });
    if (computedTo <= 0) {
      throw new ValidationError('Converted destination amount must be greater than zero.');
    }
    const g = gcdBigInt(params.explicitRate.numerator, params.explicitRate.denominator);
    const num = params.explicitRate.numerator / g;
    const den = params.explicitRate.denominator / g;

    return {
      fromCurrencyCode: from,
      toCurrencyCode: to,
      fromAmountMinor,
      toAmountMinor: computedTo,
      feeMinor,
      feeCurrencyCode,
      totalSourceDebitMinor,
      appliedFxNumerator: num,
      appliedFxDenominator: den,
      fxRateScale: params.explicitRate.rateScale,
      formattedRateText: formatRationalRateDecimal(num, den, 6),
    };
  }

  throw new ValidationError(
    `Provide a valid ${from} -> ${to} exchange rate or explicit destination amount.`
  );
}

export function buildImmutableTransactionFxSnapshot(params: {
  readonly transactionCurrencyCode: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly reportingCurrencyCode: string;
  readonly txDate: LocalDate;
  readonly rates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
  readonly explicitOverrideRate?: {
    readonly rateText: string;
    readonly source?: string;
    readonly providerName?: string | null;
  } | null;
}): TransactionFxSnapshotFields {
  const txCurrency = normalizeCurrencyCode(params.transactionCurrencyCode);
  const repCurrency = normalizeCurrencyCode(params.reportingCurrencyCode);
  const safeMinor = toPositiveMinorUnits(params.amountMinor);

  if (txCurrency === repCurrency) {
    return {
      appliedFxNumerator: '1',
      appliedFxDenominator: '1',
      fxRateScale: 0,
      fxEffectiveDate: params.txDate,
      fxRetrievedUtc: params.referenceNowUtc,
      fxSource: 'IDENTITY',
      fxProviderName: null,
      reportingCurrencyAtPost: repCurrency,
      convertedReportingMinor: safeMinor,
    };
  }

  if (params.explicitOverrideRate) {
    const parsed = parseExchangeRateString(params.explicitOverrideRate.rateText);
    const fracMatch = params.explicitOverrideRate.rateText.trim().split('.')[1] ?? '';
    const srcDec = getCurrencyMinorUnitsDecimals(txCurrency);
    const dstDec = getCurrencyMinorUnitsDecimals(repCurrency);
    const converted = convertMinorUnitsByRate(safeMinor, srcDec, dstDec, parsed);
    const g = gcdBigInt(parsed.numerator, parsed.denominator);

    return {
      appliedFxNumerator: (parsed.numerator / g).toString(),
      appliedFxDenominator: (parsed.denominator / g).toString(),
      fxRateScale: fracMatch.length,
      fxEffectiveDate: params.txDate,
      fxRetrievedUtc: params.referenceNowUtc,
      fxSource: params.explicitOverrideRate.source ?? 'MANUAL',
      fxProviderName: params.explicitOverrideRate.providerName ?? 'Manual Entry',
      reportingCurrencyAtPost: repCurrency,
      convertedReportingMinor: converted,
    };
  }

  const todayDate = params.referenceNowUtc.slice(0, 10) as LocalDate;
  const lookup =
    params.txDate < todayDate
      ? resolveHistoricalExactDateRate({
          fromCurrencyCode: txCurrency,
          toCurrencyCode: repCurrency,
          effectiveDate: params.txDate,
          rates: params.rates,
          referenceNowUtc: params.referenceNowUtc,
          allowProviderOnExactDate: true,
        })
      : resolveCurrentValuationRate({
          fromCurrencyCode: txCurrency,
          toCurrencyCode: repCurrency,
          rates: params.rates,
          referenceNowUtc: params.referenceNowUtc,
        });

  if (!lookup.available) {
    return {
      appliedFxNumerator: null,
      appliedFxDenominator: null,
      fxRateScale: null,
      fxEffectiveDate: null,
      fxRetrievedUtc: null,
      fxSource: null,
      fxProviderName: null,
      reportingCurrencyAtPost: null,
      convertedReportingMinor: null,
    };
  }

  const converted = convertMinorUnitsWithLookup(safeMinor, lookup);
  if (!converted.available) {
    return {
      appliedFxNumerator: null,
      appliedFxDenominator: null,
      fxRateScale: null,
      fxEffectiveDate: null,
      fxRetrievedUtc: null,
      fxSource: null,
      fxProviderName: null,
      reportingCurrencyAtPost: null,
      convertedReportingMinor: null,
    };
  }

  return {
    appliedFxNumerator: lookup.rateNumerator.toString(),
    appliedFxDenominator: lookup.rateDenominator.toString(),
    fxRateScale: lookup.rateScale,
    fxEffectiveDate: lookup.effectiveDate,
    fxRetrievedUtc: lookup.retrievedAtUtc,
    fxSource: lookup.rateType === 'MANUAL' ? 'MANUAL' : lookup.source,
    fxProviderName: lookup.providerName,
    reportingCurrencyAtPost: repCurrency,
    convertedReportingMinor: converted.convertedAmountMinor,
  };
}

/**
 * Resolves a transaction's value in `targetReportingCurrency`:
 * 1. Exact currency identity -> returns original amount.
 * 2. Matching immutable snapshot saved at post -> returns snapshot amount WITHOUT touching fx_rates.
 * 3. Otherwise applies Rule 3H-ExactDate -> exact-date MANUAL rate on txDate; never today's rate.
 */
export function resolveTransactionReportingAmount(params: {
  readonly transaction: TransactionSnapshotSource;
  readonly targetReportingCurrencyCode: string;
  readonly rates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}):
  | {
      readonly available: true;
      readonly mode: 'IDENTITY' | 'IMMUTABLE_SNAPSHOT' | 'EXACT_DATE_MANUAL';
      readonly amountMinor: MoneyMinorUnits;
      readonly rateSource: string;
      readonly effectiveDate: LocalDate;
      readonly rateNumerator: bigint;
      readonly rateDenominator: bigint;
    }
  | {
      readonly available: false;
      readonly reason: 'HISTORICAL_RATE_UNAVAILABLE';
      readonly sourceCurrencyCode: string;
      readonly targetCurrencyCode: string;
      readonly txDate: LocalDate;
    } {
  const targetCurrency = normalizeCurrencyCode(params.targetReportingCurrencyCode);
  const srcCurrency = normalizeCurrencyCode(params.transaction.currencyCode);

  if (srcCurrency === targetCurrency) {
    return {
      available: true,
      mode: 'IDENTITY',
      amountMinor: params.transaction.amountMinor,
      rateSource: 'IDENTITY',
      effectiveDate: params.transaction.txDate,
      rateNumerator: 1n,
      rateDenominator: 1n,
    };
  }

  const snap = params.transaction.fxSnapshot;
  if (
    snap.reportingCurrencyAtPost === targetCurrency &&
    snap.convertedReportingMinor !== null &&
    snap.appliedFxNumerator &&
    snap.appliedFxDenominator
  ) {
    return {
      available: true,
      mode: 'IMMUTABLE_SNAPSHOT',
      amountMinor: snap.convertedReportingMinor,
      rateSource: snap.fxSource ?? 'SNAPSHOT',
      effectiveDate: snap.fxEffectiveDate ?? params.transaction.txDate,
      rateNumerator: BigInt(snap.appliedFxNumerator),
      rateDenominator: BigInt(snap.appliedFxDenominator),
    };
  }

  // Rule 3H-ExactDate: never use today's current rate or non-matching date for historical tx
  const historicalLookup = resolveHistoricalExactDateRate({
    fromCurrencyCode: srcCurrency,
    toCurrencyCode: targetCurrency,
    effectiveDate: params.transaction.txDate,
    rates: params.rates,
    referenceNowUtc: params.referenceNowUtc,
    allowProviderOnExactDate: false,
  });

  if (!historicalLookup.available) {
    return {
      available: false,
      reason: 'HISTORICAL_RATE_UNAVAILABLE',
      sourceCurrencyCode: srcCurrency,
      targetCurrencyCode: targetCurrency,
      txDate: params.transaction.txDate,
    };
  }

  const converted = convertMinorUnitsWithLookup(params.transaction.amountMinor, historicalLookup);
  if (!converted.available) {
    return {
      available: false,
      reason: 'HISTORICAL_RATE_UNAVAILABLE',
      sourceCurrencyCode: srcCurrency,
      targetCurrencyCode: targetCurrency,
      txDate: params.transaction.txDate,
    };
  }

  return {
    available: true,
    mode: 'EXACT_DATE_MANUAL',
    amountMinor: converted.convertedAmountMinor,
    rateSource: historicalLookup.source,
    effectiveDate: historicalLookup.effectiveDate,
    rateNumerator: historicalLookup.rateNumerator,
    rateDenominator: historicalLookup.rateDenominator,
  };
}

export function evaluateHomeMultiCurrencyValuation(params: {
  readonly accounts: readonly AccountBalanceInput[];
  readonly reportingCurrencyCode: string;
  readonly rates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}): HomeMultiCurrencyValuationSummary {
  const reportingCurrencyCode = normalizeCurrencyCode(params.reportingCurrencyCode);
  const grouped = new Map<string, { liquid: MoneyMinorUnits; cardDue: MoneyMinorUnits }>();

  for (const acc of params.accounts) {
    if (acc.isArchived) continue;
    const ccy = normalizeCurrencyCode(acc.currencyCode);
    const current = grouped.get(ccy) ?? {
      liquid: toMoneyMinorUnits(0),
      cardDue: toMoneyMinorUnits(0),
    };
    if (acc.accountType === 'CREDIT_CARD') {
      current.cardDue = addMinorUnits(current.cardDue, acc.outstandingMinor);
    } else {
      current.liquid = addMinorUnits(current.liquid, acc.currentBalanceMinor);
    }
    grouped.set(ccy, current);
  }

  const buckets: CurrencyValuationBucket[] = [];
  const missingPairs: { from: string; to: string; reason: FxUnavailableReason }[] = [];
  const stalePairs: string[] = [];

  let allConvertible = true;
  let totalLiquid = toMoneyMinorUnits(0);
  let totalCardDue = toMoneyMinorUnits(0);

  const sortedEntries = Array.from(grouped.entries()).sort(([a], [b]) => a.localeCompare(b));
  for (const [currencyCode, sums] of sortedEntries) {
    const netBalanceMinor = subtractMinorUnits(sums.liquid, sums.cardDue);
    const rateLookup = resolveCurrentValuationRate({
      fromCurrencyCode: currencyCode,
      toCurrencyCode: reportingCurrencyCode,
      rates: params.rates,
      referenceNowUtc: params.referenceNowUtc,
    });

    if (!rateLookup.available) {
      allConvertible = false;
      missingPairs.push({
        from: currencyCode,
        to: reportingCurrencyCode,
        reason: rateLookup.reason,
      });
      buckets.push({
        currencyCode,
        liquidAssetsMinor: sums.liquid,
        cardOutstandingMinor: sums.cardDue,
        netBalanceMinor,
        convertedLiquidAssetsMinor: null,
        convertedCardOutstandingMinor: null,
        convertedNetBalanceMinor: null,
        rateLookup,
      });
      continue;
    }

    if (rateLookup.freshness === 'STALE') {
      stalePairs.push(`${currencyCode}/${reportingCurrencyCode}`);
    }

    const liquidConv = convertMinorUnitsWithLookup(sums.liquid, rateLookup);
    const cardConv = convertMinorUnitsWithLookup(sums.cardDue, rateLookup);
    if (!liquidConv.available || !cardConv.available) {
      allConvertible = false;
      buckets.push({
        currencyCode,
        liquidAssetsMinor: sums.liquid,
        cardOutstandingMinor: sums.cardDue,
        netBalanceMinor,
        convertedLiquidAssetsMinor: null,
        convertedCardOutstandingMinor: null,
        convertedNetBalanceMinor: null,
        rateLookup,
      });
      continue;
    }

    const convLiquid = liquidConv.convertedAmountMinor;
    const convCard = cardConv.convertedAmountMinor;
    const convNet = subtractMinorUnits(convLiquid, convCard);
    totalLiquid = addMinorUnits(totalLiquid, convLiquid);
    totalCardDue = addMinorUnits(totalCardDue, convCard);

    buckets.push({
      currencyCode,
      liquidAssetsMinor: sums.liquid,
      cardOutstandingMinor: sums.cardDue,
      netBalanceMinor,
      convertedLiquidAssetsMinor: convLiquid,
      convertedCardOutstandingMinor: convCard,
      convertedNetBalanceMinor: convNet,
      rateLookup,
    });
  }

  // Verify safe BigInt subtraction on consolidated total
  const consolidatedNetBalanceMinor = allConvertible
    ? toMoneyMinorUnits(roundHalfUpBigInt(BigInt(totalLiquid) - BigInt(totalCardDue), 1n))
    : null;

  return {
    reportingCurrencyCode,
    consolidatedAvailable: allConvertible,
    consolidatedLiquidAssetsMinor: allConvertible ? totalLiquid : null,
    consolidatedCardOutstandingMinor: allConvertible ? totalCardDue : null,
    consolidatedNetBalanceMinor,
    hasStaleRates: stalePairs.length > 0,
    stalePairs,
    missingPairs,
    buckets,
  };
}

/**
 * OD-016 / BR-FIN-019 §6: Child expense refund preserves parent's immutable FX rate snapshot
 * without recalculating against current spot rates. Full refunds match convertedReportingMinor
 * identically so net converted expense becomes 0.
 */
export function buildInheritedRefundFxSnapshot(params: {
  readonly parentCurrencyCode: string;
  readonly parentAmountMinor: MoneyMinorUnits;
  readonly parentSnapshot: TransactionFxSnapshotFields;
  readonly refundAmountMinor: MoneyMinorUnits;
  readonly refundDate: LocalDate;
}): TransactionFxSnapshotFields {
  const txCurrency = normalizeCurrencyCode(params.parentCurrencyCode);
  const safeRefund = toPositiveMinorUnits(params.refundAmountMinor);
  const safeParent = toPositiveMinorUnits(params.parentAmountMinor);
  const snap = params.parentSnapshot;

  if (
    snap.reportingCurrencyAtPost &&
    snap.appliedFxNumerator &&
    snap.appliedFxDenominator
  ) {
    const repCurrency = normalizeCurrencyCode(snap.reportingCurrencyAtPost);
    const num = BigInt(snap.appliedFxNumerator);
    const den = BigInt(snap.appliedFxDenominator);

    let convertedReportingMinor: MoneyMinorUnits | null = null;
    if (safeRefund === safeParent && snap.convertedReportingMinor !== null) {
      convertedReportingMinor = snap.convertedReportingMinor;
    } else if (txCurrency === repCurrency) {
      convertedReportingMinor = safeRefund;
    } else {
      const srcDec = getCurrencyMinorUnitsDecimals(txCurrency);
      const dstDec = getCurrencyMinorUnitsDecimals(repCurrency);
      convertedReportingMinor = convertMinorUnitsByRate(safeRefund, srcDec, dstDec, {
        numerator: num,
        denominator: den,
      });
    }

    return {
      appliedFxNumerator: snap.appliedFxNumerator,
      appliedFxDenominator: snap.appliedFxDenominator,
      fxRateScale: snap.fxRateScale,
      fxEffectiveDate: snap.fxEffectiveDate ?? params.refundDate,
      fxRetrievedUtc: snap.fxRetrievedUtc,
      fxSource: snap.fxSource,
      fxProviderName: snap.fxProviderName,
      reportingCurrencyAtPost: repCurrency,
      convertedReportingMinor,
    };
  }

  return {
    appliedFxNumerator: snap.appliedFxNumerator,
    appliedFxDenominator: snap.appliedFxDenominator,
    fxRateScale: snap.fxRateScale,
    fxEffectiveDate: snap.fxEffectiveDate,
    fxRetrievedUtc: snap.fxRetrievedUtc,
    fxSource: snap.fxSource,
    fxProviderName: snap.fxProviderName,
    reportingCurrencyAtPost: snap.reportingCurrencyAtPost,
    convertedReportingMinor: null,
  };
}
