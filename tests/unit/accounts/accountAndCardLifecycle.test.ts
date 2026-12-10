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
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  accountFormSchema,
  buildPayNowTransferPrefill,
  computeAccountsOverviewSummary,
  computeAvailableCreditMinor,
  computeCreditUtilizationPercent,
  isCreditCardOverLimit,
} from '@features/accounts/domain/AccountPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('Accounts & Credit Cards Lifecycle (TC-ACC-001, TC-ACC-002, TC-FIN-003, TC-FIN-010)', () => {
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

  it('computes exact integer credit card formulas, Pay Now prefill, and multi-currency separation (TC-ACC-002, TC-FIN-003)', () => {
    expect(computeAvailableCreditMinor(10_000_000, 1_250_000)).toBe(8_750_000);
    expect(computeAvailableCreditMinor(10_000_000, 12_500_000)).toBe(0);
    expect(computeCreditUtilizationPercent(10_000_000, 2_500_000)).toBe(25);
    expect(computeCreditUtilizationPercent(300, 100)).toBe(33);
    expect(computeCreditUtilizationPercent(200, 101)).toBe(51);
    expect(isCreditCardOverLimit(10_000_000, 10_000_001)).toBe(true);

    expect(
      accountFormSchema.safeParse({
        accountType: 'CREDIT_CARD',
        name: 'Axis Atlas',
        currencyCode: 'INR',
        openingAmountInput: '-10',
        creditLimitInput: '50000',
        statementDayInput: '12',
        dueDayInput: '2',
        institutionName: 'Axis Bank',
        last4Digits: '1234',
        iconName: 'card',
        colorHex: '#6D28D9',
      }).success
    ).toBe(false);

    expect(
      accountFormSchema.safeParse({
        accountType: 'CREDIT_CARD',
        name: 'Axis Atlas',
        currencyCode: 'INR',
        openingAmountInput: '0',
        creditLimitInput: '50000',
        statementDayInput: '35',
        dueDayInput: '2',
        institutionName: '',
        last4Digits: '12',
        iconName: 'card',
        colorHex: '#6D28D9',
      }).success
    ).toBe(false);
  });

  it('supports Bank & Wallet CRUD, unique active names, credit cards, Pay Now prefill, and safe archive (TC-ACC-001, TC-ACC-002)', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: '',
      cacheDirectoryUri: '',
    });

    const bank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Savings',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(8_500_000),
      institutionName: 'State Bank of India',
      last4Digits: '4321',
      iconName: 'bank',
      colorHex: '#1D4ED8',
    });
    expect(bank.currentBalanceMinor).toBe(8_500_000);

    await expect(
      container.ledger.accountUseCases.createAccount({
        accountType: 'WALLET',
        name: '  sbi savings ',
        currencyCode: 'INR',
        openingMinor: toMoneyMinorUnits(50000),
        iconName: 'wallet',
        colorHex: '#047857',
      })
    ).rejects.toThrow(/already exists/i);

    const card = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Regalia',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(1_500_000),
      creditLimitMinor: toMoneyMinorUnits(10_000_000),
      statementDay: 15,
      dueDay: 5,
      institutionName: 'HDFC Bank',
      last4Digits: '9988',
      iconName: 'card',
      colorHex: '#6D28D9',
    });
    expect(card.currentBalanceMinor).toBe(0);
    expect(card.outstandingMinor).toBe(1_500_000);
    expect(computeAvailableCreditMinor(card.creditLimitMinor, card.outstandingMinor)).toBe(8_500_000);

    const prefill = buildPayNowTransferPrefill(card);
    expect(prefill).toEqual({
      initialType: 'TRANSFER',
      presetToAccountId: card.id,
      presetAmountMinor: 1_500_000,
      currencyCode: 'INR',
    });

    const overview = await container.ledger.accountUseCases.getOverview();
    expect(overview.summary.singleCurrencySubtotal?.netCashCardMinor).toBe(7_000_000);

    // Add USD wallet -> unlike currencies remain separated (BR-FIN-019)
    await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Travel USD Cash',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(20_000),
      iconName: 'wallet',
      colorHex: '#047857',
    });
    const multiSummary = computeAccountsOverviewSummary(
      await container.ledger.accountUseCases.listAccounts({ includeArchived: true })
    );
    expect(multiSummary.hasMultipleCurrencies).toBe(true);
    expect(multiSummary.byCurrency).toHaveLength(2);

    // Reference account in historical transaction -> currency locked, hard delete blocked, archive preserves tx
    const cat = await container.ledger.categoryUseCases.createCategory({
      name: 'Travel Spend',
      txType: 'EXPENSE',
      parentId: null,
      iconName: 'globe',
      colorHex: '#0F766E',
    });
    const now = '2026-12-09T11:00:00.000Z';
    await conn.runAsync(
      `INSERT INTO transactions (id, tx_type, amount_minor, currency_code, account_id, category_id, tx_date, tx_time, created_at_utc, updated_at_utc)
       VALUES ('tx_acc_ref_1', 'EXPENSE', 12000, 'INR', ?, ?, '2026-12-02', '12:00', ?, ?);`,
      [bank.id, cat.id, now, now]
    );

    await expect(
      container.ledger.accountUseCases.updateAccount(bank.id, {
        accountType: 'BANK',
        name: 'SBI Savings',
        currencyCode: 'USD',
        openingMinor: toMoneyMinorUnits(8_500_000),
        iconName: 'bank',
        colorHex: '#1D4ED8',
      })
    ).rejects.toThrow(/cannot be changed after financial transactions exist/i);

    await expect(container.ledger.accountUseCases.deleteUnusedAccount(bank.id)).rejects.toThrow(
      /historical financial records/i
    );

    await container.ledger.accountUseCases.archiveAccount(bank.id);
    const activePickers = await container.ledger.accountUseCases.listActivePickerAccounts();
    expect(activePickers.some((a) => a.id === bank.id)).toBe(false);

    const txStillValid = await conn.getFirstAsync<{ id: string; acc_name: string }>(
      `SELECT t.id, a.name AS acc_name FROM transactions t JOIN accounts a ON a.id = t.account_id WHERE t.id = 'tx_acc_ref_1';`
    );
    expect(txStillValid).toEqual({ id: 'tx_acc_ref_1', acc_name: 'SBI Savings' });
  });
});
