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
import { nowUtcIso, type LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import { computeHistoricalLedgerCashflow } from '@features/transactions/domain/TransactionFilterPolicy';
import {
  resolveTransactionVisualMeta,
  validateBalanceAdjustment,
} from '@features/transactions/domain/TransactionPolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('TSK-0503-01: Account Balance Adjustment & Signed Delta Rendering (TC-ACC-003, TC-FIN-009)', () => {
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

  async function bootSeededApp() {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      sqlCipherVersionOverride: '4.7.0 community',
      keyStore: new InMemorySecureStore(),
      crypto: createNodeTestCryptoProvider(),
      documentDirectoryUri: 'file:///finzera-test-doc',
      cacheDirectoryUri: 'file:///finzera-test-cache',
    });
    const wallet = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash Wallet',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(1_000_000), // ₹10,000.00
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const card = await container.ledger.accountUseCases.createAccount({
      accountType: 'CREDIT_CARD',
      name: 'HDFC Card',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(200_000), // ₹2,000.00 due
      creditLimitMinor: toMoneyMinorUnits(10_000_000),
      statementDay: 15,
      dueDay: 5,
      iconName: 'card',
      colorHex: '#6D28D9',
    });
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'Chase USD',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(50_000), // $500.00
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    return { container, wallet, card, usdBank };
  }

  it('rejects zero-delta and negative card outstanding, and resolves signed-delta visuals accurately', async () => {
    const { wallet, card } = await bootSeededApp();

    expect(() =>
      validateBalanceAdjustment({
        account: wallet,
        input: {
          accountId: wallet.id,
          targetBalanceMinor: toMoneyMinorUnits(1_000_000),
          txDate: '2026-12-10' as LocalDate,
          txTime: '12:00',
        },
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateBalanceAdjustment({
        account: card,
        input: {
          accountId: card.id,
          targetBalanceMinor: toMoneyMinorUnits(-100),
          txDate: '2026-12-10' as LocalDate,
          txTime: '12:00',
        },
      })
    ).toThrow(ValidationError);

    // Visual meta: positive & negative adjustment on Bank/Wallet vs Credit Card never fall back to EXPENSE '-'
    expect(
      resolveTransactionVisualMeta({
        txType: 'ADJUSTMENT',
        signedDeltaMinor: toMoneyMinorUnits(25_000),
        accountType: 'WALLET',
      })
    ).toEqual({ rowKind: 'ADJUSTMENT', signPrefix: '+', semanticTone: 'INCOME' });

    expect(
      resolveTransactionVisualMeta({
        txType: 'ADJUSTMENT',
        signedDeltaMinor: toMoneyMinorUnits(-15_000),
        accountType: 'WALLET',
      })
    ).toEqual({ rowKind: 'ADJUSTMENT', signPrefix: '-', semanticTone: 'EXPENSE' });

    expect(
      resolveTransactionVisualMeta({
        txType: 'ADJUSTMENT',
        signedDeltaMinor: toMoneyMinorUnits(-50_000),
        accountType: 'CREDIT_CARD',
      })
    ).toEqual({ rowKind: 'ADJUSTMENT', signPrefix: '-', semanticTone: 'INCOME' });

    expect(
      resolveTransactionVisualMeta({
        txType: 'ADJUSTMENT',
        signedDeltaMinor: toMoneyMinorUnits(50_000),
        accountType: 'CREDIT_CARD',
      })
    ).toEqual({ rowKind: 'ADJUSTMENT', signPrefix: '+', semanticTone: 'EXPENSE' });
  });

  it('persists positive/negative adjustments, leaves openingBalance unchanged, excludes KPIs, and supports Delete + Undo', async () => {
    const { container, wallet, card } = await bootSeededApp();
    const { txUseCases, accountRepo, homeUseCase, accountUseCases } = container.ledger;

    // 1. Wallet negative adjustment: ₹10,000 -> ₹9,850 (-₹150 / -15,000)
    const adjNeg = await txUseCases.recordAccountBalanceAdjustment({
      accountId: wallet.id,
      targetBalanceMinor: toMoneyMinorUnits(985_000),
      txDate: '2026-12-10' as LocalDate,
      txTime: '13:00',
      notes: 'Cash count variance',
    });
    expect(adjNeg.txType).toBe('ADJUSTMENT');
    expect(adjNeg.amountMinor).toBe(15_000);
    expect(adjNeg.signedDeltaMinor).toBe(-15_000);
    expect(adjNeg.notes).toBe('Cash count variance');

    const walletAfterNeg = await accountRepo.getById(wallet.id);
    expect(walletAfterNeg?.currentBalanceMinor).toBe(985_000);
    expect(walletAfterNeg?.openingBalanceMinor).toBe(1_000_000); // Preserved verbatim (TC-FIN-009)

    // 2. Wallet positive adjustment: ₹9,850 -> ₹10,200 (+₹350 / +35,000)
    const adjPos = await txUseCases.recordAccountBalanceAdjustment({
      accountId: wallet.id,
      targetBalanceMinor: toMoneyMinorUnits(1_020_000),
      txDate: '2026-12-10' as LocalDate,
      txTime: '14:00',
      notes: 'Found missing cash envelope',
    });
    expect(adjPos.signedDeltaMinor).toBe(35_000);
    expect((await accountRepo.getById(wallet.id))?.currentBalanceMinor).toBe(1_020_000);

    // 3. Credit Card adjustment: ₹2,000 -> ₹2,350 (+₹350 / +35,000 card fee adjustment)
    const adjCard = await txUseCases.recordAccountBalanceAdjustment({
      accountId: card.id,
      targetBalanceMinor: toMoneyMinorUnits(235_000),
      txDate: '2026-12-10' as LocalDate,
      txTime: '14:30',
      notes: 'Statement surcharge reconciliation',
    });
    expect(adjCard.signedDeltaMinor).toBe(35_000);
    const cardAfterAdj = await accountRepo.getById(card.id);
    expect(cardAfterAdj?.outstandingMinor).toBe(235_000);
    expect(cardAfterAdj?.openingBalanceMinor).toBe(200_000);

    // Appear in All ledger & Account Transactions, excluded from Income & Expense KPIs (BR-FIN-012)
    const ledgerAll = await txUseCases.queryLedger({ typeTab: 'ALL' });
    expect(ledgerAll.items).toHaveLength(3);
    expect(ledgerAll.cashflowByCurrency).toEqual([]);

    const home = await homeUseCase.getSnapshot({
      period: 'MONTH',
      reportingCurrencyCode: 'INR',
      weekStartsOn: 'MON',
      firstDayOfMonth: 1,
      referenceDate: '2026-12-10' as LocalDate,
    });
    expect(home.primaryCashflow.incomeMinor).toBe(0);
    expect(home.primaryCashflow.expenseMinor).toBe(0);
    // Net cash/card balance = Wallet 1,020,000 - Card 235,000 = 785,000
    expect(home.primaryBalanceBucket.netBalanceMinor).toBe(785_000);

    // Direct Edit on ADJUSTMENT is blocked, Soft-Delete + Undo reverse & reapply cleanly
    await expect(
      txUseCases.updateTransaction(adjPos.id, {
        txType: 'INCOME',
        amountMinor: toMoneyMinorUnits(35_000),
        accountId: wallet.id,
        categoryId: 'any',
        txDate: '2026-12-10' as LocalDate,
        txTime: '14:00',
      })
    ).rejects.toThrow(DomainRuleError);

    await txUseCases.softDeleteTransaction(adjPos.id);
    expect((await accountRepo.getById(wallet.id))?.currentBalanceMinor).toBe(985_000);

    await txUseCases.restoreSoftDeletedTransaction(adjPos.id);
    expect((await accountRepo.getById(wallet.id))?.currentBalanceMinor).toBe(1_020_000);

    // Archived account rejects balance adjustment
    await accountUseCases.archiveAccount(card.id);
    await expect(
      txUseCases.recordAccountBalanceAdjustment({
        accountId: card.id,
        targetBalanceMinor: toMoneyMinorUnits(0),
        txDate: '2026-12-10' as LocalDate,
        txTime: '15:00',
      })
    ).rejects.toThrow(DomainRuleError);
  });

  it('preserves immutable FX snapshot metadata on foreign-currency account adjustment (OD-016)', async () => {
    const { container, usdBank } = await bootSeededApp();
    const { txUseCases, fxUseCases } = container.ledger;

    await fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateText: '85.00',
      effectiveDate: '2026-12-10' as LocalDate,
    });

    const adjUsd = await txUseCases.recordAccountBalanceAdjustment({
      accountId: usdBank.id,
      targetBalanceMinor: toMoneyMinorUnits(55_000), // +$50.00 (5,000)
      txDate: '2026-12-10' as LocalDate,
      txTime: '16:00',
      notes: 'Interest credit',
    });

    expect(adjUsd.currencyCode).toBe('USD');
    expect(adjUsd.signedDeltaMinor).toBe(5_000);
    expect(adjUsd.fxSnapshot.convertedReportingMinor).toBe(425_000); // ₹4,250.00
  });

  it('reconciles TransactionsListScreen consolidated cashflow by excluding ADJUSTMENT and subtracting REFUND from expense', async () => {
    const { container, wallet, usdBank } = await bootSeededApp();
    await container.ledger.categoryUseCases.seedDefaultCategories();
    const { txUseCases, fxUseCases, categoryUseCases } = container.ledger;
    const food = (await categoryUseCases.listCategoryTree('EXPENSE'))[0].category;
    const salary = (await categoryUseCases.listCategoryTree('INCOME'))[0].category;

    await fxUseCases.saveManualRate({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'INR',
      rateText: '85.00',
      effectiveDate: '2026-12-10' as LocalDate,
    });

    const exp = await txUseCases.createExpense({
      amountMinor: toMoneyMinorUnits(50_000),
      accountId: wallet.id,
      categoryId: food.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '10:00',
    });
    await txUseCases.createExpenseRefund({
      parentTransactionId: exp.id,
      amountMinor: toMoneyMinorUnits(15_000),
      accountId: wallet.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '11:00',
    });
    await txUseCases.createIncome({
      amountMinor: toMoneyMinorUnits(100_000),
      accountId: wallet.id,
      categoryId: salary.id,
      txDate: '2026-12-10' as LocalDate,
      txTime: '12:00',
    });
    await txUseCases.recordAccountBalanceAdjustment({
      accountId: usdBank.id,
      targetBalanceMinor: toMoneyMinorUnits(60_000), // +$100 USD adj (+₹8,500 eq)
      txDate: '2026-12-10' as LocalDate,
      txTime: '13:00',
    });

    const { items } = await txUseCases.queryLedger({ typeTab: 'ALL' });
    const rates = await fxUseCases.listRates();
    const summary = computeHistoricalLedgerCashflow({
      items,
      reportingCurrencyCode: 'INR',
      rates,
      referenceNowUtc: nowUtcIso(),
    });

    expect(summary.consolidatedAvailable).toBe(true);
    expect(summary.consolidatedIncomeMinor).toBe(100_000); // REFUND NOT added to income
    expect(summary.consolidatedExpenseMinor).toBe(35_000); // 50,000 - 15,000; ADJUSTMENT NOT added
    expect(summary.consolidatedNetMinor).toBe(65_000);
    expect(summary.rowResolution.size).toBe(4);
  });
});
