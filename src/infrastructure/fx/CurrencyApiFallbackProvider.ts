import { z } from 'zod';
import { nowUtcIso, todayLocalDate } from '@core/domain/LocalDate';
import { ExternalServiceError } from '@core/errors/AppError';
import type { FetchLike } from './FrankfurterV2Provider';
import {
  DEFAULT_FX_PROVIDER_ENDPOINTS,
  type FetchRatesRequest,
  type FxRateProviderPort,
  type NormalizedProviderRateBatch,
  type NormalizedProviderRateItem,
} from './FxProviderTypes';
import {
  assertHttpsEndpointUrl,
  normalizeProviderDate,
  normalizeProviderNumericRate,
  normalizeTargetCurrenciesList,
} from './rateNormalization';

const currencyApiEnvelopeSchema = z
  .object({
    date: z.string(),
  })
  .catchall(z.unknown());

export interface CurrencyApiFallbackProviderConfig {
  readonly primaryCdnBaseUrl?: string;
  readonly fallbackCdnBaseUrl?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: FetchLike;
}

export class CurrencyApiFallbackProvider implements FxRateProviderPort {
  readonly providerId = 'CURRENCY_API' as const;
  readonly providerName = '@fawazahmed0/currency-api';
  private readonly primaryCdnBaseUrl: string;
  private readonly fallbackCdnBaseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(config: CurrencyApiFallbackProviderConfig = {}) {
    this.primaryCdnBaseUrl = (
      config.primaryCdnBaseUrl ?? DEFAULT_FX_PROVIDER_ENDPOINTS.currencyApiPrimaryCdnBaseUrl
    ).replace(/\/+$/, '');
    this.fallbackCdnBaseUrl = (
      config.fallbackCdnBaseUrl ?? DEFAULT_FX_PROVIDER_ENDPOINTS.currencyApiFallbackCdnBaseUrl
    ).replace(/\/+$/, '');
    assertHttpsEndpointUrl(this.primaryCdnBaseUrl, this.providerName);
    assertHttpsEndpointUrl(this.fallbackCdnBaseUrl, this.providerName);
    this.timeoutMs = config.timeoutMs ?? 8000;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async fetchRates(request: FetchRatesRequest): Promise<NormalizedProviderRateBatch> {
    const { base, quotes } = normalizeTargetCurrenciesList(
      request.baseCurrencyCode,
      request.quoteCurrencyCodes
    );
    const retrievedAtUtc = nowUtcIso();
    const todayDate = todayLocalDate();

    if (quotes.length === 0) {
      return {
        providerId: this.providerId,
        providerName: this.providerName,
        baseCurrencyCode: base,
        retrievedAtUtc,
        rates: [],
      };
    }

    const baseLower = base.toLowerCase();
    const candidateUrls = [
      `${this.primaryCdnBaseUrl}/${encodeURIComponent(baseLower)}.min.json`,
      `${this.fallbackCdnBaseUrl}/${encodeURIComponent(baseLower)}.min.json`,
    ];

    let lastErr: Error | null = null;
    for (const url of candidateUrls) {
      try {
        assertHttpsEndpointUrl(url, this.providerName);
        const batch = await this.fetchSingleUrl(
          url,
          base,
          baseLower,
          quotes,
          todayDate,
          retrievedAtUtc,
          request.signal
        );
        return batch;
      } catch (err) {
        lastErr = err instanceof Error ? err : new ExternalServiceError('Currency API CDN error');
      }
    }

    throw new ExternalServiceError(
      lastErr?.message ?? `${this.providerName} unavailable on both CDN mirrors.`
    );
  }

  private async fetchSingleUrl(
    url: string,
    base: string,
    baseLower: string,
    quotes: readonly string[],
    todayDate: ReturnType<typeof todayLocalDate>,
    retrievedAtUtc: ReturnType<typeof nowUtcIso>,
    signal?: AbortSignal
  ): Promise<NormalizedProviderRateBatch> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    if (signal) {
      signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (err) {
      throw new ExternalServiceError(
        `${this.providerName} request failed: ${err instanceof Error ? err.message : 'network error'}`
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new ExternalServiceError(`${this.providerName} HTTP ${response.status}`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ExternalServiceError(`${this.providerName} returned invalid JSON.`);
    }

    const parsedEnvelope = currencyApiEnvelopeSchema.safeParse(payload);
    if (!parsedEnvelope.success) {
      throw new ExternalServiceError(`${this.providerName} envelope missing date.`);
    }

    const effectiveDate = normalizeProviderDate(
      parsedEnvelope.data.date,
      todayDate,
      this.providerName
    );
    const rateMapRaw = parsedEnvelope.data[baseLower];
    if (!rateMapRaw || typeof rateMapRaw !== 'object' || Array.isArray(rateMapRaw)) {
      throw new ExternalServiceError(
        `${this.providerName} missing base map "${baseLower}" in payload.`
      );
    }
    const rateRecord = rateMapRaw as Record<string, unknown>;

    const items: NormalizedProviderRateItem[] = [];
    for (const q of quotes) {
      const qLower = q.toLowerCase();
      if (!(qLower in rateRecord)) {
        throw new ExternalServiceError(`${this.providerName} missing rate for ${base}->${q}.`);
      }
      const parsed = normalizeProviderNumericRate(rateRecord[qLower], this.providerName);
      items.push({
        baseCurrencyCode: base,
        quoteCurrencyCode: q,
        effectiveDate,
        rateNumerator: parsed.numerator,
        rateDenominator: parsed.denominator,
        rateScale: parsed.scale,
      });
    }

    return {
      providerId: this.providerId,
      providerName: this.providerName,
      baseCurrencyCode: base,
      retrievedAtUtc,
      rates: items,
    };
  }
}
