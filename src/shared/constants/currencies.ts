import { getCurrencyMinorUnitsDecimals } from '@core/domain/MoneyMinorUnits';
import { getCurrencySymbol } from '@shared/utils/uiFormatters';

export interface CurrencyCatalogItem {
  readonly code: string;
  readonly name: string;
  readonly symbol: string;
  readonly minorUnits: number;
}

const RAW_CURRENCIES: ReadonlyArray<{ readonly code: string; readonly name: string }> = [
  { code: 'INR', name: 'Indian Rupee' },
  { code: 'USD', name: 'US Dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' },
  { code: 'AED', name: 'UAE Dirham' },
  { code: 'SGD', name: 'Singapore Dollar' },
  { code: 'JPY', name: 'Japanese Yen' },
  { code: 'KWD', name: 'Kuwaiti Dinar' },
  { code: 'AUD', name: 'Australian Dollar' },
  { code: 'CAD', name: 'Canadian Dollar' },
  { code: 'CHF', name: 'Swiss Franc' },
  { code: 'CNY', name: 'Chinese Yuan' },
  { code: 'HKD', name: 'Hong Kong Dollar' },
  { code: 'MYR', name: 'Malaysian Ringgit' },
  { code: 'SAR', name: 'Saudi Riyal' },
  { code: 'QAR', name: 'Qatari Riyal' },
  { code: 'BHD', name: 'Bahraini Dinar' },
  { code: 'OMR', name: 'Omani Rial' },
  { code: 'KRW', name: 'South Korean Won' },
  { code: 'THB', name: 'Thai Baht' },
];

export const SUPPORTED_CURRENCIES: ReadonlyArray<CurrencyCatalogItem> = RAW_CURRENCIES.map((item) => ({
  code: item.code,
  name: item.name,
  symbol: getCurrencySymbol(item.code).trim(),
  minorUnits: getCurrencyMinorUnitsDecimals(item.code),
}));

export function getCurrencyCatalogItem(code: string): CurrencyCatalogItem | undefined {
  const upper = code.trim().toUpperCase();
  return SUPPORTED_CURRENCIES.find((c) => c.code === upper);
}
