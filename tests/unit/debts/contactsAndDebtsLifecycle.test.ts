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
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('TSK-0901-01, TSK-0902-01 & TSK-0903-01: Contacts, Debts, Repayments & Financial Invariants', () => {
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
    await container.ledger.categoryUseCases.seedDefaultCategories();

    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(2_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cash = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash Wallet',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(100_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'US Checking',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(100_000),
      iconName: 'bank',
      colorHex: '#7C3AED',
    });

    return { container, sbi, cash, usdBank };
  }

  it('enforces Contact CRUD, email validation, archive/restore, debt-FK delete guard, and BR-FIN-010 exclusion', async () => {
    const { container, sbi } = await bootSeededApp();
    const { contactUseCases, debtUseCases } = container.ledger;

    await expect(
      contactUseCases.createContact({ name: 'Bad Email', email: 'not-an-email' })
    ).rejects.toBeInstanceOf(ValidationError);

    const arjun = await contactUseCases.createContact({
      name: 'Arjun',
      phone: '9876543210',
      email: 'arjun@example.com',
    });
    const temp = await contactUseCases.createContact({ name: 'Temporary Person' });

    // Unused contact can be deleted cleanly
    await contactUseCases.deleteContact(temp.id);
    expect(await contactUseCases.listContacts({ includeArchived: true })).toHaveLength(1);

    // Create debt for Arjun -> hard-delete is now blocked cleanly
    await debtUseCases.createDebt({
      contactId: arjun.id,
      direction: 'LENDING',
      principalMinor: toMoneyMinorUnits(25_000),
      accountId: sbi.id,
      debtDate: '2026-04-01' as LocalDate,
    });
    await expect(contactUseCases.deleteContact(arjun.id)).rejects.toBeInstanceOf(DomainRuleError);

    // Archiving contact excludes from active pickers & blocks new debts (BR-FIN-010)
    await contactUseCases.setContactArchived(arjun.id, true);
    expect(await contactUseCases.listContacts({ includeArchived: false })).toHaveLength(0);
    await expect(
      debtUseCases.createDebt({
        contactId: arjun.id,
        direction: 'LENDING',
        principalMinor: toMoneyMinorUnits(10_000),
        accountId: sbi.id,
        debtDate: '2026-04-02' as LocalDate,
      })
    ).rejects.toBeInstanceOf(DomainRuleError);

    // Restore works cleanly
    await contactUseCases.setContactArchived(arjun.id, false);
    const details = await contactUseCases.getContactDetails(arjun.id);
    expect(details.debts).toHaveLength(1);
    expect(details.currencyPositions[0]!.openLentMinor).toBe(toMoneyMinorUnits(25_000));
  });

  it('manages LENDING & BORROWING lifecycle, multi-account same-currency repayment, edit/delete reopen, BR-FIN-015, and delete cascade', async () => {
    const { container, sbi, cash, usdBank } = await bootSeededApp();
    const { contactUseCases, debtUseCases, txUseCases, txQueryRepo, accountRepo } =
      container.ledger;

    const priya = await contactUseCases.createContact({ name: 'Priya' });

    // 1. LENDING 100,000 INR from SBI -> SBI balance 2,000,000 -> 1,900,000
    const lentDebt = await debtUseCases.createDebt({
      contactId: priya.id,
      direction: 'LENDING',
      principalMinor: toMoneyMinorUnits(100_000),
      accountId: sbi.id,
      debtDate: '2026-04-01' as LocalDate,
      dueDate: '2026-04-30' as LocalDate,
      note: 'Medical emergency',
    });
    expect(lentDebt.status).toBe('OPEN');
    expect(lentDebt.currencyCode).toBe('INR');
    expect((await accountRepo.getById(sbi.id))!.currentBalanceMinor).toBe(
      toMoneyMinorUnits(1_900_000)
    );

    // Excluded from Income/Expense KPIs, visible in ALL ledger, protected from direct edit/delete (BR-FIN-015)
    const aprilLedger = await txQueryRepo.queryLedger({
      startDate: '2026-04-01' as LocalDate,
      endDate: '2026-04-30' as LocalDate,
    });
    expect(aprilLedger.items.some((t) => t.id === lentDebt.principalTxId && t.txType === 'DEBT_LEND')).toBe(true);
    expect(aprilLedger.cashflowByCurrency).toHaveLength(0);

    await expect(
      txUseCases.softDeleteTransaction(lentDebt.principalTxId)
    ).rejects.toBeInstanceOf(DomainRuleError);

    // 2. Wrong-currency repayment blocked (OD-P6-02)
    await expect(
      debtUseCases.recordRepayment({
        debtId: lentDebt.id,
        amountMinor: toMoneyMinorUnits(20_000),
        accountId: usdBank.id,
        repaymentDate: '2026-04-05' as LocalDate,
      })
    ).rejects.toBeInstanceOf(ValidationError);

    // 3. Partial repayment 40,000 received into Cash Wallet -> SBI still 1,900,000; Cash 140,000
    const rep1 = await debtUseCases.recordRepayment({
      debtId: lentDebt.id,
      amountMinor: toMoneyMinorUnits(40_000),
      accountId: cash.id,
      repaymentDate: '2026-04-05' as LocalDate,
      note: 'Cash installment',
    });
    expect(rep1.debt.status).toBe('PARTIALLY_REPAID');
    expect(rep1.debt.remainingMinor).toBe(toMoneyMinorUnits(60_000));
    expect((await accountRepo.getById(cash.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(140_000));

    // Over-repayment (> 60,000) rejected
    await expect(
      debtUseCases.recordRepayment({
        debtId: lentDebt.id,
        amountMinor: toMoneyMinorUnits(70_000),
        accountId: sbi.id,
        repaymentDate: '2026-04-06' as LocalDate,
      })
    ).rejects.toBeInstanceOf(DomainRuleError);

    // Direct ledger delete of repayment blocked (BR-FIN-015)
    await expect(
      txUseCases.softDeleteTransaction(rep1.repayment.ledgerTxId)
    ).rejects.toBeInstanceOf(DomainRuleError);

    // 4. Final settlement repayment 60,000 into SBI -> SETTLED, SBI = 1,960,000
    const rep2 = await debtUseCases.recordRepayment({
      debtId: lentDebt.id,
      amountMinor: toMoneyMinorUnits(60_000),
      accountId: sbi.id,
      repaymentDate: '2026-04-10' as LocalDate,
    });
    expect(rep2.debt.status).toBe('SETTLED');
    expect(rep2.debt.remainingMinor).toBe(0);
    expect((await accountRepo.getById(sbi.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(1_960_000));

    // 5. Editing settled repayment down from 60,000 to 50,000 reopens debt -> PARTIALLY_REPAID (10,000 left)
    const edited = await debtUseCases.updateRepayment(rep2.repayment.id, {
      amountMinor: toMoneyMinorUnits(50_000),
      accountId: sbi.id,
      repaymentDate: '2026-04-10' as LocalDate,
      note: 'Adjusted bank fee',
    });
    expect(edited.debt.status).toBe('PARTIALLY_REPAID');
    expect(edited.debt.remainingMinor).toBe(toMoneyMinorUnits(10_000));
    expect((await accountRepo.getById(sbi.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(1_950_000));

    // 6. Deleting rep1 reverses Cash Wallet (+40,000 -> 100,000) and restores remaining = 50,000
    const afterRep1Delete = await debtUseCases.deleteRepayment(rep1.repayment.id);
    expect(afterRep1Delete.remainingMinor).toBe(toMoneyMinorUnits(50_000));
    expect((await accountRepo.getById(cash.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(100_000));

    // 7. Deleting whole debt atomically reverses remaining active repayment + principal -> SBI back to 2,000,000!
    await debtUseCases.deleteDebt(lentDebt.id);
    expect((await accountRepo.getById(sbi.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(2_000_000));
    expect((await accountRepo.getById(cash.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(100_000));
    expect(await debtUseCases.listDebts()).toHaveLength(0);

    // 8. BORROWING debt + repayment paid out
    const borrowDebt = await debtUseCases.createDebt({
      contactId: priya.id,
      direction: 'BORROWING',
      principalMinor: toMoneyMinorUnits(50_000),
      accountId: cash.id,
      debtDate: '2026-04-12' as LocalDate,
    });
    expect((await accountRepo.getById(cash.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(150_000));
    await debtUseCases.recordRepayment({
      debtId: borrowDebt.id,
      amountMinor: toMoneyMinorUnits(20_000),
      accountId: cash.id,
      repaymentDate: '2026-04-14' as LocalDate,
    });
    expect((await accountRepo.getById(cash.id))!.currentBalanceMinor).toBe(toMoneyMinorUnits(130_000));
  });
});
