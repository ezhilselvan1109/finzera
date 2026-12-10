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
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import {
  collectDueOccurrences,
  computeNextOccurrenceDate,
  DEFAULT_SCHEDULED_TX_TIME,
} from '@features/scheduled/domain/RecurrencePolicy';
import {
  InMemorySecureStore,
  createNodeSqliteConnection,
  createNodeTestCryptoProvider,
} from '../../helpers/nodeSqliteConnection';

describe('TSK-0401-01 & TSK-0402-01: Scheduled Recurrence, Catch-Up, OD-015 & Idempotency', () => {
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

    const categories = await container.ledger.categoryUseCases.listCategories();
    const billsCat = categories.find((c) => c.txType === 'EXPENSE' && /bill|util|rent|hous/i.test(c.name))
      ?? categories.find((c) => c.txType === 'EXPENSE')!;
    const incomeCat = categories.find((c) => c.txType === 'INCOME')!;

    const sbi = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'SBI Bank',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(2_000_000),
      iconName: 'bank',
      colorHex: '#2563EB',
    });
    const cashWallet = await container.ledger.accountUseCases.createAccount({
      accountType: 'WALLET',
      name: 'Cash',
      currencyCode: 'INR',
      openingMinor: toMoneyMinorUnits(100_000),
      iconName: 'wallet',
      colorHex: '#059669',
    });
    const usdBank = await container.ledger.accountUseCases.createAccount({
      accountType: 'BANK',
      name: 'US Bank',
      currencyCode: 'USD',
      openingMinor: toMoneyMinorUnits(500_000),
      iconName: 'bank',
      colorHex: '#7C3AED',
    });

    return { container, billsCat, incomeCat, sbi, cashWallet, usdBank };
  }

  it('computes DAILY, WEEKLY, MONTHLY anchor clamping (Jan 31 -> Feb 28/29 -> Mar 31), YEARLY leap, CUSTOM, and end_date boundaries', () => {
    const febNonLeap = computeNextOccurrenceDate('2026-01-31' as LocalDate, 'MONTHLY', 1, 31);
    expect(febNonLeap).toBe('2026-02-28');
    const marRestored = computeNextOccurrenceDate(febNonLeap, 'MONTHLY', 1, 31);
    expect(marRestored).toBe('2026-03-31');

    const febLeap = computeNextOccurrenceDate('2024-01-31' as LocalDate, 'MONTHLY', 1, 31);
    expect(febLeap).toBe('2024-02-29');

    const yearly2025 = computeNextOccurrenceDate('2024-02-29' as LocalDate, 'YEARLY', 1, 29);
    expect(yearly2025).toBe('2025-02-28');
    const yearly2028 = computeNextOccurrenceDate('2024-02-29' as LocalDate, 'YEARLY', 4, 29);
    expect(yearly2028).toBe('2028-02-29');

    expect(computeNextOccurrenceDate('2026-04-01' as LocalDate, 'DAILY', 2)).toBe('2026-04-03');
    expect(computeNextOccurrenceDate('2026-04-01' as LocalDate, 'WEEKLY', 2)).toBe('2026-04-15');
    expect(computeNextOccurrenceDate('2026-04-01' as LocalDate, 'CUSTOM', 10)).toBe('2026-04-11');

    const bounded = collectDueOccurrences(
      {
        frequency: 'MONTHLY',
        intervalCount: 1,
        dayOfMonth: 15,
        startDate: '2026-01-15' as LocalDate,
        endDate: '2026-03-15' as LocalDate,
        nextDueDate: '2026-01-15' as LocalDate,
        status: 'ACTIVE',
      },
      '2026-05-01' as LocalDate
    );
    expect(bounded.dueDates).toEqual(['2026-01-15', '2026-02-15', '2026-03-15']);
    expect(bounded.endsAsCompleted).toBe(true);
  });

  it('auto-posts due occurrences at 09:00 preserving native currency & FX, evaluates budgets, and guarantees concurrent idempotency', async () => {
    const { container, billsCat, sbi, cashWallet, usdBank } = await bootSeededApp();
    const { scheduledUseCases, processDueSchedulesUseCase, accountRepo, budgetUseCases, notificationRepo } =
      container.ledger;

    // Budget matching billsCat so scheduled auto-post triggers threshold alerts cleanly
    await budgetUseCases.createBudget({
      name: 'Monthly Bills Cap',
      limitMinor: toMoneyMinorUnits(50_000),
      periodType: 'MONTHLY',
      startDate: '2026-04-01' as LocalDate,
      categoryIds: [billsCat.id],
    });

    // Monthly rent auto-post (2 due months: Mar 01 & Apr 01, 2026)
    const rent = await scheduledUseCases.createSchedule({
      title: 'Apartment Rent',
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(40_000),
      accountId: sbi.id,
      categoryId: billsCat.id,
      frequency: 'MONTHLY',
      intervalCount: 1,
      startDate: '2026-03-01' as LocalDate,
      executionMode: 'AUTO_POST',
      reminderDaysBefore: 3,
    });

    // Scheduled transfer (single currency)
    const savingsTransfer = await scheduledUseCases.createSchedule({
      title: 'Wallet Top-Up',
      txType: 'TRANSFER',
      amountMinor: toMoneyMinorUnits(10_000),
      accountId: sbi.id,
      toAccountId: cashWallet.id,
      frequency: 'MONTHLY',
      intervalCount: 1,
      startDate: '2026-04-05' as LocalDate,
      executionMode: 'AUTO_POST',
    });

    // Foreign USD schedule without USD->INR FX rate cached -> still posts in USD with null convertedReportingMinor (OD-016)
    const usHosting = await scheduledUseCases.createSchedule({
      title: 'Cloud Server',
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(2_000),
      accountId: usdBank.id,
      categoryId: billsCat.id,
      frequency: 'MONTHLY',
      intervalCount: 1,
      startDate: '2026-04-06' as LocalDate,
      executionMode: 'AUTO_POST',
    });

    // Run concurrent catch-up calls against the serialized TransactionManager
    const [firstReport, secondReport] = await Promise.all([
      processDueSchedulesUseCase.runCatchUp({ referenceDate: '2026-04-10' as LocalDate }),
      processDueSchedulesUseCase.runCatchUp({ referenceDate: '2026-04-10' as LocalDate }),
    ]);

    const totalPosted = firstReport.postedCount + secondReport.postedCount;
    expect(totalPosted).toBe(4); // Mar 1 rent + Apr 1 rent + Apr 5 transfer + Apr 6 cloud

    const rentHistory = await scheduledUseCases.getScheduleDetails(rent.id);
    expect(rentHistory.occurrenceHistory).toHaveLength(2);
    expect(rentHistory.occurrenceHistory.every((t) => t.txTime === DEFAULT_SCHEDULED_TX_TIME)).toBe(true);
    expect(rentHistory.schedule.nextDueDate).toBe('2026-05-01');

    const usdDetails = await scheduledUseCases.getScheduleDetails(usHosting.id);
    expect(usdDetails.occurrenceHistory).toHaveLength(1);
    expect(usdDetails.occurrenceHistory[0]!.currencyCode).toBe('USD');
    expect(usdDetails.occurrenceHistory[0]!.fxSnapshot.convertedReportingMinor).toBeNull();

    // Balance integrity: SBI = 2,000,000 - 80,000 (2x rent) - 10,000 (transfer) = 1,910,000
    const sbiAfter = await accountRepo.getById(sbi.id);
    const cashAfter = await accountRepo.getById(cashWallet.id);
    expect(sbiAfter!.currentBalanceMinor).toBe(toMoneyMinorUnits(1_910_000));
    expect(cashAfter!.currentBalanceMinor).toBe(toMoneyMinorUnits(110_000));
    expect((await scheduledUseCases.getScheduleDetails(savingsTransfer.id)).schedule.nextDueDate).toBe(
      '2026-05-05'
    );

    // Budget threshold alert should have fired for April rent (40,000 / 50,000 = 80% -> triggers 75%)
    const notices = await notificationRepo.listAll();
    expect(notices.some((n) => n.category === 'BUDGET' && n.dedupKey?.endsWith(':75'))).toBe(true);

    // Deleting a schedule rule preserves all previously posted ledger transactions
    await scheduledUseCases.deleteSchedule(rent.id);
    const sbiAfterRuleDelete = await accountRepo.getById(sbi.id);
    expect(sbiAfterRuleDelete!.currentBalanceMinor).toBe(toMoneyMinorUnits(1_910_000));
  });

  it('enforces OD-015 (> 12 overdue requires confirmation), handles REMINDER_ONLY, skip, and archived-account auto-pause', async () => {
    const { container, billsCat, sbi } = await bootSeededApp();
    const { scheduledUseCases, processDueSchedulesUseCase, notificationRepo, accountRepo } =
      container.ledger;

    // 15 overdue daily auto-post occurrences -> triggers OD-015 gate
    const dailyGym = await scheduledUseCases.createSchedule({
      title: 'Daily Coffee',
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(500),
      accountId: sbi.id,
      categoryId: billsCat.id,
      frequency: 'DAILY',
      intervalCount: 1,
      startDate: '2026-04-01' as LocalDate,
      executionMode: 'AUTO_POST',
    });

    const reminderBill = await scheduledUseCases.createSchedule({
      title: 'Electricity Bill',
      txType: 'EXPENSE',
      amountMinor: toMoneyMinorUnits(12_000),
      accountId: sbi.id,
      categoryId: billsCat.id,
      frequency: 'MONTHLY',
      intervalCount: 1,
      startDate: '2026-04-10' as LocalDate,
      executionMode: 'REMINDER_ONLY',
      reminderDaysBefore: 2,
    });

    // Without confirmLargeCatchUp, 15 occurrences MUST pause and wait for user approval
    const gateResult = await processDueSchedulesUseCase.runCatchUp({
      referenceDate: '2026-04-15' as LocalDate,
      confirmLargeCatchUp: false,
    });
    expect(gateResult.status).toBe('NEEDS_CONFIRMATION');
    expect(gateResult.pendingAutoPostCount).toBe(15);
    expect(gateResult.postedCount).toBe(0);

    // Confirming batch posts all 15 auto-post items AND fires reminder for Electricity Bill
    const confirmedResult = await processDueSchedulesUseCase.runCatchUp({
      referenceDate: '2026-04-15' as LocalDate,
      confirmLargeCatchUp: true,
    });
    expect(confirmedResult.status).toBe('COMPLETED');
    expect(confirmedResult.postedCount).toBe(15);
    expect((await scheduledUseCases.getScheduleDetails(dailyGym.id)).schedule.nextDueDate).toBe(
      '2026-04-16'
    );

    // REMINDER_ONLY was not auto-posted, generated a due notice, and advances cleanly on manual Post Now or Skip
    const billDetailsBefore = await scheduledUseCases.getScheduleDetails(reminderBill.id);
    expect(billDetailsBefore.occurrenceHistory).toHaveLength(0);
    expect(
      (await notificationRepo.listAll()).some((n) =>
        n.dedupKey === `SCHEDULED_DUE:${reminderBill.id}:2026-04-10`
      )
    ).toBe(true);

    await scheduledUseCases.skipNextOccurrence(reminderBill.id);
    expect((await scheduledUseCases.getScheduleDetails(reminderBill.id)).schedule.nextDueDate).toBe(
      '2026-05-10'
    );

    await scheduledUseCases.postOccurrenceNow(reminderBill.id, '2026-05-10' as LocalDate);
    const billAfterPost = await scheduledUseCases.getScheduleDetails(reminderBill.id);
    expect(billAfterPost.occurrenceHistory).toHaveLength(1);
    expect(billAfterPost.schedule.nextDueDate).toBe('2026-06-10');

    // Archiving account triggers auto-pause on next catch-up and blocks manual resume while archived
    await container.ledger.accountUseCases.archiveAccount(sbi.id);
    const pauseReport = await processDueSchedulesUseCase.runCatchUp({
      referenceDate: '2026-06-10' as LocalDate,
    });
    expect(pauseReport.autoPausedScheduleIds).toContain(reminderBill.id);
    await expect(scheduledUseCases.resumeSchedule(reminderBill.id)).rejects.toBeInstanceOf(
      DomainRuleError
    );

    // Restoring account lets user resume schedule cleanly
    await container.ledger.accountUseCases.unarchiveAccount(sbi.id);
    const resumed = await scheduledUseCases.resumeSchedule(reminderBill.id);
    expect(resumed.status).toBe('ACTIVE');
    expect((await accountRepo.getById(sbi.id))!.isArchived).toBe(false);
  });
});
