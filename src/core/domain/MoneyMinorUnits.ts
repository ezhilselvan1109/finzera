import { ValidationError } from '../errors/AppError';

/**
 * Branded integer monetary amount stored strictly in minor currency units
 * (e.g., paise/cents for 2-decimal currencies, yen for 0-decimal, fils/dinar for 3-decimal).
 * Enforces pure integer / BigInt arithmetic with zero floating-point drift.
 */
export type MoneyMinorUnits = number & { readonly __brand: 'MoneyMinorUnits' };

const CURRENCY_CODE_RE = /^[A-Z]{3}$/;
const DECIMAL_STRING_RE = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/;
const RATE_STRING_RE = /^(\d+)(?:\.(\d+))?$/;

const ZERO_DECIMAL_CURRENCIES = new Set<string>([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'ISK',
  'JPY',
  'KMF',
  'KRW',
  'PYG',
  'RWF',
  'UGX',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

const THREE_DECIMAL_CURRENCIES = new Set<string>([
  'BHD',
  'IQD',
  'JOD',
  'KWD',
  'LYD',
  'OMR',
  'TND',
]);

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);

export function normalizeCurrencyCode(raw: string): string {
  const code = raw.trim().toUpperCase();
  if (!CURRENCY_CODE_RE.test(code)) {
    throw new ValidationError(`Invalid ISO-4217 currency code: "${raw}".`);
  }
  return code;
}

export function getCurrencyMinorUnitsDecimals(currencyCode: string): number {
  const code = normalizeCurrencyCode(currencyCode);
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return 0;
  }
  if (THREE_DECIMAL_CURRENCIES.has(code)) {
    return 3;
  }
  return 2;
}

export function validateMinorUnitsDecimals(decimals: number): number {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 4) {
    throw new ValidationError(
      `Currency minor-unit decimals must be an integer between 0 and 4 (got ${decimals}).`
    );
  }
  return decimals;
}

export function toMoneyMinorUnits(value: number): MoneyMinorUnits {
  if (!Number.isSafeInteger(value)) {
    throw new ValidationError(
      `Money value must be a safe integer in minor units (got ${value}).`
    );
  }
  return value as MoneyMinorUnits;
}

export function toNonNegativeMinorUnits(value: number): MoneyMinorUnits {
  const minor = toMoneyMinorUnits(value);
  if (minor < 0) {
    throw new ValidationError(`Money value cannot be negative (got ${value}).`);
  }
  return minor;
}

export function toPositiveMinorUnits(value: number): MoneyMinorUnits {
  const minor = toMoneyMinorUnits(value);
  if (minor <= 0) {
    throw new ValidationError(`Money value must be strictly positive (got ${value}).`);
  }
  return minor;
}

export function addMinorUnits(a: MoneyMinorUnits, b: MoneyMinorUnits): MoneyMinorUnits {
  return toMoneyMinorUnits(toMoneyMinorUnits(a) + toMoneyMinorUnits(b));
}

export function subtractMinorUnits(a: MoneyMinorUnits, b: MoneyMinorUnits): MoneyMinorUnits {
  return toMoneyMinorUnits(toMoneyMinorUnits(a) - toMoneyMinorUnits(b));
}

export function sumMinorUnits(values: readonly MoneyMinorUnits[]): MoneyMinorUnits {
  let total = 0n;
  for (const val of values) {
    total += BigInt(toMoneyMinorUnits(val));
  }
  if (total > MAX_SAFE_BIGINT || total < MIN_SAFE_BIGINT) {
    throw new ValidationError('Calculated monetary sum exceeds safe integer precision.');
  }
  return Number(total) as MoneyMinorUnits;
}

export function negateMinorUnits(value: MoneyMinorUnits): MoneyMinorUnits {
  const safe = toMoneyMinorUnits(value);
  return toMoneyMinorUnits(safe === 0 ? 0 : -safe);
}

export function absMinorUnits(value: MoneyMinorUnits): MoneyMinorUnits {
  const safe = toMoneyMinorUnits(value);
  return toMoneyMinorUnits(Math.abs(safe));
}

/**
 * Exact signed integer half-up rounding using BigInt arithmetic so intermediate
 * products (e.g. FX conversions, split percentages, budget ratios, subscription annualization)
 * never overflow IEEE-754 Number.MAX_SAFE_INTEGER or lose fractional half-up precision.
 */
export function roundHalfUpBigInt(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) {
    throw new ValidationError(
      `Denominator must be strictly positive for half-up rounding (got ${denominator.toString()}).`
    );
  }
  if (numerator === 0n) {
    return 0;
  }
  const sign = numerator < 0n ? -1n : 1n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const rounded = sign * ((absNum * 2n + denominator) / (denominator * 2n));
  if (rounded > MAX_SAFE_BIGINT || rounded < MIN_SAFE_BIGINT) {
    throw new ValidationError('Calculated monetary amount exceeds safe integer precision.');
  }
  return Number(rounded);
}

