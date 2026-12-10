import { z } from 'zod';
import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  daysBetweenLocalDates,
  getDaysInMonth,
  nowUtcIso,
  todayLocalDate,
  type LocalDate,
} from '@core/domain/LocalDate';
import { formatMinorUnits } from '@core/domain/MoneyMinorUnits';
import { Logger } from '@core/logging/Logger';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { DebtRepository } from '@features/debts/repositories/DebtRepository';
import type { ScheduledTransactionRepository } from '@features/scheduled/repositories/ScheduledTransactionRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { SubscriptionRepository } from '@features/subscriptions/repositories/SubscriptionRepository';
import type {
  LocalNotificationPort,
  NotificationPermissionState,
} from '@infra/notifications/LocalNotificationScheduler';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  sanitizeTargetRoute,
  type AllowedNotificationRoute,
  type NotificationCategory,
  type NotificationPreferences,
  type NotificationRecord,
} from '../domain/NotificationPolicy';
import type { NotificationRepository } from '../repositories/NotificationRepository';

const NOTIFICATION_PREFS_KEY = 'notification_preferences_v1';

const notificationPrefsSchema = z.object({
  budgetAlertsEnabled: z.boolean().default(true),
  scheduledRemindersEnabled: z.boolean().default(true),
  creditCardRemindersEnabled: z.boolean().default(true),
  debtRemindersEnabled: z.boolean().default(true),
  subscriptionRemindersEnabled: z.boolean().default(true),
  dailyReminderEnabled: z.boolean().default(false),
  dailyReminderTimeHHmm: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
    .default('20:00'),
});

export interface ReminderSyncReport {
  readonly permissionStatus: NotificationPermissionState;
  readonly inboxCreatedCount: number;
  readonly osScheduledCount: number;
}

function buildLocalTriggerDate(localDate: LocalDate, timeHHmm = '09:00'): Date {
  const [y, m, d] = localDate.split('-').map(Number);
  const [hh, mm] = timeHHmm.split(':').map(Number);
  return new Date(y!, m! - 1, d!, hh!, mm!, 0, 0);
}

