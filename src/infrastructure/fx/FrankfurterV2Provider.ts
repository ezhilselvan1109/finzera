import { z } from 'zod';
import { nowUtcIso, todayLocalDate } from '@core/domain/LocalDate';
import { ExternalServiceError } from '@core/errors/AppError';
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

const v2ArrayItemSchema = z.object({
  date: z.string().optional(),
  base: z.string().optional(),
  quote: z.string().min(3),
  rate: z.union([z.number(), z.string()]),
});

const v2ArraySchema = z.array(v2ArrayItemSchema);

const objectRatesSchema = z.object({
  base: z.string().optional(),
  date: z.string().optional(),
  rates: z.record(z.string(), z.union([z.number(), z.string()])),
});

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface FrankfurterV2ProviderConfig {
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: FetchLike;
}

export class FrankfurterV2Provider implements FxRateProviderPort {
  readonly providerId = 'FRANKFURTER_V2' as const;
  readonly providerName = 'Frankfurter v2';
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(config: FrankfurterV2ProviderConfig = {}) {
    this.baseUrl = (config.baseUrl ?? DEFAULT_FX_PROVIDER_ENDPOINTS.frankfurterV2BaseUrl).replace(
      /\/+$/,
      ''
    );
    assertHttpsEndpointUrl(this.baseUrl, this.providerName);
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

    // Strict zero-PII query: ONLY base & quote ISO-4217 currency codes.
    const url = `${this.baseUrl}/rates?base=${encodeURIComponent(base)}&quotes=${encodeURIComponent(quotes.join(','))}`;
    assertHttpsEndpointUrl(url, this.providerName);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    if (request.signal) {
      request.signal.addEventListener('abort', () => controller.abort(), { once: true });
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
      throw new ExternalServiceError(
        `${this.providerName} responded with HTTP ${response.status}.`
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ExternalServiceError(`${this.providerName} returned invalid JSON.`);
    }

    const normalizedItems: NormalizedProviderRateItem[] = [];
    const requestedSet = new Set(quotes);

    const arrParsed = v2ArraySchema.safeParse(payload);
    if (arrParsed.success) {
      for (const row of arrParsed.data) {
        const q = row.quote.trim().toUpperCase();
        if (!requestedSet.has(q)) continue;
        if (row.base && row.base.trim().toUpperCase() !== base) {
          throw new ExternalServiceError(`${this.providerName} base mismatch in response.`);
        }
        const parsedRate = normalizeProviderNumericRate(row.rate, this.providerName);
        normalizedItems.push({
          baseCurrencyCode: base,
          quoteCurrencyCode: q,
          effectiveDate: normalizeProviderDate(row.date, todayDate, this.providerName),
          rateNumerator: parsedRate.numerator,
          rateDenominator: parsedRate.denominator,
          rateScale: parsedRate.scale,
        });
      }
    } else {
      const objParsed = objectRatesSchema.safeParse(payload);
      if (!objParsed.success) {
        throw new ExternalServiceError(`${this.providerName} payload did not match expected schema.`);
      }
      if (objParsed.data.base && objParsed.data.base.trim().toUpperCase() !== base) {
        throw new ExternalServiceError(`${this.providerName} base mismatch in response.`);
      }
      const effDate = normalizeProviderDate(objParsed.data.date, todayDate, this.providerName);
      for (const [k, rawVal] of Object.entries(objParsed.data.rates)) {
        const q = k.trim().toUpperCase();
        if (!requestedSet.has(q)) continue;
        const parsedRate = normalizeProviderNumericRate(rawVal, this.providerName);
        normalizedItems.push({
          baseCurrencyCode: base,
          quoteCurrencyCode: q,
          effectiveDate: effDate,
          rateNumerator: parsedRate.numerator,
          rateDenominator: parsedRate.denominator,
          rateScale: parsedRate.scale,
        });
      }
    }

    const foundSet = new Set(normalizedItems.map((i) => i.quoteCurrencyCode));
    const missingQuotes = quotes.filter((q) => !foundSet.has(q));
    if (missingQuotes.length > 0) {
      throw new ExternalServiceError(
        `${this.providerName} did not supply rate(s) for: ${missingQuotes.join(', ')}.`
      );
    }

    return {
      providerId: this.providerId,
      providerName: this.providerName,
      baseCurrencyCode: base,
      retrievedAtUtc,
      rates: normalizedItems,
    };
  }
}