/**
 * Parses a decimal string (e.g. "2450.50", "1,500", "12.345") strictly into integer
 * minor units using BigInt string math without floating-point intermediates.
 */
export function parseMajorAmountToMinorUnits(
  raw: string,
  minorUnitsDecimals = 2,
  allowNegative = false
): MoneyMinorUnits {
  const decimals = validateMinorUnitsDecimals(minorUnitsDecimals);
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) {
    throw new ValidationError('Amount string cannot be empty.');
  }

  const match = DECIMAL_STRING_RE.exec(cleaned);
  if (!match) {
    throw new ValidationError(`Invalid decimal monetary amount: "${raw}".`);
  }

  const signStr = match[1] ?? '';
  const wholePart = match[2] ?? '0';
  const fracPart = match[3] ?? match[4] ?? '';

  if (fracPart.length > decimals) {
    throw new ValidationError(
      `Amount "${raw}" exceeds allowed ${decimals} decimal places.`
    );
  }

  const paddedFrac = fracPart.padEnd(decimals, '0');
  const combinedDigits = `${wholePart}${paddedFrac}`;
  let scaled = BigInt(combinedDigits);
  if (signStr === '-' && scaled !== 0n) {
    if (!allowNegative) {
      throw new ValidationError(`Negative monetary amount is not allowed: "${raw}".`);
    }
    scaled = -scaled;
  }

  if (scaled > MAX_SAFE_BIGINT || scaled < MIN_SAFE_BIGINT) {
    throw new ValidationError(`Amount "${raw}" exceeds safe integer minor-unit precision.`);
  }

  return toMoneyMinorUnits(Number(scaled));
}

export interface RationalRate {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

/**
 * Parses a strictly positive decimal exchange-rate string (e.g. "83.4250", "1")
 * into an exact BigInt fraction (numerator / denominator) with zero float loss.
 */
export function parseExchangeRateString(rateRaw: string): RationalRate {
  const trimmed = rateRaw.trim();
  const match = RATE_STRING_RE.exec(trimmed);
  if (!match) {
    throw new ValidationError(`Invalid exchange rate format: "${rateRaw}".`);
  }
  const intPart = match[1];
  const fracPart = match[2] ?? '';
  if (fracPart.length > 12) {
    throw new ValidationError(`Exchange rate precision exceeds 12 decimals: "${rateRaw}".`);
  }
  const numerator = BigInt(`${intPart}${fracPart}`);
  if (numerator <= 0n) {
    throw new ValidationError(`Exchange rate must be strictly positive (got "${rateRaw}").`);
  }
  const denominator = 10n ** BigInt(fracPart.length);
  return { numerator, denominator };
}

/**
 * Converts integer minor units from a source currency scale to a target currency scale
 * using exact BigInt multiplication and deterministic half-up rounding (`roundHalfUpBigInt`).
 */
export function convertMinorUnitsByRate(
  amountMinor: MoneyMinorUnits,
  sourceDecimals: number,
  targetDecimals: number,
  rate: RationalRate
): MoneyMinorUnits {
  const srcDec = validateMinorUnitsDecimals(sourceDecimals);
  const dstDec = validateMinorUnitsDecimals(targetDecimals);
  if (rate.numerator <= 0n || rate.denominator <= 0n) {
    throw new ValidationError('Exchange rate numerator and denominator must be strictly positive.');
  }

  const srcScale = 10n ** BigInt(srcDec);
  const dstScale = 10n ** BigInt(dstDec);
  const numerator = BigInt(toMoneyMinorUnits(amountMinor)) * rate.numerator * dstScale;
  const denominator = rate.denominator * srcScale;

  return toMoneyMinorUnits(roundHalfUpBigInt(numerator, denominator));
}

export function formatMinorUnits(
  amountMinorUnits: MoneyMinorUnits | number,
  currencyCode = 'INR',
  minorUnitsDecimals?: number
): string {
  const code = normalizeCurrencyCode(currencyCode);
  const decimals = validateMinorUnitsDecimals(
    minorUnitsDecimals ?? getCurrencyMinorUnitsDecimals(code)
  );
  const safeMinor = toMoneyMinorUnits(amountMinorUnits);

  const isNegative = safeMinor < 0;
  const absBig = isNegative ? -BigInt(safeMinor) : BigInt(safeMinor);
  const divisor = 10n ** BigInt(decimals);
  const whole = absBig / divisor;
  const frac = decimals > 0 ? `.${(absBig % divisor).toString().padStart(decimals, '0')}` : '';
  const sign = isNegative ? '-' : '';
  return `${sign}${code} ${whole.toString()}${frac}`;
}