function computeNextMonthlyDueDate(referenceDate: LocalDate, dueDay: number): LocalDate {
  const year = Number(referenceDate.slice(0, 4));
  const month = Number(referenceDate.slice(5, 7));
  const clampedThisMonth = Math.min(dueDay, getDaysInMonth(year, month));
  const thisMonthCandidate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(clampedThisMonth).padStart(2, '0')}` as LocalDate;
  if (thisMonthCandidate >= referenceDate) {
    return thisMonthCandidate;
  }
  return addMonthsToLocalDate(thisMonthCandidate, 1, dueDay);
}

export class NotificationUseCases {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly notificationRepo: NotificationRepository,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly scheduledRepo: ScheduledTransactionRepository,
    private readonly accountRepo: AccountRepository,
    private readonly debtRepo: DebtRepository,
    private readonly subscriptionRepo: SubscriptionRepository,
    private readonly notificationPort: LocalNotificationPort
  ) {}

  async listNotifications(category: NotificationCategory | 'ALL' = 'ALL'): Promise<
    NotificationRecord[]
  > {
    const all = await this.notificationRepo.listAll();
    const filtered = category === 'ALL' ? all : all.filter((n) => n.category === category);
    return filtered.slice(0, 250);
  }

  async getUnreadCount(): Promise<number> {
    return this.notificationRepo.getUnreadCount();
  }

  async markRead(notificationId: string): Promise<void> {
    await this.notificationRepo.markRead(notificationId);
    useSessionStore.getState().bumpFocusTick();
  }

  async markAllRead(): Promise<void> {
    await this.notificationRepo.markAllRead();
    useSessionStore.getState().bumpFocusTick();
  }

  async clearReadNotifications(): Promise<NotificationRecord[]> {
    const removed = await this.notificationRepo.deleteRead();
    if (removed.length > 0) {
      useSessionStore.getState().bumpFocusTick();
    }
    return removed;
  }

  async restoreNotifications(records: readonly NotificationRecord[]): Promise<void> {
    if (records.length === 0) return;
    await this.notificationRepo.restoreNotifications(records);
    useSessionStore.getState().bumpFocusTick();
  }

  async loadPreferences(): Promise<NotificationPreferences> {
    const raw = await this.settingsRepo.getSettingJson(NOTIFICATION_PREFS_KEY);
    if (!raw) {
      return DEFAULT_NOTIFICATION_PREFERENCES;
    }
    try {
      const parsed = notificationPrefsSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : DEFAULT_NOTIFICATION_PREFERENCES;
    } catch {
      return DEFAULT_NOTIFICATION_PREFERENCES;
    }
  }

  async savePreferences(
    partial: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const current = await this.loadPreferences();
    const parsed = notificationPrefsSchema.parse({ ...current, ...partial });
    await this.settingsRepo.setSettingJson(NOTIFICATION_PREFS_KEY, parsed);
    await this.syncAllReminders();
    useSessionStore.getState().bumpFocusTick();
    return parsed;
  }

  async getPermissionStatus(): Promise<NotificationPermissionState> {
    return this.notificationPort.getPermissionStatusAsync();
  }

  async requestPermissionAndSync(): Promise<ReminderSyncReport> {
    const perm = await this.notificationPort.requestPermissionAsync();
    return this.syncAllReminders({ permissionOverride: perm });
  }

  parseSafeTarget(record: NotificationRecord): {
    readonly route: AllowedNotificationRoute | null;
    readonly params: Record<string, unknown>;
  } {
    const route = sanitizeTargetRoute(record.targetRoute);
    if (!route) return { route: null, params: {} };
    if (!record.targetParamsJson) return { route, params: {} };
    try {
      const parsed: unknown = JSON.parse(record.targetParamsJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { route, params: parsed as Record<string, unknown> };
      }
      return { route, params: {} };
    } catch {
      return { route, params: {} };
    }
  }

  /**
   * TSK-1301-01 & TSK-1302-01:
   * - Emits deduplicated local Inbox entries for upcoming/due Credit Cards, Debts, Subscriptions
   * - Reconciles local-only Android OS notification triggers (zero FCM/push tokens)
   * - Sanitizes OS lockscreen payloads whenever `hideBalances` is active (`OD-P6-05`)
   */
  async syncAllReminders(params: {
    readonly referenceDate?: LocalDate;
    readonly nowMs?: number;
    readonly permissionOverride?: NotificationPermissionState;
  } = {}): Promise<ReminderSyncReport> {
    const referenceDate = params.referenceDate ?? todayLocalDate();
    const nowMs = params.nowMs ?? Date.now();
    const nowUtc = nowUtcIso();

    const [
      notifPrefs,
      appPrefs,
      activeSchedules,
      allAccounts,
      activeDebts,
      activeSubscriptions,
    ] = await Promise.all([
      this.loadPreferences(),
      this.settingsRepo.loadPreferences(),
      this.scheduledRepo.listAll({ status: 'ACTIVE' }),
      this.accountRepo.listAll({ includeArchived: false }),
      this.debtRepo.listDebts({ status: 'ACTIVE_ONLY' }),
      this.subscriptionRepo.listAll({ status: 'ACTIVE' }),
    ]);

    const permissionStatus =
      params.permissionOverride ?? (await this.notificationPort.getPermissionStatusAsync());
    const hideAmounts =
      (useSessionStore.getState().hideBalancesSessionOverride ??
        appPrefs.security.hideBalances) === true;

    let inboxCreatedCount = 0;

    interface PlannedOsAlert {
      readonly title: string;
      readonly body: string;
      readonly triggerDate: Date;
      readonly route: AllowedNotificationRoute;
      readonly params: Record<string, unknown>;
    }
    const osAlerts: PlannedOsAlert[] = [];

    await this.txManager.runInTransaction(async (conn) => {
      // 1. Scheduled transaction OS reminders (Inbox entries created by ProcessDueSchedulesUseCase)
      if (notifPrefs.scheduledRemindersEnabled) {
        for (const sch of activeSchedules) {
          if (sch.accountIsArchived || sch.toAccountIsArchived || sch.categoryIsArchived) {
            continue;
          }
          const notifyDate =
            sch.reminderDaysBefore > 0
              ? addDaysToLocalDate(sch.nextDueDate, -sch.reminderDaysBefore)
              : sch.nextDueDate;
          const triggerAt = buildLocalTriggerDate(notifyDate, '09:00');
          if (triggerAt.getTime() > nowMs) {
            const amountText = hideAmounts
              ? 'Scheduled item'
              : formatMinorUnits(sch.amountMinor, sch.currencyCode);
            osAlerts.push({
              title: `Upcoming schedule: ${sch.title}`,
              body: hideAmounts
                ? `"${sch.title}" is due on ${sch.nextDueDate}. Open Finzera to view details.`
                : `"${sch.title}" (${amountText}) is due on ${sch.nextDueDate}.`,
              triggerDate: triggerAt,
              route: 'ScheduledTransactions',
              params: { scheduleId: sch.id },
            });
          }
        }
      }

      // 2. Credit Card Due Date alerts (3-day lead window)
      if (notifPrefs.creditCardRemindersEnabled) {
        for (const card of allAccounts) {
          if (card.accountType !== 'CREDIT_CARD' || !card.dueDay || card.outstandingMinor <= 0) {
            continue;
          }
          const nextDue = computeNextMonthlyDueDate(referenceDate, card.dueDay);
          const daysLeft = daysBetweenLocalDates(referenceDate, nextDue);
          const amtText = hideAmounts
            ? 'Balance hidden'
            : formatMinorUnits(card.outstandingMinor, card.currencyCode);

          if (daysLeft >= 0 && daysLeft <= 3) {
            const created = await this.notificationRepo.insertDeduplicated(
              {
                category: 'CREDIT_CARD',
                title: `Card payment due soon: ${card.name}`,
                body: hideAmounts
                  ? `${card.name} payment is due on ${nextDue}.`
                  : `${card.name} due on ${nextDue} (${amtText} outstanding).`,
                dedupKey: `CC_DUE:${card.id}:${nextDue}`,
                targetRoute: 'AccountDetails',
                targetParamsJson: JSON.stringify({ accountId: card.id }),
              },
              conn,
              nowUtc
            );
            if (created) inboxCreatedCount += 1;
          }

          const notifyDate = addDaysToLocalDate(nextDue, -3);
          const triggerAt = buildLocalTriggerDate(
            notifyDate < referenceDate ? nextDue : notifyDate,
            '09:00'
          );
          if (triggerAt.getTime() > nowMs) {
            osAlerts.push({
              title: `Credit card due: ${card.name}`,
              body: hideAmounts
                ? `Upcoming credit card payment on ${nextDue}.`
                : `Payment for ${card.name} (${amtText}) is due on ${nextDue}.`,
              triggerDate: triggerAt,
              route: 'AccountDetails',
              params: { accountId: card.id },
            });
          }
        }
      }

      // 3. Debt Due Date reminders (1-day lead window + exact due day)
      if (notifPrefs.debtRemindersEnabled) {
        for (const debt of activeDebts) {
          if (!debt.dueDate) continue;
          const daysLeft = daysBetweenLocalDates(referenceDate, debt.dueDate);
          const amtText = hideAmounts
            ? 'Balance hidden'
            : formatMinorUnits(debt.remainingMinor, debt.currencyCode);

          if (daysLeft <= 1) {
            const created = await this.notificationRepo.insertDeduplicated(
              {
                category: 'DEBT',
                title:
                  daysLeft < 0
                    ? `Overdue debt: ${debt.contactName}`
                    : `Debt due soon: ${debt.contactName}`,
                body: hideAmounts
                  ? `Debt with ${debt.contactName} has due date ${debt.dueDate}.`
                  : `${debt.direction === 'LENDING' ? 'Receivable from' : 'Payable to'} ${debt.contactName}: ${amtText} due ${debt.dueDate}.`,
                dedupKey: `DEBT_DUE:${debt.id}:${debt.dueDate}`,
                targetRoute: 'DebtDetails',
                targetParamsJson: JSON.stringify({ debtId: debt.id }),
              },
              conn,
              nowUtc
            );
            if (created) inboxCreatedCount += 1;
          }

          const triggerAt = buildLocalTriggerDate(debt.dueDate, '09:00');
          if (triggerAt.getTime() > nowMs) {
            osAlerts.push({
              title: `Debt due reminder: ${debt.contactName}`,
              body: hideAmounts
                ? `Open Finzera to review debt with ${debt.contactName}.`
                : `${amtText} due on ${debt.dueDate} (${debt.contactName}).`,
              triggerDate: triggerAt,
              route: 'DebtDetails',
              params: { debtId: debt.id },
            });
          }
        }
      }

      // 4. Subscription Renewal alerts
      if (notifPrefs.subscriptionRemindersEnabled) {
        for (const sub of activeSubscriptions) {
          const daysLeft = daysBetweenLocalDates(referenceDate, sub.nextBillingDate);
          const amtText = hideAmounts
            ? 'Amount hidden'
            : formatMinorUnits(sub.amountMinor, sub.currencyCode);

          if (daysLeft >= 0 && daysLeft <= sub.reminderDaysBefore) {
            const created = await this.notificationRepo.insertDeduplicated(
              {
                category: 'SUBSCRIPTION',
                title: `Renewal approaching: ${sub.serviceName}`,
                body: hideAmounts
                  ? `${sub.serviceName} renews on ${sub.nextBillingDate}.`
                  : `${sub.serviceName} (${amtText}) renews on ${sub.nextBillingDate}.`,
                dedupKey: `SUB_DUE:${sub.id}:${sub.nextBillingDate}`,
                targetRoute: 'Subscriptions',
                targetParamsJson: JSON.stringify({ subscriptionId: sub.id }),
              },
              conn,
              nowUtc
            );
            if (created) inboxCreatedCount += 1;
          }

          const notifyDate =
            sub.reminderDaysBefore > 0
              ? addDaysToLocalDate(sub.nextBillingDate, -sub.reminderDaysBefore)
              : sub.nextBillingDate;
          const triggerAt = buildLocalTriggerDate(notifyDate, '09:00');
          if (triggerAt.getTime() > nowMs) {
            osAlerts.push({
              title: `Subscription renewal: ${sub.serviceName}`,
              body: hideAmounts
                ? `${sub.serviceName} renewal scheduled for ${sub.nextBillingDate}.`
                : `${sub.serviceName} (${amtText}) bills on ${sub.nextBillingDate}.`,
              triggerDate: triggerAt,
              route: 'Subscriptions',
              params: { subscriptionId: sub.id },
            });
          }
        }
      }
    });

    let osScheduledCount = 0;
    await this.notificationPort.cancelAllScheduledAsync();

    if (permissionStatus === 'granted') {
      await this.notificationPort.ensureChannelAsync();
      for (const alert of osAlerts.slice(0, 40)) {
        const scheduledId = await this.notificationPort.scheduleDateNotificationAsync({
          title: alert.title,
          body: alert.body,
          triggerAtDate: alert.triggerDate,
          data: { route: alert.route, params: alert.params },
        });
        if (scheduledId) osScheduledCount += 1;
      }

      if (notifPrefs.dailyReminderEnabled) {
        const [hourStr, minStr] = notifPrefs.dailyReminderTimeHHmm.split(':');
        const dailyId = await this.notificationPort.scheduleDailyNotificationAsync({
          title: 'Log Today’s Expenses',
          body: 'Take 30 seconds to keep your Finzera local ledger up to date.',
          hour: Number(hourStr),
          minute: Number(minStr),
          data: { route: 'AddEditTransaction', params: {} },
        });
        if (dailyId) osScheduledCount += 1;
      }
    }

    if (inboxCreatedCount > 0) {
      useSessionStore.getState().bumpFocusTick();
    }

    Logger.info('Notifications', 'Reminder reconciliation finished cleanly', {
      permissionStatus,
      inboxCreatedCount,
      osScheduledCount,
    });

    return {
      permissionStatus,
      inboxCreatedCount,
      osScheduledCount,
    };
  }
}
