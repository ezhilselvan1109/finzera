import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  compareLocalDates,
  parseLocalDate,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import { toPositiveMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import type { AccountRecord, AccountType } from '@features/accounts/domain/AccountPolicy';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { UserEditableTxType } from '@features/transactions/domain/TransactionPolicy';

export type ScheduleFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'CUSTOM';
export type ScheduleExecutionMode = 'AUTO_POST' | 'REMINDER_ONLY';
export type ScheduleStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';

/**
 * OD-P6-03: Auto-posted scheduled entries default deterministically to 09:00 local device time.
 */
export const DEFAULT_SCHEDULED_TX_TIME = '09:00';
/**
 * OD-015 Option A: Up to 12 overdue auto-post occurrences execute silently; > 12 requires confirmation.
 */
export const MAX_SILENT_OVERDUE_OCCURRENCES = 12;

export interface ScheduledTransactionRecord {
  readonly id: string;
  readonly title: string;
  readonly txType: UserEditableTxType;
  readonly amountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly accountId: string;
  readonly accountName: string;
  readonly accountType: AccountType;
  readonly accountIsArchived: boolean;
  readonly toAccountId: string | null;
  readonly toAccountName: string | null;
  readonly toAccountType: AccountType | null;
  readonly toAccountIsArchived: boolean;
  readonly categoryId: string | null;
  readonly categoryName: string | null;
  readonly categoryIsArchived: boolean;
  readonly subcategoryId: string | null;
  readonly subcategoryName: string | null;
  readonly subcategoryIsArchived: boolean;
  readonly frequency: ScheduleFrequency;
  readonly intervalCount: number;
  readonly dayOfMonth: number | null;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate | null;
  readonly nextDueDate: LocalDate;
  readonly executionMode: ScheduleExecutionMode;
  readonly reminderDaysBefore: number;
  readonly status: ScheduleStatus;
  readonly notes: string | null;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export interface SaveScheduledTransactionInput {
  readonly title: string;
  readonly txType: UserEditableTxType;
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId: string;
  readonly toAccountId?: string | null;
  readonly categoryId?: string | null;
  readonly subcategoryId?: string | null;
  readonly frequency: ScheduleFrequency;
  readonly intervalCount?: number;
  readonly dayOfMonth?: number | null;
  readonly startDate: LocalDate;
  readonly endDate?: LocalDate | null;
  readonly executionMode: ScheduleExecutionMode;
  readonly reminderDaysBefore?: number;
  readonly notes?: string | null;
}

export interface NormalizedSaveScheduleInput {
  readonly title: string;
  readonly txType: UserEditableTxType;
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId: string;
  readonly toAccountId: string | null;
  readonly categoryId: string | null;
  readonly subcategoryId: string | null;
  readonly frequency: ScheduleFrequency;
  readonly intervalCount: number;
  readonly dayOfMonth: number | null;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate | null;
  readonly nextDueDate: LocalDate;
  readonly executionMode: ScheduleExecutionMode;
  readonly reminderDaysBefore: number;
  readonly notes: string | null;
}

export function resolveAnchorDayOfMonth(
  startDate: LocalDate,
  explicitDayOfMonth?: number | null
): number {
  if (
    explicitDayOfMonth !== undefined &&
    explicitDayOfMonth !== null &&
    Number.isInteger(explicitDayOfMonth) &&
    explicitDayOfMonth >= 1 &&
    explicitDayOfMonth <= 31
  ) {
    return explicitDayOfMonth;
  }
  const parsed = parseLocalDate(startDate);
  return Number(parsed.slice(8, 10));
}

/**
 * Pure recurrence stepper preserving month-end anchor clamping (e.g. Jan 31 -> Feb 28/29 -> Mar 31)
 * and Feb 29 leap-year handling cleanly across steps.
 */
export function computeNextOccurrenceDate(
  currentDate: LocalDate,
  frequency: ScheduleFrequency,
  intervalCount: number,
  anchorDayOfMonth?: number | null
): LocalDate {
  const safeCurrent = parseLocalDate(currentDate);
  const safeInterval = Number.isInteger(intervalCount) && intervalCount >= 1 ? intervalCount : 1;
  const anchor = resolveAnchorDayOfMonth(safeCurrent, anchorDayOfMonth);

  switch (frequency) {
    case 'DAILY':
    case 'CUSTOM':
      return addDaysToLocalDate(safeCurrent, safeInterval);
    case 'WEEKLY':
      return addDaysToLocalDate(safeCurrent, safeInterval * 7);
    case 'MONTHLY':
      return addMonthsToLocalDate(safeCurrent, safeInterval, anchor);
    case 'YEARLY': {
      const targetYear = Number(safeCurrent.slice(0, 4)) + safeInterval;
      const month = Number(safeCurrent.slice(5, 7));
      // When Feb 29 steps to non-leap year, addMonthsToLocalDate clamps to Feb 28; passing anchor 29
      // restores Feb 29 when the next leap year returns.
      const baseSameDay = addMonthsToLocalDate(safeCurrent, safeInterval * 12, anchor);
      if (month === 2 && anchor === 29) {
        const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
        return `${String(targetYear).padStart(4, '0')}-02-${isLeap ? '29' : '28'}` as LocalDate;
      }
      return baseSameDay;
    }
  }
}

export function advanceScheduleState(
  schedule: Pick<
    ScheduledTransactionRecord,
    'frequency' | 'intervalCount' | 'dayOfMonth' | 'startDate' | 'endDate' | 'status'
  >,
  fromOccurrenceDate: LocalDate
): {
  readonly nextDueDate: LocalDate;
  readonly nextStatus: ScheduleStatus;
} {
  const anchor = resolveAnchorDayOfMonth(schedule.startDate, schedule.dayOfMonth);
  const candidate = computeNextOccurrenceDate(
    fromOccurrenceDate,
    schedule.frequency,
    schedule.intervalCount,
    anchor
  );

  if (schedule.endDate !== null && compareLocalDates(candidate, schedule.endDate) > 0) {
    return {
      nextDueDate: fromOccurrenceDate,
      nextStatus: 'COMPLETED',
    };
  }

  return {
    nextDueDate: candidate,
    nextStatus: schedule.status === 'PAUSED' ? 'PAUSED' : 'ACTIVE',
  };
}

export function collectDueOccurrences(
  schedule: Pick<
    ScheduledTransactionRecord,
    'frequency' | 'intervalCount' | 'dayOfMonth' | 'startDate' | 'endDate' | 'nextDueDate' | 'status'
  >,
  referenceDate: LocalDate,
  maxSafetyIterations = 500
): {
  readonly dueDates: readonly LocalDate[];
  readonly nextDueDateAfter: LocalDate;
  readonly endsAsCompleted: boolean;
} {
  const validRef = parseLocalDate(referenceDate);
  if (schedule.status !== 'ACTIVE') {
    return {
      dueDates: [],
      nextDueDateAfter: schedule.nextDueDate,
      endsAsCompleted: schedule.status === 'COMPLETED',
    };
  }

  const effectiveCeiling =
    schedule.endDate !== null && compareLocalDates(schedule.endDate, validRef) < 0
      ? schedule.endDate
      : validRef;

  const dueDates: LocalDate[] = [];
  let cursor = parseLocalDate(schedule.nextDueDate);
  let nextDueDateAfter = cursor;
  let endsAsCompleted = false;
  const anchor = resolveAnchorDayOfMonth(schedule.startDate, schedule.dayOfMonth);

  while (
    dueDates.length < maxSafetyIterations &&
    compareLocalDates(cursor, effectiveCeiling) <= 0
  ) {
    dueDates.push(cursor);
    const candidate = computeNextOccurrenceDate(
      cursor,
      schedule.frequency,
      schedule.intervalCount,
      anchor
    );
    if (schedule.endDate !== null && compareLocalDates(candidate, schedule.endDate) > 0) {
      nextDueDateAfter = cursor;
      endsAsCompleted = true;
      break;
    }
    nextDueDateAfter = candidate;
    cursor = candidate;
  }

  return {
    dueDates,
    nextDueDateAfter,
    endsAsCompleted,
  };
}

export function validateScheduleInput(
  input: SaveScheduledTransactionInput,
  accountsById: ReadonlyMap<string, AccountRecord>,
  categoriesById: ReadonlyMap<string, CategoryRecord>,
  options: { readonly allowArchivedExistingIds?: ReadonlySet<string> } = {}
): NormalizedSaveScheduleInput {
  const title = input.title.trim();
  if (title.length === 0 || title.length > 100) {
    throw new ValidationError('Schedule title must be between 1 and 100 characters.');
  }

  const amountMinor = toPositiveMinorUnits(input.amountMinor);
  const startDate = parseLocalDate(input.startDate);
  let endDate: LocalDate | null = null;
  if (input.endDate) {
    endDate = parseLocalDate(input.endDate);
    if (compareLocalDates(endDate, startDate) < 0) {
      throw new ValidationError('Schedule end date cannot be earlier than start date.');
    }
  }

  const intervalCount = input.intervalCount ?? 1;
  if (!Number.isInteger(intervalCount) || intervalCount < 1 || intervalCount > 365) {
    throw new ValidationError('Recurrence interval must be a whole number between 1 and 365.');
  }

  const reminderDaysBefore = input.reminderDaysBefore ?? 0;
  if (!Number.isInteger(reminderDaysBefore) || reminderDaysBefore < 0 || reminderDaysBefore > 30) {
    throw new ValidationError('Reminder lead days must be between 0 and 30.');
  }

  const account = accountsById.get(input.accountId.trim());
  if (!account) {
    throw new ValidationError('Select a valid source account.');
  }
  const allowSet = options.allowArchivedExistingIds ?? new Set<string>();
  if (account.isArchived && !allowSet.has(account.id)) {
    throw new DomainRuleError(`Archived account "${account.name}" cannot be used for active schedules.`);
  }

  let toAccountId: string | null = null;
  let categoryId: string | null = null;
  let subcategoryId: string | null = null;

  if (input.txType === 'TRANSFER') {
    const destId = input.toAccountId?.trim() ?? '';
    const toAccount = destId ? accountsById.get(destId) : undefined;
    if (!toAccount) {
      throw new ValidationError('Select a destination account for scheduled transfer.');
    }
    if (toAccount.id === account.id) {
      throw new ValidationError('Source and destination accounts must be different.');
    }
    if (toAccount.isArchived && !allowSet.has(toAccount.id)) {
      throw new DomainRuleError(
        `Archived destination account "${toAccount.name}" cannot be used for active schedules.`
      );
    }
    if (toAccount.currencyCode !== account.currencyCode) {
      throw new ValidationError(
        'Scheduled transfers require matching source and destination currencies.'
      );
    }
    toAccountId = toAccount.id;
  } else {
    const catId = input.categoryId?.trim() ?? '';
    const category = catId ? categoriesById.get(catId) : undefined;
    if (!category) {
      throw new ValidationError(`Select a valid ${input.txType.toLowerCase()} category.`);
    }
    if (category.txType !== input.txType) {
      throw new ValidationError(`Category "${category.name}" does not match ${input.txType}.`);
    }
    if (category.isArchived && !allowSet.has(category.id)) {
      throw new DomainRuleError(`Archived category "${category.name}" cannot be selected.`);
    }
    categoryId = category.id;

    if (input.subcategoryId && input.subcategoryId.trim().length > 0) {
      const sub = categoriesById.get(input.subcategoryId.trim());
      if (!sub || sub.parentId !== category.id || sub.txType !== input.txType) {
        throw new ValidationError('Selected subcategory does not belong to the chosen category.');
      }
      if (sub.isArchived && !allowSet.has(sub.id)) {
        throw new DomainRuleError(`Archived subcategory "${sub.name}" cannot be selected.`);
      }
      subcategoryId = sub.id;
    }
  }

  const dayOfMonth =
    input.frequency === 'MONTHLY' || input.frequency === 'YEARLY'
      ? resolveAnchorDayOfMonth(startDate, input.dayOfMonth)
      : null;

  const trimmedNotes = input.notes ? input.notes.trim() : '';
  if (trimmedNotes.length > 500) {
    throw new ValidationError('Notes must be 500 characters or fewer.');
  }

  return {
    title,
    txType: input.txType,
    amountMinor,
    accountId: account.id,
    toAccountId,
    categoryId,
    subcategoryId,
    frequency: input.frequency,
    intervalCount,
    dayOfMonth,
    startDate,
    endDate,
    nextDueDate: startDate,
    executionMode: input.executionMode,
    reminderDaysBefore,
    notes: trimmedNotes.length > 0 ? trimmedNotes : null,
  };
}
