import {
  absMinorUnits,
  addMinorUnits,
  convertMinorUnitsByRate,
  formatMinorUnits,
  getCurrencyMinorUnitsDecimals,
  negateMinorUnits,
  normalizeCurrencyCode,
  parseExchangeRateString,
  parseMajorAmountToMinorUnits,
  roundHalfUpBigInt,
  subtractMinorUnits,
  sumMinorUnits,
  toMoneyMinorUnits,
  toNonNegativeMinorUnits,
  toPositiveMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';

describe('MoneyMinorUnits (TC-FIN-001, TC-CUR-004)', () => {
  describe('integer validation constructors', () => {
    it('accepts safe integers including 0 and negative values', () => {
      expect(toMoneyMinorUnits(0)).toBe(0);
      expect(toMoneyMinorUnits(245050)).toBe(245050);
      expect(toMoneyMinorUnits(-1500)).toBe(-1500);
      expect(toNonNegativeMinorUnits(0)).toBe(0);
      expect(toPositiveMinorUnits(1)).toBe(1);
    });

    it('rejects floats, NaN, Infinity, unsafe integers, and invalid signs', () => {
      expect(() => toMoneyMinorUnits(10.5)).toThrow(ValidationError);
      expect(() => toMoneyMinorUnits(Number.NaN)).toThrow(ValidationError);
      expect(() => toMoneyMinorUnits(Number.POSITIVE_INFINITY)).toThrow(ValidationError);
      expect(() => toMoneyMinorUnits(Number.MAX_SAFE_INTEGER + 1)).toThrow(ValidationError);
      expect(() => toNonNegativeMinorUnits(-1)).toThrow(ValidationError);
      expect(() => toPositiveMinorUnits(0)).toThrow(ValidationError);
      expect(() => toPositiveMinorUnits(-50)).toThrow(ValidationError);
    });
  });

  describe('arithmetic operations and overflow boundaries', () => {
    it('adds, subtracts, sums, negates, and computes abs cleanly', () => {
      const a = toMoneyMinorUnits(125050);
      const b = toMoneyMinorUnits(24950);
      expect(addMinorUnits(a, b)).toBe(150000);
      expect(subtractMinorUnits(a, b)).toBe(100100);
      expect(sumMinorUnits([a, b, toMoneyMinorUnits(-5000)])).toBe(145000);
      expect(negateMinorUnits(toMoneyMinorUnits(0))).toBe(0);
      expect(negateMinorUnits(a)).toBe(-125050);
      expect(absMinorUnits(toMoneyMinorUnits(-125050))).toBe(125050);
    });

    it('rejects sum overflow past MAX_SAFE_INTEGER', () => {
      const big = toMoneyMinorUnits(Number.MAX_SAFE_INTEGER);
      const one = toMoneyMinorUnits(1);
      expect(() => addMinorUnits(big, one)).toThrow(ValidationError);
      expect(() => sumMinorUnits([big, one])).toThrow(ValidationError);
    });
  });

  describe('roundHalfUpBigInt', () => {
    it('performs deterministic symmetric half-up rounding without float drift', () => {
      expect(roundHalfUpBigInt(0n, 10n)).toBe(0);
      expect(roundHalfUpBigInt(1n, 2n)).toBe(1);
      expect(roundHalfUpBigInt(-1n, 2n)).toBe(-1);
      expect(roundHalfUpBigInt(5n, 2n)).toBe(3);
      expect(roundHalfUpBigInt(-5n, 2n)).toBe(-3);
      expect(roundHalfUpBigInt(1n, 3n)).toBe(0);
      expect(roundHalfUpBigInt(2n, 3n)).toBe(1);
      expect(roundHalfUpBigInt(10000n * 3333n, 10000n)).toBe(3333);
    });

    it('handles large intermediate BigInt products safely before final safe-integer output', () => {
      const largeNum = 10_000_000_000_000n * 83425000n;
      const denom = 1_000_000_000n;
      expect(roundHalfUpBigInt(largeNum, denom)).toBe(834_250_000_000);
    });

    it('throws ValidationError on non-positive denominator or result overflow', () => {
      expect(() => roundHalfUpBigInt(10n, 0n)).toThrow(ValidationError);
      expect(() => roundHalfUpBigInt(10n, -5n)).toThrow(ValidationError);
      expect(() =>
        roundHalfUpBigInt(BigInt(Number.MAX_SAFE_INTEGER) + 1n, 1n)
      ).toThrow(ValidationError);
      expect(() =>
        roundHalfUpBigInt(BigInt(Number.MIN_SAFE_INTEGER) - 1n, 1n)
      ).toThrow(ValidationError);
    });
  });

  describe('multi-decimal currency parsing, formatting, and FX conversion', () => {
    it('identifies ISO-4217 currency precision for 0, 2, and 3 decimal currencies', () => {
      expect(normalizeCurrencyCode(' inr ')).toBe('INR');
      expect(getCurrencyMinorUnitsDecimals('JPY')).toBe(0);
      expect(getCurrencyMinorUnitsDecimals('INR')).toBe(2);
      expect(getCurrencyMinorUnitsDecimals('USD')).toBe(2);
      expect(getCurrencyMinorUnitsDecimals('KWD')).toBe(3);
      expect(getCurrencyMinorUnitsDecimals('BHD')).toBe(3);
      expect(() => normalizeCurrencyCode('US')).toThrow(ValidationError);
      expect(() => normalizeCurrencyCode('US1')).toThrow(ValidationError);
    });

    it('parses decimal amount strings accurately including classic float trap 19.99 and 2450.50', () => {
      expect(parseMajorAmountToMinorUnits('2450.50', 2)).toBe(245050);
      expect(parseMajorAmountToMinorUnits('19.99', 2)).toBe(1999);
      expect(parseMajorAmountToMinorUnits('1,25,000.5', 2)).toBe(12500050);
      expect(parseMajorAmountToMinorUnits('.5', 2)).toBe(50);
      expect(parseMajorAmountToMinorUnits('1500', 0)).toBe(1500);
      expect(parseMajorAmountToMinorUnits('12.345', 3)).toBe(12345);
      expect(parseMajorAmountToMinorUnits('-0.00', 2, false)).toBe(0);
      expect(parseMajorAmountToMinorUnits('-42.10', 2, true)).toBe(-4210);
    });

    it('rejects excess decimals, empty/non-numeric strings, and disallowed negatives', () => {
      expect(() => parseMajorAmountToMinorUnits('', 2)).toThrow(ValidationError);
      expect(() => parseMajorAmountToMinorUnits('10.999', 2)).toThrow(ValidationError);
      expect(() => parseMajorAmountToMinorUnits('10.5', 0)).toThrow(ValidationError);
      expect(() => parseMajorAmountToMinorUnits('1e5', 2)).toThrow(ValidationError);
      expect(() => parseMajorAmountToMinorUnits('abc', 2)).toThrow(ValidationError);
      expect(() => parseMajorAmountToMinorUnits('-10.00', 2, false)).toThrow(ValidationError);
    });

    it('converts across 0-, 2-, and 3-decimal currencies using BigInt half-up rounding', () => {
      const usdToInr = parseExchangeRateString('83.50');
      expect(
        convertMinorUnitsByRate(toMoneyMinorUnits(10000), 2, 2, usdToInr)
      ).toBe(835000);

      const jpyToInr = parseExchangeRateString('0.555');
      expect(
        convertMinorUnitsByRate(toMoneyMinorUnits(100), 0, 2, jpyToInr)
      ).toBe(5550);

      const kwdToUsd = parseExchangeRateString('3.25');
      expect(
        convertMinorUnitsByRate(toMoneyMinorUnits(1000), 3, 2, kwdToUsd)
      ).toBe(325);

      const usdToJpy = parseExchangeRateString('150.005');
      // 10.00 USD * 150.005 = 1500.05 JPY -> half-up to 1500
      expect(
        convertMinorUnitsByRate(toMoneyMinorUnits(1000), 2, 0, usdToJpy)
      ).toBe(1500);
      // 1.00 USD * 150.5 = 150.5 -> half-up to 151
      expect(
        convertMinorUnitsByRate(toMoneyMinorUnits(100), 2, 0, parseExchangeRateString('150.5'))
      ).toBe(151);
    });

    it('rejects invalid exchange rate inputs', () => {
      expect(() => parseExchangeRateString('0')).toThrow(ValidationError);
      expect(() => parseExchangeRateString('0.000')).toThrow(ValidationError);
      expect(() => parseExchangeRateString('-1.2')).toThrow(ValidationError);
      expect(() => parseExchangeRateString('abc')).toThrow(ValidationError);
      expect(() =>
        convertMinorUnitsByRate(toMoneyMinorUnits(100), 2, 2, { numerator: 0n, denominator: 1n })
      ).toThrow(ValidationError);
    });

    it('formats minor units deterministically across 0, 2, and 3 decimals', () => {
      expect(formatMinorUnits(toMoneyMinorUnits(245050), 'INR')).toBe('INR 2450.50');
      expect(formatMinorUnits(toMoneyMinorUnits(-505), 'USD')).toBe('-USD 5.05');
      expect(formatMinorUnits(toMoneyMinorUnits(1500), 'JPY')).toBe('JPY 1500');
      expect(formatMinorUnits(toMoneyMinorUnits(12345), 'KWD')).toBe('KWD 12.345');
    });
  });
});
