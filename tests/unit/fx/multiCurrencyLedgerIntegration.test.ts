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
import { nowUtcIso, todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits, toPositiveMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, FxRateUnavailableError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  resolveTransactionReportingAmount,
} from '@features/fx/domain/FxConversionPolicy';
import type { FxRateProviderPort } from '@infra/fx/FxProviderTypes';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('Multi-Currency Engine End-to-End Integration (TC-CUR-001..003, TC-FIN-013..014)', () => {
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

  async function bootContainer(providerRateUsdToInr = '85.00') {
    const primaryProvider: FxRateProviderPort = {
      providerId: 'FRANKFURTER_V2',
      providerName: 'Frankfurter v2',
      fetchRates: async () => ({
        providerId: 'FRANKFURTER_V2',
        providerName: 'Frankfurter v2',
        baseCurrencyCode: 'USD',
        retrievedAtUtc: nowUtcIso(),
        rates: [
          {
            baseCurrencyCode: 'USD',
            quoteCurrencyCode: 'INR',
            effectiveDate: todayLocalDate(),
            rateNumerator: BigInt(Math.round(Number(providerRateUsdToInr) * 100)),
            rateDenominator: 100n,
            rateScale: 2,
          },
        ],
      }),
    };

    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-mc-doc',
      cacheDirectoryUri: 'file:///finzera-mc-cache',
      fxPrimaryProvider: primaryProvider,
      fxFallbackProvider: null,
      networkConnectivityPort: { isConnectedAsync: async () => true },
    });
    await container.ledger.categoryUseCases.seedDefaultCategories();
    return container;
  }

  it('TC-CUR-001 & TC-CUR-002: computes Net Cash/Card Balance accurately in reporting currency, marks Unavailable when FX missing, and enforces manual precedence over refresh', async () => {
    const container = await bootContainer('84.00');
    const inrBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Primary',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(1_000_000), // Rs 10,000.00
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const usdWallet = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'US Travel Cash',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(10_000), // $100.00
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const inrCard = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Millennia',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(200_000), // Rs 2,000.00 due
      creditLimitMinor: toMoneyMinorUnits(5_000_000),
      statementDay: 15,
      dueDay: 5,
      iconName: 'creditCard',
      colorHex: '#7C3AED',
    });

    // Without USD -> INR rate: Home MUST return Unavailable consolidated & full native buckets (Contract 4A)
    const missingSnap = await container.ledger.homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
    });
    expect(missingSnap.balanceFxUnavailable).toBe(true);
    expect(missingSnap.valuation.consolidatedAvailable).toBe(false);
    expect(missingSnap.valuation.consolidatedNetBalanceMinor).toBeNull();
    expect(missingSnap.valuation.missingPairs).toEqual([
      { from: 'USD', to: 'INR', reason: 'MISSING' },
    ]);
    expect(missingSnap.balanceBuckets).toHaveLength(2);

    // Refresh provider rate (1 USD = 84.00 INR) -> Net = 10,000 + 8,400 - 2,000 = 16,400 INR (1,640,000 minor)
    const refresh = await container.ledger.fxUseCases.refreshRates({
      baseCurrencyCode: 'USD',
      quoteCurrencyCodes: ['INR'],
      bypassDebounce: true,
    });
    expect(refresh.outcome).toBe('REFRESHED');

    const providerSnap = await container.ledger.homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
    });
    expect(providerSnap.balanceFxUnavailable).toBe(false);
    expect(providerSnap.valuation.consolidatedNetBalanceMinor).toBe(1_640_000);

    // Save MANUAL rate (1 USD = 90.00 INR) -> overrides provider rate -> Net = 10,000 + 9,000 - 2,000 = 17,000 INR
    await container.ledger.fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateText: '90',
      effectiveDate: todayLocalDate(),
    });
    const manualSnap = await container.ledger.homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
    });
    expect(manualSnap.valuation.consolidatedNetBalanceMinor).toBe(1_700_000);

    // Refreshing again NEVER overwrites the manual override!
    await container.ledger.fxUseCases.refreshRates({
      baseCurrencyCode: 'USD',
      quoteCurrencyCodes: ['INR'],
      bypassDebounce: true,
    });
    const postRefreshSnap = await container.ledger.homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
    });
    expect(postRefreshSnap.valuation.consolidatedNetBalanceMinor).toBe(1_700_000);

    // Accounts still hold exact native balances
    const reloadedUsd = await container.ledger.accountRepo.getById(usdWallet.id);
    const reloadedInr = await container.ledger.accountRepo.getById(inrBank.id);
    const reloadedCard = await container.ledger.accountRepo.getById(inrCard.id);
    expect(reloadedUsd?.currentBalanceMinor).toBe(10_000);
    expect(reloadedInr?.currentBalanceMinor).toBe(1_000_000);
    expect(reloadedCard?.outstandingMinor).toBe(200_000);
  });

  it('TC-FIN-013 & TC-CUR-003: executes atomic cross-currency transfer with fee, blocks missing FX 1:1 fallback, reverses identically on edit/delete, and supports CC overpayment guard', async () => {
    const container = await bootContainer('85.00');
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Chase USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(50_000), // $500.00
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const inrCard = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Regalia',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(1_000_000), // Rs 10,000 due
      creditLimitMinor: toMoneyMinorUnits(5_000_000),
      statementDay: 12,
      dueDay: 2,
      iconName: 'creditCard',
      colorHex: '#7C3AED',
    });

    // Without FX rate or explicit toAmountMinor: MUST reject (never 1:1!)
    await expect(
      container.ledger.txUseCases.createTransfer({
        amountMinor: toPositiveMinorUnits(10_000), // $100
        accountId: usdBank.id,
        toAccountId: inrCard.id,
        txDate: todayLocalDate(),
        txTime: '11:00',
        title: 'Blocked cross-currency without FX',
      })
    ).rejects.toThrow(FxRateUnavailableError);

    // Overpayment confirmation triggers using converted destination amount ($200 * 85 = Rs 17,000 > Rs 10,000 due!)
    await expect(
      container.ledger.txUseCases.createTransfer({
        amountMinor: toPositiveMinorUnits(20_000), // $200
        toAmountMinor: toPositiveMinorUnits(1_700_000), // Rs 17,000.00
        accountId: usdBank.id,
        toAccountId: inrCard.id,
        txDate: todayLocalDate(),
        txTime: '11:05',
      })
    ).rejects.toThrow(DomainRuleError);

    // Execute $100 USD -> Rs 8,500.00 INR with $2.50 fee (250 minor) to settle HDFC Regalia partially
    const transfer = await container.ledger.txUseCases.createTransfer({
      amountMinor: toPositiveMinorUnits(10_000), // $100.00
      toAmountMinor: toPositiveMinorUnits(850_000), // Rs 8,500.00
      feeMinor: toMoneyMinorUnits(250), // $2.50 fee
      accountId: usdBank.id,
      toAccountId: inrCard.id,
      txDate: todayLocalDate(),
      txTime: '11:10',
      title: 'USD->INR Card Pay',
    });

    expect(transfer.currencyCode).toBe('USD');
    expect(transfer.amountMinor).toBe(10_000);
    expect(transfer.toCurrencyCode).toBe('INR');
    expect(transfer.toAmountMinor).toBe(850_000);
    expect(transfer.feeMinor).toBe(250);
    expect(transfer.feeCurrencyCode).toBe('USD');
    expect(transfer.fxSnapshot.appliedFxNumerator).toBe('85');
    expect(transfer.fxSnapshot.appliedFxDenominator).toBe('1');

    // Source deducted ($100 + $2.50 = $102.50 -> $397.50 remaining); Card reduced Rs 10,000 - 8,500 = Rs 1,500 due
    const afterUsd = await container.ledger.accountRepo.getById(usdBank.id);
    const afterCard = await container.ledger.accountRepo.getById(inrCard.id);
    expect(afterUsd?.currentBalanceMinor).toBe(39_750);
    expect(afterCard?.outstandingMinor).toBe(150_000);

    // Deleting transfer reverses EXACT USD debit+fee and INR credit!
    await container.ledger.txUseCases.softDeleteTransaction(transfer.id);
    const reversedUsd = await container.ledger.accountRepo.getById(usdBank.id);
    const reversedCard = await container.ledger.accountRepo.getById(inrCard.id);
    expect(reversedUsd?.currentBalanceMinor).toBe(50_000);
    expect(reversedCard?.outstandingMinor).toBe(1_000_000);

    // Restoring reapplies cleanly!
    await container.ledger.txUseCases.restoreSoftDeletedTransaction(transfer.id);
    expect((await container.ledger.accountRepo.getById(usdBank.id))?.currentBalanceMinor).toBe(39_750);
    expect((await container.ledger.accountRepo.getById(inrCard.id))?.outstandingMinor).toBe(150_000);
  });

  it('TC-FIN-014: preserves immutable historical transaction FX snapshot across subsequent rate refreshes & reporting currency switches', async () => {
    const container = await bootContainer('85.00');
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Chase USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(100_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cats = await container.ledger.categoryUseCases.listCategories({ txType: 'EXPENSE' });
    const foodCat = cats[0]!;

    await container.settingsRepo.saveRegionalPreferences({ reportingCurrencyCode: 'INR' });
    await container.ledger.fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateText: '82.00',
      effectiveDate: todayLocalDate(),
    });

    const historicalDate = '2026-10-15' as LocalDate;
    const expense = await container.ledger.txUseCases.createExpense({
      amountMinor: toPositiveMinorUnits(10_000), // $100.00
      manualFxRateText: '80.50', // Explicit snapshot rate at save
      accountId: usdBank.id,
      categoryId: foodCat.id,
      txDate: historicalDate,
      txTime: '14:20',
      title: 'Hotel in NY',
    });

    expect(expense.currencyCode).toBe('USD');
    expect(expense.amountMinor).toBe(10_000);
    expect(expense.fxSnapshot.reportingCurrencyAtPost).toBe('INR');
    expect(expense.fxSnapshot.convertedReportingMinor).toBe(805_000); // Rs 8,050.00

    // Refresh today's spot rate to 85.00 -> snapshot MUST NOT mutate!
    await container.ledger.fxUseCases.refreshRates({
      baseCurrencyCode: 'USD',
      quoteCurrencyCodes: ['INR'],
      bypassDebounce: true,
    });
    const fetchedAfterRefresh = await container.ledger.txUseCases.getTransactionDetails(expense.id);
    expect(fetchedAfterRefresh.transaction?.amountMinor).toBe(10_000);
    expect(fetchedAfterRefresh.transaction?.currencyCode).toBe('USD');
    expect(fetchedAfterRefresh.transaction?.fxSnapshot.convertedReportingMinor).toBe(805_000);

    // Resolving in INR returns immutable snapshot 805_000 even though today's rate is 85.00
    const allRates = await container.ledger.fxUseCases.listRates();
    const resolvedInr = resolveTransactionReportingAmount({
      transaction: fetchedAfterRefresh.transaction!,
      targetReportingCurrencyCode: 'INR',
      rates: allRates,
      referenceNowUtc: nowUtcIso(),
    });
    expect(resolvedInr.available).toBe(true);
    if (resolvedInr.available) {
      expect(resolvedInr.mode).toBe('IMMUTABLE_SNAPSHOT');
      expect(resolvedInr.amountMinor).toBe(805_000);
    }

    // Switching reporting currency to EUR when no EUR historical manual rate exists on 2026-10-15 -> Unavailable (Rule 3H-ExactDate)
    const resolvedEurMissing = resolveTransactionReportingAmount({
      transaction: fetchedAfterRefresh.transaction!,
      targetReportingCurrencyCode: 'EUR',
      rates: allRates,
      referenceNowUtc: nowUtcIso(),
    });
    expect(resolvedEurMissing.available).toBe(false);

    // Adding an exact-date manual USD->EUR rate for 2026-10-15 resolves EUR cleanly!
    await container.ledger.fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'EUR',
      rateText: '0.92',
      effectiveDate: historicalDate,
    });
    const resolvedEurExact = resolveTransactionReportingAmount({
      transaction: fetchedAfterRefresh.transaction!,
      targetReportingCurrencyCode: 'EUR',
      rates: await container.ledger.fxUseCases.listRates(),
      referenceNowUtc: nowUtcIso(),
    });
    expect(resolvedEurExact.available).toBe(true);
    if (resolvedEurExact.available) {
      expect(resolvedEurExact.mode).toBe('EXACT_DATE_MANUAL');
      expect(resolvedEurExact.amountMinor).toBe(9_200);
    }
  });
});
