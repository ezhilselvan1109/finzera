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

import { initializeAppContainer, resetAppContainerForTests } from '@app/container';
import type { LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import { normalizeSubscriptionMonthlyMinor } from '@features/subscriptions/domain/SubscriptionPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('TSK-1901-01: Subscriptions Lifecycle, BigInt Normalization, FX Summary & Schedule Cascade (OD-P6-04)', () => {
  let conn: SQLiteConnection;

  beforeEach(async () => {
    resetAppContainerForTests();
    useSessionStore.getState().resetSessionState();
    conn = await createNodeSqliteConnection();
  });

  afterEach(async () => {
    await conn.closeAsync();
    resetAppContainerForTests();
  });

  it('normalizes WEEKLY (*52/12) and YEARLY (/12) amounts with deterministic BigInt rounding', () => {
    // 100 weekly -> 100 * 52 / 12 = 433.333... -> 433
    expect(normalizeSubscriptionMonthlyMinor(toMoneyMinorUnits(100), 'WEEKLY')).toBe(433);
    // 1000 yearly -> 1000 / 12 = 83.33 -> 83; 1006 -> 83.83 -> 84
    expect(normalizeSubscriptionMonthlyMinor(toMoneyMinorUnits(1000), 'YEARLY')).toBe(83);
    expect(normalizeSubscriptionMonthlyMinor(toMoneyMinorUnits(1006), 'YEARLY')).toBe(84);
    expect(normalizeSubscriptionMonthlyMinor(toMoneyMinorUnits(49_900), 'MONTHLY')).toBe(49_900);
  });

  it('creates linked schedule, cascades pause/resume/cancel, tracks FX missing safely, and links payment history', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();

    const cats = await container.ledger.categoryUseCases.listCategories();
    const billsCat = cats.find((c) => c.txType === 'EXPENSE')!;
    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(1_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const usdCard = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'US Card',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(0),
      creditLimitMinor: toMoneyMinorUnits(500_000),
      statementDay: 15,
      dueDay: 5,
      iconName: 'creditCard',
      colorHex: '#7C3AED',
    });

    const { subscriptionUseCases, scheduledRepo, processDueSchedulesUseCase } = container.ledger;

    // 1. Yearly subscription in INR (12,000/yr = 1,000/mo) with AUTO_POST schedule
    const prime = await subscriptionUseCases.createSubscription({
      serviceName: 'Prime Annual',
      amountMinor: toMoneyMinorUnits(12_000),
      billingCycle: 'YEARLY',
      accountId: sbi.id,
      categoryId: billsCat.id,
      nextBillingDate: '2026-04-10' as LocalDate,
      executionMode: 'AUTO_POST',
    });
    expect(prime.scheduledTransactionId).not.toBeNull();

    // Auto-post due billing once -> payment history updates without duplicating
    const catchUp = await processDueSchedulesUseCase.runCatchUp({
      referenceDate: '2026-04-10' as LocalDate,
    });
    expect(catchUp.postedCount).toBe(1);

    const primeDetails = await subscriptionUseCases.getSubscriptionDetails(prime.id);
    expect(primeDetails.paymentHistory).toHaveLength(1);

    // 2. Foreign USD subscription ($10/mo = 1,000 cents) -> without FX rate, summary flags fxUnavailable cleanly
    const icloud = await subscriptionUseCases.createSubscription({
      serviceName: 'iCloud+',
      amountMinor: toMoneyMinorUnits(1_000),
      billingCycle: 'MONTHLY',
      accountId: usdCard.id,
      categoryId: billsCat.id,
      nextBillingDate: '2026-04-20' as LocalDate,
    });

    const overviewMissingFx = await subscriptionUseCases.listSubscriptionsOverview();
    expect(overviewMissingFx.summary.fxUnavailable).toBe(true);
    expect(overviewMissingFx.summary.totalMonthlyNormalizedMinor).toBeNull();
    expect(overviewMissingFx.summary.missingFxPairs).toContain('USD/INR');

    // Add USD/INR = 85 -> consolidated monthly = 1,000 + 85,000 = 86,000
    await container.ledger.fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateText: '85',
      effectiveDate: '2026-04-10' as LocalDate,
    });
    const overviewConverted = await subscriptionUseCases.listSubscriptionsOverview();
    expect(overviewConverted.summary.fxUnavailable).toBe(false);
    expect(overviewConverted.summary.totalMonthlyNormalizedMinor).toBe(toMoneyMinorUnits(86_000));
    expect(overviewConverted.summary.totalYearlyProjectedMinor).toBe(
      toMoneyMinorUnits(86_000 * 12)
    );

    // 3. Pause cascades cleanly to linked schedule (OD-P6-04) and excludes paused sub from active burn
    await subscriptionUseCases.pauseSubscription(icloud.id);
    const linkedPaused = await scheduledRepo.getById(icloud.scheduledTransactionId!);
    expect(linkedPaused!.status).toBe('PAUSED');
    const afterPauseOverview = await subscriptionUseCases.listSubscriptionsOverview();
    expect(afterPauseOverview.summary.activeCount).toBe(1);
    expect(afterPauseOverview.summary.totalMonthlyNormalizedMinor).toBe(toMoneyMinorUnits(1_000));

    // Resume cascades ACTIVE back
    await subscriptionUseCases.resumeSubscription(icloud.id);
    expect((await scheduledRepo.getById(icloud.scheduledTransactionId!))!.status).toBe('ACTIVE');

    // 4. Cancel deletes linked schedule cleanly so it cannot generate duplicate future bills
    const cancelled = await subscriptionUseCases.cancelSubscription(icloud.id, 'DELETE_SCHEDULE');
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.scheduledTransactionId).toBeNull();
    expect(await scheduledRepo.getById(icloud.scheduledTransactionId!)).toBeNull();
  });
});
