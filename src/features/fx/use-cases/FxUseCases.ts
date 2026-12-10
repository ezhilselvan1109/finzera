import * as Network from 'expo-network';
import {
  nowUtcIso,
  parseLocalDate,
  type LocalDate,
} from '@core/domain/LocalDate';
import {
  normalizeCurrencyCode,
  parseExchangeRateString,
} from '@core/domain/MoneyMinorUnits';
import { ValidationError } from '@core/errors/AppError';
import { Logger } from '@core/logging/Logger';
import type {
  ApplicationSettingsRepository,
  FxRefreshMetadata,
} from '@features/settings/repositories/ApplicationSettingsRepository';
import type {
  FxRateProviderPort,
  NetworkConnectivityPort,
  NormalizedProviderRateBatch,
} from '@infra/fx/FxProviderTypes';
import {
  manualFxRateFormSchema,
  resolveCurrentValuationRate,
  type FxRateEntry,
  type FxRateLookupResult,
} from '../domain/FxConversionPolicy';
import type {
  FxRateHistoryRecord,
  FxRateRepository,
  StoredFxRateRecord,
} from '../repositories/FxRateRepository';

export const FX_REFRESH_DEBOUNCE_MS = 30_000;

export class ExpoNetworkConnectivityAdapter implements NetworkConnectivityPort {
  async isConnectedAsync(): Promise<boolean> {
    try {
      const state = await Network.getNetworkStateAsync();
      return Boolean(state.isConnected);
    } catch {
      // Allow fetch to determine actual reachability if native network probe fails cleanly
      return true;
    }
  }
}

export interface SaveManualFxRateInput {
  readonly baseCurrencyCode: string;
  readonly quoteCurrencyCode: string;
  readonly rateText: string;
  readonly effectiveDate: LocalDate;
}

export interface FxRefreshResult {
  readonly outcome: 'REFRESHED' | 'DEBOUNCED' | 'OFFLINE' | 'FAILED';
  readonly metadata: FxRefreshMetadata;
  readonly updatedRatesCount: number;
  readonly providerName: string | null;
  readonly message: string;
}

export class FxUseCases {
  private lastTapTimestampMs = 0;

  constructor(
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly primaryProvider: FxRateProviderPort,
    private readonly fallbackProvider: FxRateProviderPort | null,
    private readonly connectivityPort: NetworkConnectivityPort = new ExpoNetworkConnectivityAdapter(),
    private readonly nowMs: () => number = () => Date.now()
  ) {}

  async listRates(): Promise<FxRateEntry[]> {
    return this.fxRateRepo.listAll();
  }

  async listHistory(params: {
    readonly baseCurrencyCode?: string;
    readonly quoteCurrencyCode?: string;
    readonly limit?: number;
  } = {}): Promise<FxRateHistoryRecord[]> {
    return this.fxRateRepo.listRateHistory(params);
  }

  async getRefreshMetadata(): Promise<FxRefreshMetadata> {
    return this.settingsRepo.loadFxRefreshMetadata();
  }

  async resolveRate(
    fromCurrencyCode: string,
    toCurrencyCode: string
  ): Promise<FxRateLookupResult> {
    const rates = await this.fxRateRepo.listAll();
    return resolveCurrentValuationRate({
      fromCurrencyCode,
      toCurrencyCode,
      rates,
      referenceNowUtc: nowUtcIso(),
    });
  }

  async saveManualRate(input: SaveManualFxRateInput): Promise<StoredFxRateRecord> {
    const parsed = manualFxRateFormSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid manual FX rate input.');
    }

    const baseCurrencyCode = normalizeCurrencyCode(parsed.data.baseCurrencyCode);
    const quoteCurrencyCode = normalizeCurrencyCode(parsed.data.quoteCurrencyCode);
    const effectiveDate = parseLocalDate(parsed.data.effectiveDate);
    const ratio = parseExchangeRateString(parsed.data.rateText);
    const frac = parsed.data.rateText.trim().split('.')[1] ?? '';

    const saved = await this.fxRateRepo.upsertManualRate({
      baseCurrencyCode,
      quoteCurrencyCode,
      effectiveDate,
      rateNumerator: ratio.numerator,
      rateDenominator: ratio.denominator,
      rateScale: frac.length,
      source: 'MANUAL',
      providerName: 'Manual Entry',
      retrievedAtUtc: nowUtcIso(),
    });

