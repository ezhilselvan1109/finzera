import type { LocalDate, UtcIsoTimestamp } from '@core/domain/LocalDate';

export type FxProviderId = 'FRANKFURTER_V2' | 'CURRENCY_API';

export interface NormalizedProviderRateItem {
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCode: string;
  readonly effectiveDate: LocalDate;
  readonly rateNumerator: bigint;
  readonly rateDenominator: bigint;
  readonly rateScale: number;
}

export interface NormalizedProviderRateBatch {
  readonly providerId: FxProviderId;
  readonly providerName: string;
  readonly baseCurrencyCode: string;
  readonly retrievedAtUtc: UtcIsoTimestamp;
  readonly rates: readonly NormalizedProviderRateItem[];
}

export interface FetchRatesRequest {
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCodes: readonly string[];
  readonly signal?: AbortSignal;
}

export interface FxRateProviderPort {
  readonly providerId: FxProviderId;
  readonly providerName: string;
  fetchRates(request: FetchRatesRequest): Promise<NormalizedProviderRateBatch>;
}

export interface NetworkConnectivityPort {
  isConnectedAsync(): Promise<boolean>;
}

export const DEFAULT_FX_PROVIDER_ENDPOINTS = {
  frankfurterV2BaseUrl: 'https://api.frankfurter.dev/v2',
  currencyApiPrimaryCdnBaseUrl:
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies',
  currencyApiFallbackCdnBaseUrl: 'https://latest.currency-api.pages.dev/v1/currencies',
} as const;
