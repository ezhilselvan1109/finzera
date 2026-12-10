import {
  addDaysToLocalDate,
  daysBetweenLocalDates,
  nowUtcIso,
  todayLocalDate,
  type LocalDate,
} from '@core/domain/LocalDate';
import { formatMinorUnits } from '@core/domain/MoneyMinorUnits';
import { Logger } from '@core/logging/Logger';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import { buildImmutableTransactionFxSnapshot } from '@features/fx/domain/FxConversionPolicy';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { NotificationRepository } from '@features/notifications/repositories/NotificationRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import { computeForwardAccountDeltas } from '@features/transactions/domain/TransactionReversalPolicy';
import type { TransactionRepository } from '@features/transactions/repositories/TransactionRepository';
import {
  collectDueOccurrences,
  DEFAULT_SCHEDULED_TX_TIME,
  MAX_SILENT_OVERDUE_OCCURRENCES,
  type ScheduledTransactionRecord,
} from '../domain/RecurrencePolicy';
import type { ScheduledTransactionRepository } from '../repositories/ScheduledTransactionRepository';

export interface CatchUpExecutionReport {
  readonly status: 'COMPLETED' | 'NEEDS_CONFIRMATION';
  readonly pendingAutoPostCount: number;
  readonly postedCount: number;
  readonly skippedDuplicateCount: number;
  readonly autoPausedScheduleIds: readonly string[];
  readonly reminderNotificationCount: number;
  readonly postedTransactions: readonly TransactionRecord[];
}

interface PlannedAutoPostBatch {
  readonly schedule: ScheduledTransactionRecord;
  readonly dueDates: readonly LocalDate[];
  readonly nextDueDateAfter: LocalDate;
  readonly endsAsCompleted: boolean;
}

export class ProcessDueSchedulesUseCase {
  private onExpensePostedHook?: (dates: readonly LocalDate[]) => Promise<void>;

  constructor(
    private readonly txManager: TransactionManager,
    private readonly scheduledRepo: ScheduledTransactionRepository,
    private readonly txRepo: TransactionRepository,
    private readonly accountRepo: AccountRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly notificationRepo: NotificationRepository
  ) {}

  registerOnExpensePostedHook(hook: (dates: readonly LocalDate[]) => Promise<void>): void {
    this.onExpensePostedHook = hook;
  }

  private hasArchivedReference(sch: ScheduledTransactionRecord): boolean {
    return (
      sch.accountIsArchived ||
      sch.toAccountIsArchived ||
      sch.categoryIsArchived ||
      sch.subcategoryIsArchived
    );
  }