    Logger.info('FX', `Saved manual rate ${baseCurrencyCode}/${quoteCurrencyCode}`, {
      effectiveDate,
    });
    return saved;
  }

  async clearManualRate(rateId: string): Promise<void> {
    await this.fxRateRepo.deleteManualRate(rateId);
  }

  /**
   * Contract 1 & 2 user-triggered optional refresh:
   * - Never runs automatically on mount/read/write.
   * - Enforces 30-second client debounce.
   * - Single-provider batch purity: primary OR fallback, never mixed in one batch.
   * - Preserves all existing cached & manual rates on failure.
   */
  async refreshRates(params: {
    readonly baseCurrencyCode: string;
    readonly quoteCurrencyCodes: readonly string[];
    readonly bypassDebounce?: boolean;
  }): Promise<FxRefreshResult> {
    const prevMeta = await this.settingsRepo.loadFxRefreshMetadata();
    const nowEpoch = this.nowMs();
    if (!params.bypassDebounce && nowEpoch - this.lastTapTimestampMs < FX_REFRESH_DEBOUNCE_MS) {
      return {
        outcome: 'DEBOUNCED',
        metadata: prevMeta,
        updatedRatesCount: 0,
        providerName: prevMeta.providerName,
        message: 'Rates refreshed moments ago. Please wait up to 30 seconds before retrying.',
      };
    }

    const base = normalizeCurrencyCode(params.baseCurrencyCode);
    const quotes = Array.from(
      new Set(
        params.quoteCurrencyCodes
          .map((q) => normalizeCurrencyCode(q))
          .filter((q) => q !== base)
      )
    );

    if (quotes.length === 0) {
      return {
        outcome: 'REFRESHED',
        metadata: prevMeta,
        updatedRatesCount: 0,
        providerName: prevMeta.providerName,
        message: 'All accounts use the same currency; no foreign FX rates needed.',
      };
    }

    this.lastTapTimestampMs = nowEpoch;
    const attemptUtc = nowUtcIso();

    const online = await this.connectivityPort.isConnectedAsync();
    if (!online) {
      const offlineMeta: FxRefreshMetadata = {
        ...prevMeta,
        status: 'OFFLINE',
        lastAttemptUtc: attemptUtc,
        lastErrorMessage: 'Device appears offline. Saved manual and cached rates remain intact.',
      };
      await this.settingsRepo.saveFxRefreshMetadata(offlineMeta);
      return {
        outcome: 'OFFLINE',
        metadata: offlineMeta,
        updatedRatesCount: 0,
        providerName: null,
        message: offlineMeta.lastErrorMessage ?? 'Offline',
      };
    }

    let winningBatch: NormalizedProviderRateBatch | null = null;
    let primaryError: Error | null = null;

    try {
      winningBatch = await this.primaryProvider.fetchRates({
        baseCurrencyCode: base,
        quoteCurrencyCodes: quotes,
      });
    } catch (err) {
      primaryError = err instanceof Error ? err : new Error('Primary FX provider failed.');
      Logger.warn('FX', `Primary FX provider failed; checking fallback`, {
        error: primaryError.message,
      });
    }

    if (!winningBatch && this.fallbackProvider) {
      try {
        winningBatch = await this.fallbackProvider.fetchRates({
          baseCurrencyCode: base,
          quoteCurrencyCodes: quotes,
        });
      } catch (fallbackErr) {
        const fbMsg =
          fallbackErr instanceof Error ? fallbackErr.message : 'Fallback FX provider failed.';
        const failMeta: FxRefreshMetadata = {
          ...prevMeta,
          status: 'FAILED',
          lastAttemptUtc: attemptUtc,
          lastErrorMessage: `${primaryError?.message ?? 'Primary failed'} | ${fbMsg}`,
        };
        await this.settingsRepo.saveFxRefreshMetadata(failMeta);
        return {
          outcome: 'FAILED',
          metadata: failMeta,
          updatedRatesCount: 0,
          providerName: null,
          message: 'Unable to refresh FX rates from providers. Existing saved rates preserved.',
        };
      }
    }

    if (!winningBatch) {
      const failMeta: FxRefreshMetadata = {
        ...prevMeta,
        status: 'FAILED',
        lastAttemptUtc: attemptUtc,
        lastErrorMessage: primaryError?.message ?? 'FX provider refresh failed.',
      };
      await this.settingsRepo.saveFxRefreshMetadata(failMeta);
      return {
        outcome: 'FAILED',
        metadata: failMeta,
        updatedRatesCount: 0,
        providerName: null,
        message: 'Unable to refresh FX rates. Existing saved rates preserved.',
      };
    }

    // Store inverted-capable rates directly in base->quote from the single winning provider batch atomically
    const written = await this.fxRateRepo.upsertProviderRatesBatch(
      winningBatch.rates.map((r) => ({
        baseCurrencyCode: r.baseCurrencyCode,
        quoteCurrencyCode: r.quoteCurrencyCode,
        effectiveDate: r.effectiveDate,
        rateNumerator: r.rateNumerator,
        rateDenominator: r.rateDenominator,
        rateScale: r.rateScale,
        source: winningBatch.providerId,
        providerName: winningBatch.providerName,
        retrievedAtUtc: winningBatch.retrievedAtUtc,
      }))
    );

    const successMeta: FxRefreshMetadata = {
      status: 'SUCCESS',
      lastAttemptUtc: attemptUtc,
      lastSuccessUtc: winningBatch.retrievedAtUtc,
      providerId: winningBatch.providerId,
      providerName: winningBatch.providerName,
      lastErrorMessage: null,
    };
    await this.settingsRepo.saveFxRefreshMetadata(successMeta);
    Logger.info('FX', `Refreshed ${written.length} rate(s) via ${winningBatch.providerName}`, {
      baseCurrencyCode: base,
    });

    return {
      outcome: 'REFRESHED',
      metadata: successMeta,
      updatedRatesCount: written.length,
      providerName: winningBatch.providerName,
      message: `Updated ${written.length} rate(s) via ${winningBatch.providerName}.`,
    };
  }
}
