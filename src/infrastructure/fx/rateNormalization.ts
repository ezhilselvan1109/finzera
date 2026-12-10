import { parseLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  normalizeCurrencyCode,
  parseExchangeRateString,
} from '@core/domain/MoneyMinorUnits';
import { ExternalServiceError } from '@core/errors/AppError';

export function assertHttpsEndpointUrl(urlString: string, providerLabel: string): void {
  if (!urlString.trim().toLowerCase().startsWith('https://')) {
    throw new ExternalServiceError(
      `${providerLabel} endpoint must use HTTPS exclusively (refused "${urlString}").`
    );
  }
}

/**
 * Converts a finite positive JSON number or numeric string into a clean fixed-point string
 * capped cleanly at 12 fractional decimals, rejecting non-positive or non-finite values.
 */
export function normalizeProviderNumericRate(
  rawValue: unknown,
  providerLabel: string
): { readonly numerator: bigint; readonly denominator: bigint; readonly scale: number } {
  let text = '';
  if (typeof rawValue === 'number') {
    if (!Number.isFinite(rawValue) || rawValue <= 0) {
      throw new ExternalServiceError(`${providerLabel} returned non-positive/invalid rate.`);
    }
    text = rawValue.toFixed(12).replace(/\.?0+$/, '');
  } else if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
      throw new ExternalServiceError(`${providerLabel} returned malformed numeric rate "${trimmed}".`);
    }
    const parts = trimmed.split('.');
    text =
      parts[1] && parts[1].length > 12
        ? `${parts[0]}.${parts[1].slice(0, 12)}`
        : trimmed;
  } else {
    throw new ExternalServiceError(`${providerLabel} returned unsupported rate value type.`);
  }

  try {
    const parsed = parseExchangeRateString(text);
    const frac = text.split('.')[1] ?? '';
    return {
      numerator: parsed.numerator,
      denominator: parsed.denominator,
      scale: frac.length,
    };
  } catch (err) {
    throw new ExternalServiceError(
      `${providerLabel} rate failed precision validation: ${err instanceof Error ? err.message : 'invalid'}`
    );
  }
}

export function normalizeProviderDate(rawDate: unknown, fallbackDate: LocalDate, providerLabel: string): LocalDate {
  if (typeof rawDate === 'string' && rawDate.trim().length > 0) {
    try {
      return parseLocalDate(rawDate.trim().slice(0, 10));
    } catch {
      throw new ExternalServiceError(`${providerLabel} returned invalid date "${rawDate}".`);
    }
  }
  return fallbackDate;
}

export function normalizeTargetCurrenciesList(
  baseCurrencyCode: string,
  quoteCurrencyCodes: readonly string[]
): { readonly base: string; readonly quotes: string[] } {
  const base = normalizeCurrencyCode(baseCurrencyCode);
  const unique = new Set<string>();
  for (const code of quoteCurrencyCodes) {
    const normalized = normalizeCurrencyCode(code);
    if (normalized !== base) {
      unique.add(normalized);
    }
  }
  return { base, quotes: Array.from(unique).sort() };
}