  async runCatchUp(params: {
    readonly referenceDate?: LocalDate;
    readonly confirmLargeCatchUp?: boolean;
  } = {}): Promise<CatchUpExecutionReport> {
    const referenceDate = params.referenceDate ?? todayLocalDate();
    const scanWindowEnd = addDaysToLocalDate(referenceDate, 30);

    const activeCandidates = await this.scheduledRepo.listActiveDueOrWithinLead(scanWindowEnd);
    if (activeCandidates.length === 0) {
      return {
        status: 'COMPLETED',
        pendingAutoPostCount: 0,
        postedCount: 0,
        skippedDuplicateCount: 0,
        autoPausedScheduleIds: [],
        reminderNotificationCount: 0,
        postedTransactions: [],
      };
    }

    const toAutoPause: ScheduledTransactionRecord[] = [];
    const autoPostBatches: PlannedAutoPostBatch[] = [];
    const dueReminderOnly: ScheduledTransactionRecord[] = [];
    const upcomingReminders: ScheduledTransactionRecord[] = [];
    let pendingAutoPostCount = 0;

    for (const sch of activeCandidates) {
      if (this.hasArchivedReference(sch)) {
        if (sch.nextDueDate <= referenceDate) {
          toAutoPause.push(sch);
        }
        continue;
      }

      const daysUntilDue = daysBetweenLocalDates(referenceDate, sch.nextDueDate);

      if (daysUntilDue > 0) {
        if (sch.reminderDaysBefore > 0 && daysUntilDue <= sch.reminderDaysBefore) {
          upcomingReminders.push(sch);
        }
        continue;
      }

      if (sch.executionMode === 'REMINDER_ONLY') {
        dueReminderOnly.push(sch);
        continue;
      }

      const plan = collectDueOccurrences(sch, referenceDate);
      if (plan.dueDates.length > 0) {
        autoPostBatches.push({
          schedule: sch,
          dueDates: plan.dueDates,
          nextDueDateAfter: plan.nextDueDateAfter,
          endsAsCompleted: plan.endsAsCompleted,
        });
        pendingAutoPostCount += plan.dueDates.length;
      }
    }

    if (
      pendingAutoPostCount > MAX_SILENT_OVERDUE_OCCURRENCES &&
      !params.confirmLargeCatchUp
    ) {
      return {
        status: 'NEEDS_CONFIRMATION',
        pendingAutoPostCount,
        postedCount: 0,
        skippedDuplicateCount: 0,
        autoPausedScheduleIds: [],
        reminderNotificationCount: 0,
        postedTransactions: [],
      };
    }

    const postedTransactions: TransactionRecord[] = [];
    const autoPausedScheduleIds: string[] = [];
    let skippedDuplicateCount = 0;
    let reminderNotificationCount = 0;
    const postedExpenseDates = new Set<LocalDate>();

    await this.txManager.runInTransaction(async (conn) => {
      const nowUtc = nowUtcIso();
      const [prefs, fxRates] = await Promise.all([
        this.settingsRepo.loadPreferencesInConnection(conn),
        this.fxRateRepo.listAll(conn),
      ]);
      const sessionMask = useSessionStore.getState().hideBalancesSessionOverride;
      const shouldMask = sessionMask ?? prefs.security.hideBalances;

      for (const sch of toAutoPause) {
        await this.scheduledRepo.updateStatusAndNextDueInConnection(
          conn,
          sch.id,
          'PAUSED',
          sch.nextDueDate,
          nowUtc
        );
        autoPausedScheduleIds.push(sch.id);
        const createdNotice = await this.notificationRepo.insertDeduplicated(
          {
            category: 'SCHEDULED',
            title: `Schedule paused: ${sch.title}`,
            body: `Scheduled item "${sch.title}" was paused because its linked account or category is archived.`,
            dedupKey: `SCHEDULED_PAUSED:${sch.id}:${referenceDate}`,
            targetRoute: 'ScheduledTransactions',
            targetParamsJson: JSON.stringify({ scheduleId: sch.id }),
          },
          conn,
          nowUtc
        );
        if (createdNotice) reminderNotificationCount += 1;
      }

      for (const batch of autoPostBatches) {
        const freshSchedule = await this.scheduledRepo.getById(batch.schedule.id, conn);
        if (!freshSchedule || freshSchedule.status !== 'ACTIVE') {
          continue;
        }
        const rePlan = collectDueOccurrences(freshSchedule, referenceDate);

        for (const occDate of rePlan.dueDates) {
          const exists = await this.scheduledRepo.hasOccurrencePostedInConnection(
            conn,
            freshSchedule.id,
            occDate
          );
          if (exists) {
            skippedDuplicateCount += 1;
            continue;
          }

          const fxSnapshot = buildImmutableTransactionFxSnapshot({
            transactionCurrencyCode: freshSchedule.currencyCode,
            amountMinor: freshSchedule.amountMinor,
            reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
            txDate: occDate,
            rates: fxRates,
            referenceNowUtc: nowUtc,
          });

          try {
            const tx = await this.txRepo.insertTransactionInConnection(
              conn,
              {
                txType: freshSchedule.txType,
                amountMinor: freshSchedule.amountMinor,
                currencyCode: freshSchedule.currencyCode,
                toAmountMinor:
                  freshSchedule.txType === 'TRANSFER' ? freshSchedule.amountMinor : null,
                toCurrencyCode:
                  freshSchedule.txType === 'TRANSFER' ? freshSchedule.currencyCode : null,
                feeMinor: null,
                feeCurrencyCode: null,
                fxSnapshot,
                accountId: freshSchedule.accountId,
                toAccountId: freshSchedule.toAccountId,
                categoryId: freshSchedule.categoryId,
                subcategoryId: freshSchedule.subcategoryId,
                scheduledTransactionId: freshSchedule.id,
                occurrenceDate: occDate,
                txDate: occDate,
                txTime: DEFAULT_SCHEDULED_TX_TIME,
                title: freshSchedule.title,
                notes: freshSchedule.notes,
                tagIds: [],
              },
              nowUtc
            );

            const deltas = computeForwardAccountDeltas({
              txType: freshSchedule.txType,
              amountMinor: freshSchedule.amountMinor,
              toAmountMinor:
                freshSchedule.txType === 'TRANSFER' ? freshSchedule.amountMinor : null,
              feeMinor: null,
              accountId: freshSchedule.accountId,
              accountType: freshSchedule.accountType,
              toAccountId: freshSchedule.toAccountId,
              toAccountType: freshSchedule.toAccountType,
            });
            for (const delta of deltas) {
              await this.accountRepo.applyBalanceDeltasInConnection(
                conn,
                delta.accountId,
                delta.currentBalanceDeltaMinor,
                delta.outstandingDeltaMinor,
                nowUtc
              );
            }

            postedTransactions.push(tx);
            if (tx.txType === 'EXPENSE') {
              postedExpenseDates.add(tx.txDate);
            }
          } catch (error) {
            if (error instanceof Error && /UNIQUE constraint failed/i.test(error.message)) {
              skippedDuplicateCount += 1;
              continue;
            }
            throw error;
          }
        }

        await this.scheduledRepo.updateStatusAndNextDueInConnection(
          conn,
          freshSchedule.id,
          rePlan.endsAsCompleted ? 'COMPLETED' : 'ACTIVE',
          rePlan.nextDueDateAfter,
          nowUtc
        );
      }

      for (const sch of dueReminderOnly) {
        const amtText = shouldMask
          ? 'amount hidden'
          : formatMinorUnits(sch.amountMinor, sch.currencyCode);
        const createdNotice = await this.notificationRepo.insertDeduplicated(
          {
            category: 'SCHEDULED',
            title: `Bill due: ${sch.title}`,
            body: `"${sch.title}" (${amtText}) is due on ${sch.nextDueDate}. Tap to review or post.`,
            dedupKey: `SCHEDULED_DUE:${sch.id}:${sch.nextDueDate}`,
            targetRoute: 'ScheduledTransactions',
            targetParamsJson: JSON.stringify({ scheduleId: sch.id }),
          },
          conn,
          nowUtc
        );
        if (createdNotice) reminderNotificationCount += 1;
      }

      for (const sch of upcomingReminders) {
        const amtText = shouldMask
          ? 'amount hidden'
          : formatMinorUnits(sch.amountMinor, sch.currencyCode);
        const createdNotice = await this.notificationRepo.insertDeduplicated(
          {
            category: 'SCHEDULED',
            title: `Upcoming scheduled bill: ${sch.title}`,
            body: `"${sch.title}" (${amtText}) is due on ${sch.nextDueDate}.`,
            dedupKey: `SCHEDULED_UPCOMING:${sch.id}:${sch.nextDueDate}`,
            targetRoute: 'ScheduledTransactions',
            targetParamsJson: JSON.stringify({ scheduleId: sch.id }),
          },
          conn,
          nowUtc
        );
        if (createdNotice) reminderNotificationCount += 1;
      }
    });

    if (postedExpenseDates.size > 0 && this.onExpensePostedHook) {
      await this.onExpensePostedHook(Array.from(postedExpenseDates));
    }

    if (
      postedTransactions.length > 0 ||
      autoPausedScheduleIds.length > 0 ||
      reminderNotificationCount > 0
    ) {
      useSessionStore.getState().bumpFocusTick();
    }

    Logger.info('Scheduled', 'Catch-up evaluated cleanly', {
      postedCount: postedTransactions.length,
      skippedDuplicateCount,
      autoPausedCount: autoPausedScheduleIds.length,
      reminderNotificationCount,
    });

    return {
      status: 'COMPLETED',
      pendingAutoPostCount,
      postedCount: postedTransactions.length,
      skippedDuplicateCount,
      autoPausedScheduleIds,
      reminderNotificationCount,
      postedTransactions,
    };
  }
}
