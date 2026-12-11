import { nowUtcIso } from '@core/domain/LocalDate';
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import {
  type ScheduleExecutionMode,
  type ScheduledTransactionRecord,
} from '@features/scheduled/domain/RecurrencePolicy';
import type { ScheduledTransactionRepository } from '@features/scheduled/repositories/ScheduledTransactionRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import type { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import {
  evaluateSubscriptionSpendSummary,
  validateSubscriptionInput,
  type SaveSubscriptionInput,
  type SubscriptionRecord,
  type SubscriptionSpendSummary,
} from '../domain/SubscriptionPolicy';
import type { SubscriptionRepository } from '../repositories/SubscriptionRepository';

export type CancelScheduleCascadeAction = 'DELETE_SCHEDULE' | 'PAUSE_SCHEDULE' | 'KEEP_SCHEDULE';

export interface SubscriptionOverviewSnapshot {
  readonly subscriptions: readonly SubscriptionRecord[];
  readonly summary: SubscriptionSpendSummary;
}

export interface SubscriptionDetailsSnapshot {
  readonly subscription: SubscriptionRecord;
  readonly linkedSchedule: ScheduledTransactionRecord | null;
  readonly paymentHistory: readonly TransactionRecord[];
}

export class SubscriptionUseCases {
  private onReminderSourceChangedHook?: () => Promise<void>;

  constructor(
    private readonly txManager: TransactionManager,
    private readonly subRepo: SubscriptionRepository,
    private readonly scheduledRepo: ScheduledTransactionRepository,
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly accountRepo: AccountRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository
  ) {}

  registerOnReminderSourceChangedHook(hook: () => Promise<void>): void {
    this.onReminderSourceChangedHook = hook;
  }

  private async notifyReminderSourceChanged(): Promise<void> {
    if (this.onReminderSourceChangedHook) {
      await this.onReminderSourceChangedHook();
    }
  }

  async listSubscriptionsOverview(): Promise<SubscriptionOverviewSnapshot> {
    const [subscriptions, prefs, fxRates] = await Promise.all([
      this.subRepo.listAll({ status: 'ALL' }),
      this.settingsRepo.loadPreferences(),
      this.fxRateRepo.listAll(),
    ]);
    const summary = evaluateSubscriptionSpendSummary({
      subscriptions,
      reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
      fxRates,
      referenceNowUtc: nowUtcIso(),
    });
    return { subscriptions, summary };
  }

  async getSubscriptionDetails(subscriptionId: string): Promise<SubscriptionDetailsSnapshot> {
    const subscription = await this.subRepo.getById(subscriptionId);
    if (!subscription) {
      throw new DomainRuleError(`Subscription "${subscriptionId}" was not found.`);
    }
    const [linkedSchedule, paymentHistory] = await Promise.all([
      subscription.scheduledTransactionId
        ? this.scheduledRepo.getById(subscription.scheduledTransactionId)
        : Promise.resolve(null),
      subscription.scheduledTransactionId
        ? this.txQueryRepo.listByScheduledTransactionId(subscription.scheduledTransactionId, 100)
        : Promise.resolve([]),
    ]);
    return { subscription, linkedSchedule, paymentHistory };
  }

  async createSubscription(
    input: SaveSubscriptionInput & {
      readonly createLinkedSchedule?: boolean;
      readonly executionMode?: ScheduleExecutionMode;
    }
  ): Promise<SubscriptionRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const [accounts, categories] = await Promise.all([
        this.accountRepo.listAll({ includeArchived: true }, conn),
        this.categoryRepo.listAll({ includeArchived: true }, conn),
      ]);
      const accountsMap = new Map<string, AccountRecord>(accounts.map((a) => [a.id, a]));
      const categoriesMap = new Map<string, CategoryRecord>(categories.map((c) => [c.id, c]));

      const normalized = validateSubscriptionInput(input, accountsMap, categoriesMap);
      const nowUtc = nowUtcIso();

      let linkedScheduleId: string | null = null;
      if (input.createLinkedSchedule !== false) {
        const sch = await this.scheduledRepo.createInConnection(
          conn,
          {
            title: normalized.serviceName,
            txType: 'EXPENSE',
            amountMinor: normalized.amountMinor,
            accountId: normalized.accountId,
            toAccountId: null,
            categoryId: normalized.categoryId,
            subcategoryId: null,
            frequency: normalized.billingCycle,
            intervalCount: 1,
            dayOfMonth:
              normalized.billingCycle === 'MONTHLY' || normalized.billingCycle === 'YEARLY'
                ? Number(normalized.nextBillingDate.slice(8, 10))
                : null,
            startDate: normalized.nextBillingDate,
            endDate: null,
            nextDueDate: normalized.nextBillingDate,
            executionMode: input.executionMode ?? 'REMINDER_ONLY',
            reminderDaysBefore: normalized.reminderDaysBefore,
            notes: normalized.notes,
          },
          nowUtc
        );
        linkedScheduleId = sch.id;
      }

