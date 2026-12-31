jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(false),
  isEnrolledAsync: jest.fn().mockResolvedValue(false),
  authenticateAsync: jest.fn().mockResolvedValue({ success: false }),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));

import { parseUtcIsoTimestamp, todayLocalDate } from '@core/domain/LocalDate';
import { ExternalServiceError } from '@core/errors/AppError';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import { FxUseCases } from '@features/fx/use-cases/FxUseCases';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { CurrencyApiFallbackProvider } from '@infra/fx/CurrencyApiFallbackProvider';
import { FrankfurterV2Provider, type FetchLike } from '@infra/fx/FrankfurterV2Provider';
import type { FxRateProviderPort } from '@infra/fx/FxProviderTypes';
import { NodeSQLiteConnection } from '../../helpers/nodeSqliteConnection';

function makeJsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe('FX Providers & FxUseCases Contracts (Contract 1, 2, 3, TSK-0505-03)', () => {
  it('FrankfurterV2Provider enforces HTTPS, sends zero PII, and normalizes array & object payloads', async () => {
    expect(() => new FrankfurterV2Provider({ baseUrl: 'http://insecure.example.com' })).toThrow(
      /HTTPS/i
    );

    const requestedUrls: string[] = [];
    const arrayFetch: FetchLike = async (url) => {
      requestedUrls.push(url);
      return makeJsonResponse(200, [
        { date: '2026-12-10', base: 'INR', quote: 'USD', rate: 0.011764 },
        { date: '2026-12-10', base: 'INR', quote: 'EUR', rate: '0.01087' },
      ]);
    };

    const primary = new FrankfurterV2Provider({ fetchImpl: arrayFetch });
    const batch = await primary.fetchRates({
      baseCurrencyCode: 'INR',
      quoteCurrencyCodes: ['usd', 'EUR', 'USD'],
    });

    expect(requestedUrls[0]).toBe('https://api.frankfurter.dev/v2/rates?base=INR&quotes=EUR%2CUSD');
    expect(batch.providerId).toBe('FRANKFURTER_V2');
    expect(batch.rates).toHaveLength(2);
    const usdItem = batch.rates.find((r) => r.quoteCurrencyCode === 'USD');
    expect(usdItem?.rateNumerator.toString()).toBe('11764');
    expect(usdItem?.rateDenominator.toString()).toBe('1000000');
    expect(usdItem?.rateScale).toBe(6);

    const objectFetch: FetchLike = async () =>
      makeJsonResponse(200, {
        base: 'INR',
        date: '2026-12-10',
        rates: { USD: 0.012, BHD: 0.0045 },
      });
    const objectBatch = await new FrankfurterV2Provider({ fetchImpl: objectFetch }).fetchRates({
      baseCurrencyCode: 'INR',
      quoteCurrencyCodes: ['USD', 'BHD'],
    });
    expect(objectBatch.rates).toHaveLength(2);

    const missingQuoteFetch: FetchLike = async () =>
      makeJsonResponse(200, { base: 'INR', date: '2026-12-10', rates: { USD: 0.012 } });
    await expect(
      new FrankfurterV2Provider({ fetchImpl: missingQuoteFetch }).fetchRates({
        baseCurrencyCode: 'INR',
        quoteCurrencyCodes: ['USD', 'AED'],
      })
    ).rejects.toThrow(ExternalServiceError);
  });

  it('CurrencyApiFallbackProvider fails over from jsDelivr to pages.dev mirror cleanly and rejects partial/malformed envelopes', async () => {
    expect(
      () =>
        new CurrencyApiFallbackProvider({
          primaryCdnBaseUrl: 'http://cdn.insecure.test',
        })
    ).toThrow(/HTTPS/i);

    const called: string[] = [];
    const failoverFetch: FetchLike = async (url) => {
      called.push(url);
      if (url.includes('jsdelivr')) {
        return makeJsonResponse(503, {});
      }
      return makeJsonResponse(200, {
        date: '2026-12-10',
        inr: { usd: 0.0118, eur: 0.011 },
      });
    };

    const provider = new CurrencyApiFallbackProvider({ fetchImpl: failoverFetch });
    const batch = await provider.fetchRates({
      baseCurrencyCode: 'INR',
      quoteCurrencyCodes: ['USD', 'EUR'],
    });
    expect(called).toHaveLength(2);
    expect(called[0]).toContain('jsdelivr');
    expect(called[1]).toContain('pages.dev');
    expect(batch.providerId).toBe('CURRENCY_API');
    expect(batch.rates).toHaveLength(2);

    const invalidFetch: FetchLike = async () => makeJsonResponse(200, { date: '2026-12-10' });
    await expect(
      new CurrencyApiFallbackProvider({ fetchImpl: invalidFetch }).fetchRates({
        baseCurrencyCode: 'INR',
        quoteCurrencyCodes: ['USD'],
      })
    ).rejects.toThrow(ExternalServiceError);
  });

  it('FxUseCases enforces 30s debounce, primary->fallback single-provider purity, manual precedence protection & cache preservation on offline/failure', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      const runner = new MigrationRunner(db, txManager, DATABASE_MIGRATIONS);
      await runner.runPendingMigrations();

      const fxRepo = new FxRateRepository(db, txManager);
      const settingsRepo = new ApplicationSettingsRepository(db, txManager);

      let fakeClock = 1_000_000;
      let online = true;
      let primaryShouldFail = true;
      let fallbackShouldFail = false;
      const testRetrievedAtUtc = parseUtcIsoTimestamp(new Date().toISOString());

      const primaryPort: FxRateProviderPort = {
        providerId: 'FRANKFURTER_V2',
        providerName: 'Frankfurter v2',
        fetchRates: async ({ baseCurrencyCode, quoteCurrencyCodes }) => {
          if (primaryShouldFail) {
            throw new ExternalServiceError('Frankfurter rate limited');
          }
          return {
            providerId: 'FRANKFURTER_V2',
            providerName: 'Frankfurter v2',
            baseCurrencyCode,
            retrievedAtUtc: testRetrievedAtUtc,
            rates: quoteCurrencyCodes.map((q) => ({
              baseCurrencyCode,
              quoteCurrencyCode: q,
              effectiveDate: todayLocalDate(),
              rateNumerator: 85n,
              rateDenominator: 1n,
              rateScale: 0,
            })),
          };
        },
      };

      const fallbackPort: FxRateProviderPort = {
        providerId: 'CURRENCY_API',
        providerName: '@fawazahmed0/currency-api',
        fetchRates: async ({ baseCurrencyCode, quoteCurrencyCodes }) => {
          if (fallbackShouldFail) {
            throw new ExternalServiceError('CDN unreachable');
          }
          return {
            providerId: 'CURRENCY_API',
            providerName: '@fawazahmed0/currency-api',
            baseCurrencyCode,
            retrievedAtUtc: testRetrievedAtUtc,
            rates: quoteCurrencyCodes.map((q) => ({
              baseCurrencyCode,
              quoteCurrencyCode: q,
              effectiveDate: todayLocalDate(),
              rateNumerator: 845n,
              rateDenominator: 10n,
              rateScale: 1,
            })),
          };
        },
      };

      const fxUseCases = new FxUseCases(
        fxRepo,
        settingsRepo,
        primaryPort,
        fallbackPort,
        { isConnectedAsync: async () => online },
        () => fakeClock
      );

      // 1. Save a MANUAL override for USD -> INR = 90
      await fxUseCases.saveManualRate({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'INR',
        rateText: '90',
        effectiveDate: todayLocalDate(),
      });

      // 2. Refresh when primary fails -> cleanly falls back to CURRENCY_API single batch
      const firstRes = await fxUseCases.refreshRates({
        baseCurrencyCode: 'USD',
        quoteCurrencyCodes: ['INR', 'EUR'],
      });
      expect(firstRes.outcome).toBe('REFRESHED');
      expect(firstRes.providerName).toBe('@fawazahmed0/currency-api');
      expect(firstRes.updatedRatesCount).toBe(2);

      // MANUAL USD->INR (90) MUST NOT be overwritten by provider refresh (84.5)!
      const resolvedUsdInr = await fxUseCases.resolveRate('USD', 'INR');
      expect(resolvedUsdInr.available).toBe(true);
      if (resolvedUsdInr.available) {
        expect(resolvedUsdInr.rateType).toBe('MANUAL');
        expect(resolvedUsdInr.rateNumerator / resolvedUsdInr.rateDenominator).toBe(90n);
      }

      // 3. Immediate retry within 30s -> DEBOUNCED
      fakeClock += 10_000;
      const debounced = await fxUseCases.refreshRates({
        baseCurrencyCode: 'USD',
        quoteCurrencyCodes: ['INR'],
      });
      expect(debounced.outcome).toBe('DEBOUNCED');

      // 4. Advance past 30s and simulate OFFLINE -> OFFLINE, cache preserved
      fakeClock += 35_000;
      online = false;
      const offlineRes = await fxUseCases.refreshRates({
        baseCurrencyCode: 'USD',
        quoteCurrencyCodes: ['INR'],
      });
      expect(offlineRes.outcome).toBe('OFFLINE');
      expect((await fxUseCases.listRates()).length).toBeGreaterThanOrEqual(3);

      // 5. Back online, both providers fail -> FAILED, cache & metadata preserved safely
      fakeClock += 35_000;
      online = true;
      primaryShouldFail = true;
      fallbackShouldFail = true;
      const failRes = await fxUseCases.refreshRates({
        baseCurrencyCode: 'USD',
        quoteCurrencyCodes: ['INR'],
      });
      expect(failRes.outcome).toBe('FAILED');
      expect(failRes.metadata.lastSuccessUtc).toBe(testRetrievedAtUtc);
      expect((await fxUseCases.resolveRate('USD', 'EUR')).available).toBe(true);
    } finally {
      await db.closeAsync();
    }
  });
});
