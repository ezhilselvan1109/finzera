import { nowUtcIso, parseLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import { buildImmutableTransactionFxSnapshot } from '@features/fx/domain/FxConversionPolicy';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import { computeForwardAccountDeltas } from '@features/transactions/domain/TransactionReversalPolicy';
import type { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import type { TransactionRepository } from '@features/transactions/repositories/TransactionRepository';
import {
  advanceScheduleState,
  DEFAULT_SCHEDULED_TX_TIME,
  validateScheduleInput,
  type SaveScheduledTransactionInput,
  type ScheduleStatus,
  type ScheduledTransactionRecord,
} from '../domain/RecurrencePolicy';
import type { ScheduledTransactionRepository } from '../repositories/ScheduledTransactionRepository';

export interface ScheduledDetailsSnapshot {
  readonly schedule: ScheduledTransactionRecord;
  readonly occurrenceHistory: readonly TransactionRecord[];
}

export class ScheduledUseCases {
  private onExpensePostedHook?: (dates: readonly LocalDate[]) => Promise<void>;
  private onReminderSourceChangedHook?: () => Promise<void>;

  constructor(
    private readonly txManager: TransactionManager,
    private readonly scheduledRepo: ScheduledTransactionRepository,
    private readonly txRepo: TransactionRepository,
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly accountRepo: AccountRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository
  ) {}

  registerOnExpensePostedHook(hook: (dates: readonly LocalDate[]) => Promise<void>): void {
    this.onExpensePostedHook = hook;
  }

  registerOnReminderSourceChangedHook(hook: () => Promise<void>): void {
    this.onReminderSourceChangedHook = hook;
  }

  private async notifyReminderSourceChanged(): Promise<void> {
    if (this.onReminderSourceChangedHook) {
      await this.onReminderSourceChangedHook();
    }
  }

  async listSchedules(options: { readonly status?: ScheduleStatus | 'ALL' } = {}): Promise<
    ScheduledTransactionRecord[]
  > {
    return this.scheduledRepo.listAll(options);
  }

  async getScheduleDetails(scheduleId: string): Promise<ScheduledDetailsSnapshot> {
    const schedule = await this.scheduledRepo.getById(scheduleId);
    if (!schedule) {
      throw new DomainRuleError(`Scheduled transaction "${scheduleId}" was not found.`);
    }
    const occurrenceHistory = await this.txQueryRepo.listByScheduledTransactionId(scheduleId, 100);
    return { schedule, occurrenceHistory };
  }

  async createSchedule(input: SaveScheduledTransactionInput): Promise<ScheduledTransactionRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const [accounts, categories] = await Promise.all([
        this.accountRepo.listAll({ includeArchived: true }, conn),
        this.categoryRepo.listAll({ includeArchived: true }, conn),
      ]);
      const accountsMap = new Map<string, AccountRecord>(accounts.map((a) => [a.id, a]));
      const categoriesMap = new Map<string, CategoryRecord>(categories.map((c) => [c.id, c]));
      const normalized = validateScheduleInput(input, accountsMap, categoriesMap);
      return this.scheduledRepo.createInConnection(conn, normalized, nowUtcIso());
    });
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async updateSchedule(
    scheduleId: string,
    input: SaveScheduledTransactionInput
  ): Promise<ScheduledTransactionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.scheduledRepo.getById(scheduleId, conn);
      if (!existing) {
        throw new DomainRuleError(`Scheduled transaction "${scheduleId}" was not found.`);
      }
      const allowSet = new Set<string>([existing.accountId]);
      if (existing.toAccountId) allowSet.add(existing.toAccountId);
      if (existing.categoryId) allowSet.add(existing.categoryId);
      if (existing.subcategoryId) allowSet.add(existing.subcategoryId);

      const [accounts, categories] = await Promise.all([
        this.accountRepo.listAll({ includeArchived: true }, conn),
        this.categoryRepo.listAll({ includeArchived: true }, conn),
      ]);
      const accountsMap = new Map<string, AccountRecord>(accounts.map((a) => [a.id, a]));
      const categoriesMap = new Map<string, CategoryRecord>(categories.map((c) => [c.id, c]));
      const normalized = validateScheduleInput(input, accountsMap, categoriesMap, {
        allowArchivedExistingIds: allowSet,
      });

      const preservedNextDue =
        existing.startDate === normalized.startDate && existing.nextDueDate >= normalized.startDate
          ? existing.nextDueDate
          : normalized.nextDueDate;

      return this.scheduledRepo.updateInConnection(
        conn,
        scheduleId,
        normalized,
        preservedNextDue,
        existing.status,
        nowUtcIso()
      );
    });
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async pauseSchedule(scheduleId: string): Promise<ScheduledTransactionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.scheduledRepo.getById(scheduleId, conn);
      if (!existing) {
        throw new DomainRuleError(`Scheduled transaction "${scheduleId}" was not found.`);
      }
      if (existing.status === 'COMPLETED') {
        throw new DomainRuleError('Completed schedules cannot be paused.');
      }
      return this.scheduledRepo.updateStatusAndNextDueInConnection(
        conn,
        scheduleId,
        'PAUSED',
        existing.nextDueDate,
        nowUtcIso()
      );
    });
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async resumeSchedule(scheduleId: string): Promise<ScheduledTransactionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.scheduledRepo.getById(scheduleId, conn);
      if (!existing) {
        throw new DomainRuleError(`Scheduled transaction "${scheduleId}" was not found.`);
      }
      if (existing.status === 'COMPLETED') {
        throw new DomainRuleError('Completed schedules cannot be resumed.');
      }
      if (existing.accountIsArchived || existing.toAccountIsArchived) {
        throw new DomainRuleError(
          'Restore archived source or destination account before resuming this schedule.'
        );
      }
      if (existing.categoryIsArchived || existing.subcategoryIsArchived) {
        throw new DomainRuleError(
          'Restore archived category before resuming this schedule.'
        );
      }
      return this.scheduledRepo.updateStatusAndNextDueInConnection(
        conn,
        scheduleId,
        'ACTIVE',
        existing.nextDueDate,
        nowUtcIso()
      );
    });
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async skipNextOccurrence(scheduleId: string): Promise<ScheduledTransactionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.scheduledRepo.getById(scheduleId, conn);
      if (!existing) {
        throw new DomainRuleError(`Scheduled transaction "${scheduleId}" was not found.`);
      }
      if (existing.status !== 'ACTIVE') {
        throw new DomainRuleError('Only active schedules can skip the next occurrence.');
      }
      const nextState = advanceScheduleState(existing, existing.nextDueDate);
      return this.scheduledRepo.updateStatusAndNextDueInConnection(
        conn,
        scheduleId,
        nextState.nextStatus,
        nextState.nextDueDate,
        nowUtcIso()
      );
    });
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async postOccurrenceNow(
    scheduleId: string,
    overrideDate?: LocalDate
  ): Promise<TransactionRecord> {
    const posted = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.scheduledRepo.getById(scheduleId, conn);
      if (!existing) {
        throw new DomainRuleError(`Scheduled transaction "${scheduleId}" was not found.`);
      }
      if (existing.accountIsArchived || existing.toAccountIsArchived) {
        throw new DomainRuleError('Cannot post occurrence because an account is archived.');
      }
      if (existing.categoryIsArchived || existing.subcategoryIsArchived) {
        throw new DomainRuleError('Cannot post occurrence because a category is archived.');
      }

      const occurrenceDate = overrideDate ? parseLocalDate(overrideDate) : existing.nextDueDate;
      const alreadyPosted = await this.scheduledRepo.hasOccurrencePostedInConnection(
        conn,
        existing.id,
        occurrenceDate
      );
      if (alreadyPosted) {
        throw new DomainRuleError(
          `Occurrence for "${existing.title}" on ${occurrenceDate} was already posted.`
        );
      }

      const nowUtc = nowUtcIso();
      const [prefs, fxRates] = await Promise.all([
        this.settingsRepo.loadPreferencesInConnection(conn),
        this.fxRateRepo.listAll(conn),
      ]);

      const fxSnapshot = buildImmutableTransactionFxSnapshot({
        transactionCurrencyCode: existing.currencyCode,
        amountMinor: existing.amountMinor,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        txDate: occurrenceDate,
        rates: fxRates,
        referenceNowUtc: nowUtc,
      });

      const createdTx = await this.txRepo.insertTransactionInConnection(
        conn,
        {
          txType: existing.txType,
          amountMinor: existing.amountMinor,
          currencyCode: existing.currencyCode,
          toAmountMinor: existing.txType === 'TRANSFER' ? existing.amountMinor : null,
          toCurrencyCode: existing.txType === 'TRANSFER' ? existing.currencyCode : null,
          feeMinor: null,
          feeCurrencyCode: null,
          fxSnapshot,
          accountId: existing.accountId,
          toAccountId: existing.toAccountId,
          categoryId: existing.categoryId,
          subcategoryId: existing.subcategoryId,
          scheduledTransactionId: existing.id,
          occurrenceDate,
          txDate: occurrenceDate,
          txTime: DEFAULT_SCHEDULED_TX_TIME,
          title: existing.title,
          notes: existing.notes,
          tagIds: [],
        },
        nowUtc
      );

      const deltas = computeForwardAccountDeltas({
        txType: existing.txType,
        amountMinor: existing.amountMinor,
        toAmountMinor: existing.txType === 'TRANSFER' ? existing.amountMinor : null,
        feeMinor: null,
        accountId: existing.accountId,
        accountType: existing.accountType,
        toAccountId: existing.toAccountId,
        toAccountType: existing.toAccountType,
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

      if (occurrenceDate === existing.nextDueDate && existing.status === 'ACTIVE') {
        const nextState = advanceScheduleState(existing, occurrenceDate);
        await this.scheduledRepo.updateStatusAndNextDueInConnection(
          conn,
          existing.id,
          nextState.nextStatus,
          nextState.nextDueDate,
          nowUtc
        );
      }

      return createdTx;
    });

    if (posted.txType === 'EXPENSE' && this.onExpensePostedHook) {
      await this.onExpensePostedHook([posted.txDate]);
    }
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return posted;
  }

  async deleteSchedule(scheduleId: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.scheduledRepo.getById(scheduleId, conn);
      if (!existing) {
        throw new DomainRuleError(`Scheduled transaction "${scheduleId}" was not found.`);
      }
      await this.scheduledRepo.deleteInConnection(conn, scheduleId);
    });
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
  }
}