      return this.subRepo.createInConnection(conn, normalized, linkedScheduleId, nowUtc);
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async updateSubscription(
    subscriptionId: string,
    input: SaveSubscriptionInput
  ): Promise<SubscriptionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.subRepo.getById(subscriptionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Subscription "${subscriptionId}" was not found.`);
      }
      const allowSet = new Set<string>([existing.accountId, existing.categoryId]);

      const [accounts, categories] = await Promise.all([
        this.accountRepo.listAll({ includeArchived: true }, conn),
        this.categoryRepo.listAll({ includeArchived: true }, conn),
      ]);
      const accountsMap = new Map<string, AccountRecord>(accounts.map((a) => [a.id, a]));
      const categoriesMap = new Map<string, CategoryRecord>(categories.map((c) => [c.id, c]));

      const normalized = validateSubscriptionInput(input, accountsMap, categoriesMap, {
        allowArchivedExistingIds: allowSet,
      });
      const nowUtc = nowUtcIso();

      if (existing.scheduledTransactionId) {
        const linked = await this.scheduledRepo.getById(existing.scheduledTransactionId, conn);
        if (linked) {
          await this.scheduledRepo.updateInConnection(
            conn,
            linked.id,
            {
              title: normalized.serviceName,
              txType: 'EXPENSE',
              amountMinor: normalized.amountMinor,
              accountId: normalized.accountId,
              toAccountId: null,
              categoryId: normalized.categoryId,
              subcategoryId: null,
              frequency: normalized.billingCycle,
              intervalCount: 1,
              dayOfMonth:
                normalized.billingCycle === 'MONTHLY' || normalized.billingCycle === 'YEARLY'
                  ? Number(normalized.nextBillingDate.slice(8, 10))
                  : null,
              startDate: linked.startDate,
              endDate: linked.endDate,
              nextDueDate: normalized.nextBillingDate,
              executionMode: linked.executionMode,
              reminderDaysBefore: normalized.reminderDaysBefore,
              notes: normalized.notes,
            },
            normalized.nextBillingDate,
            linked.status,
            nowUtc
          );
        }
      }

      return this.subRepo.updateInConnection(conn, subscriptionId, normalized, nowUtc);
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  /**
   * OD-P6-04: Pausing a subscription atomically pauses any linked active schedule inside one transaction.
   */
  async pauseSubscription(subscriptionId: string): Promise<SubscriptionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.subRepo.getById(subscriptionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Subscription "${subscriptionId}" was not found.`);
      }
      if (existing.status === 'CANCELLED') {
        throw new DomainRuleError('Cancelled subscriptions cannot be paused.');
      }
      const nowUtc = nowUtcIso();
      if (existing.scheduledTransactionId) {
        const linked = await this.scheduledRepo.getById(existing.scheduledTransactionId, conn);
        if (linked && linked.status === 'ACTIVE') {
          await this.scheduledRepo.updateStatusAndNextDueInConnection(
            conn,
            linked.id,
            'PAUSED',
            linked.nextDueDate,
            nowUtc
          );
        }
      }
      return this.subRepo.updateStatusAndScheduleInConnection(
        conn,
        subscriptionId,
        'PAUSED',
        existing.scheduledTransactionId,
        nowUtc
      );
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async resumeSubscription(subscriptionId: string): Promise<SubscriptionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.subRepo.getById(subscriptionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Subscription "${subscriptionId}" was not found.`);
      }
      if (existing.accountIsArchived) {
        throw new DomainRuleError('Restore archived payment account before resuming subscription.');
      }
      if (existing.categoryIsArchived) {
        throw new DomainRuleError('Restore archived category before resuming subscription.');
      }
      const nowUtc = nowUtcIso();
      if (existing.scheduledTransactionId) {
        const linked = await this.scheduledRepo.getById(existing.scheduledTransactionId, conn);
        if (linked && linked.status === 'PAUSED') {
          await this.scheduledRepo.updateStatusAndNextDueInConnection(
            conn,
            linked.id,
            'ACTIVE',
            linked.nextDueDate,
            nowUtc
          );
        }
      }
      return this.subRepo.updateStatusAndScheduleInConnection(
        conn,
        subscriptionId,
        'ACTIVE',
        existing.scheduledTransactionId,
        nowUtc
      );
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async cancelSubscription(
    subscriptionId: string,
    scheduleAction: CancelScheduleCascadeAction = 'DELETE_SCHEDULE'
  ): Promise<SubscriptionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.subRepo.getById(subscriptionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Subscription "${subscriptionId}" was not found.`);
      }
      const nowUtc = nowUtcIso();
      let nextScheduleId = existing.scheduledTransactionId;

      if (existing.scheduledTransactionId) {
        const linked = await this.scheduledRepo.getById(existing.scheduledTransactionId, conn);
        if (linked) {
          if (scheduleAction === 'DELETE_SCHEDULE') {
            nextScheduleId = null;
            await this.subRepo.updateStatusAndScheduleInConnection(
              conn,
              subscriptionId,
              'CANCELLED',
              null,
              nowUtc
            );
            await this.scheduledRepo.deleteInConnection(conn, linked.id);
            const refreshed = await this.subRepo.getById(subscriptionId, conn);
            if (!refreshed) throw new DomainRuleError('Cancelled subscription disappeared.');
            return refreshed;
          }
          if (scheduleAction === 'PAUSE_SCHEDULE' && linked.status === 'ACTIVE') {
            await this.scheduledRepo.updateStatusAndNextDueInConnection(
              conn,
              linked.id,
              'PAUSED',
              linked.nextDueDate,
              nowUtc
            );
          }
        }
      }

      return this.subRepo.updateStatusAndScheduleInConnection(
        conn,
        subscriptionId,
        'CANCELLED',
        nextScheduleId,
        nowUtc
      );
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async deleteSubscription(
    subscriptionId: string,
    deleteLinkedSchedule = true
  ): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.subRepo.getById(subscriptionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Subscription "${subscriptionId}" was not found.`);
      }
      const linkedScheduleId = existing.scheduledTransactionId;
      await this.subRepo.deleteInConnection(conn, subscriptionId);
      if (deleteLinkedSchedule && linkedScheduleId) {
        await this.scheduledRepo.deleteInConnection(conn, linkedScheduleId);
      }
    });
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
  }
}
