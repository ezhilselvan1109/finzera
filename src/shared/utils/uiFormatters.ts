import {
  getCurrencyMinorUnitsDecimals,
  normalizeCurrencyCode,
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { parseLocalDate } from '@core/domain/LocalDate';
import { ValidationError } from '@core/errors/AppError';

export type UiStatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export type DateFormatOption = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type TimeFormatOption = '12h' | '24h';
export type NumberGroupingOption = 'INDIAN' | 'WESTERN';
export type DecimalSeparatorOption = '.' | ',';
export type CurrencySymbolPlacement = 'BEFORE' | 'AFTER';

export interface MoneyFormatOptions {
  readonly currencyCode?: string;
  readonly minorUnitsDecimals?: number;
  readonly grouping?: NumberGroupingOption;
  readonly decimalSeparator?: DecimalSeparatorOption;
  readonly symbolPlacement?: CurrencySymbolPlacement;
  readonly showSign?: boolean;
  readonly masked?: boolean;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AED: 'د.إ',
  SGD: 'S$',
  AUD: 'A$',
  CAD: 'C$',
  KWD: 'KD',
  BHD: 'BD',
};

export function getCurrencySymbol(currencyCode: string): string {
  const code = normalizeCurrencyCode(currencyCode);
  return CURRENCY_SYMBOLS[code] ?? `${code} `;
}

function groupDigitsWestern(intStr: string, separator: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

function groupDigitsIndian(intStr: string, separator: string): string {
  if (intStr.length <= 3) {
    return intStr;
  }
  const lastThree = intStr.slice(-3);
  const leading = intStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, separator);
  return `${leading}${separator}${lastThree}`;
}

export const MoneyFormatter = {
  format(
    amountMinorUnits: MoneyMinorUnits | number,
    opts: MoneyFormatOptions = {}
  ): string {
    if (opts.masked) {
      return '••••••';
    }
    const currencyCode = normalizeCurrencyCode(opts.currencyCode ?? 'INR');
    const decimals = opts.minorUnitsDecimals ?? getCurrencyMinorUnitsDecimals(currencyCode);
    const grouping = opts.grouping ?? (currencyCode === 'INR' ? 'INDIAN' : 'WESTERN');
    const decimalSep = opts.decimalSeparator ?? '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    const symbolPlacement = opts.symbolPlacement ?? 'BEFORE';

    const safeMinor = toMoneyMinorUnits(amountMinorUnits);
    const isNegative = safeMinor < 0;
    const absBig = isNegative ? -BigInt(safeMinor) : BigInt(safeMinor);
    const divisor = 10n ** BigInt(decimals);
    const wholeStr = (absBig / divisor).toString();
    const groupedWhole =
      grouping === 'INDIAN'
        ? groupDigitsIndian(wholeStr, thousandsSep)
        : groupDigitsWestern(wholeStr, thousandsSep);
    const fracStr =
      decimals > 0
        ? `${decimalSep}${(absBig % divisor).toString().padStart(decimals, '0')}`
        : '';

    const signPrefix = isNegative ? '-' : opts.showSign && safeMinor > 0 ? '+' : '';
    const symbol = getCurrencySymbol(currencyCode).trimEnd();
    const numberPart = `${groupedWhole}${fracStr}`;

    if (symbolPlacement === 'AFTER') {
      return `${signPrefix}${numberPart} ${symbol}`;
    }
    const spacer = symbol.length > 1 && /^[A-Z]/.test(symbol) ? ' ' : '';
    return `${signPrefix}${symbol}${spacer}${numberPart}`;
  },
};

const TIME_24H_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

export const LocalDateFormatter = {
  formatDate(localDateRaw: string, format: DateFormatOption = 'DD/MM/YYYY'): string {
    const valid = parseLocalDate(localDateRaw);
    const [yyyy, mm, dd] = valid.split('-');
    switch (format) {
      case 'YYYY-MM-DD':
        return valid;
      case 'MM/DD/YYYY':
        return `${mm}/${dd}/${yyyy}`;
      case 'DD/MM/YYYY':
      default:
        return `${dd}/${mm}/${yyyy}`;
    }
  },

  formatTime(time24Raw: string, format: TimeFormatOption = '12h'): string {
    const match = TIME_24H_RE.exec(time24Raw.trim());
    if (!match) {
      throw new ValidationError(`Invalid 24h time string (expected HH:mm[:ss]): ${time24Raw}`);
    }
    const hour = Number(match[1]);
    const minute = match[2];
    if (format === '24h') {
      return `${String(hour).padStart(2, '0')}:${minute}`;
    }
    const period = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${hour12}:${minute} ${period}`;
  },
};
