import { ValidationError } from '@core/errors/AppError';

export type NotificationCategory =
  | 'BUDGET'
  | 'SCHEDULED'
  | 'CREDIT_CARD'
  | 'DEBT'
  | 'SUBSCRIPTION'
  | 'DAILY_REMINDER'
  | 'BACKUP';

export const ALLOWED_NOTIFICATION_TARGET_ROUTES = [
  'BudgetDetails',
  'ScheduledTransactions',
  'AccountDetails',
  'DebtDetails',
  'Subscriptions',
  'WorkspaceShell',
  'AddEditTransaction',
] as const;

export type AllowedNotificationRoute = (typeof ALLOWED_NOTIFICATION_TARGET_ROUTES)[number];

export interface NotificationRecord {
  readonly id: string;
  readonly category: NotificationCategory;
  readonly title: string;
  readonly body: string;
  readonly dedupKey: string | null;
  readonly targetRoute: AllowedNotificationRoute | null;
  readonly targetParamsJson: string | null;
  readonly isRead: boolean;
  readonly triggeredAtUtc: string;
}

export interface CreateNotificationInput {
  readonly category: NotificationCategory;
  readonly title: string;
  readonly body: string;
  readonly dedupKey?: string | null;
  readonly targetRoute?: AllowedNotificationRoute | null;
  readonly targetParamsJson?: string | null;
}

export interface NotificationPreferences {
  readonly budgetAlertsEnabled: boolean;
  readonly scheduledRemindersEnabled: boolean;
  readonly creditCardRemindersEnabled: boolean;
  readonly debtRemindersEnabled: boolean;
  readonly subscriptionRemindersEnabled: boolean;
  readonly dailyReminderEnabled: boolean;
  readonly dailyReminderTimeHHmm: string;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  budgetAlertsEnabled: true,
  scheduledRemindersEnabled: true,
  creditCardRemindersEnabled: true,
  debtRemindersEnabled: true,
  subscriptionRemindersEnabled: true,
  dailyReminderEnabled: false,
  dailyReminderTimeHHmm: '20:00',
};

const ROUTE_SET: ReadonlySet<string> = new Set(ALLOWED_NOTIFICATION_TARGET_ROUTES);

export function sanitizeTargetRoute(route: string | null | undefined): AllowedNotificationRoute | null {
  if (!route) return null;
  return ROUTE_SET.has(route) ? (route as AllowedNotificationRoute) : null;
}

export function validateCreateNotificationInput(input: CreateNotificationInput): CreateNotificationInput {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || title.length > 120) {
    throw new ValidationError('Notification title must be between 1 and 120 characters.');
  }
  if (!body || body.length > 500) {
    throw new ValidationError('Notification body must be between 1 and 500 characters.');
  }
  if (input.targetRoute && !ROUTE_SET.has(input.targetRoute)) {
    throw new ValidationError(`Disallowed notification target route: "${input.targetRoute}".`);
  }
  return {
    ...input,
    title,
    body,
    dedupKey: input.dedupKey?.trim() || null,
    targetRoute: input.targetRoute ?? null,
    targetParamsJson: input.targetParamsJson ?? null,
  };
}
