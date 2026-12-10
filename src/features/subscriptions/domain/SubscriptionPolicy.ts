import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  parseLocalDate,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import {
  addMinorUnits,
  roundHalfUpBigInt,
  toMoneyMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import type { AccountRecord, AccountType } from '@features/accounts/domain/AccountPolicy';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import {
  resolveCurrentValuationRate,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';

export type SubscriptionBillingCycle = 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type SubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'CANCELLED';

export interface SubscriptionRecord {
  readonly id: string;
  readonly serviceName: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly billingCycle: SubscriptionBillingCycle;
  readonly accountId: string;
  readonly accountName: string;
  readonly accountType: AccountType;
  readonly accountIsArchived: boolean;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly categoryIsArchived: boolean;
  readonly scheduledTransactionId: string | null;
  readonly nextBillingDate: LocalDate;
  readonly status: SubscriptionStatus;
  readonly reminderDaysBefore: number;
  readonly notes: string | null;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export interface SaveSubscriptionInput {
  readonly serviceName: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly billingCycle: SubscriptionBillingCycle;
  readonly accountId: string;
  readonly categoryId: string;
  readonly nextBillingDate: LocalDate;
  readonly reminderDaysBefore?: number;
  readonly notes?: string | null;
}

export interface NormalizedSaveSubscriptionInput {
  readonly serviceName: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly billingCycle: SubscriptionBillingCycle;
  readonly accountId: string;
  readonly categoryId: string;
  readonly nextBillingDate: LocalDate;
  readonly reminderDaysBefore: number;
  readonly notes: string | null;
}

export interface SubscriptionNativeBurn {
  readonly currencyCode: string;
  readonly monthlyMinor: MoneyMinorUnits;
}

export interface SubscriptionSpendSummary {
  readonly reportingCurrencyCode: string;
  readonly activeCount: number;
  readonly totalMonthlyNormalizedMinor: MoneyMinorUnits | null;
  readonly totalYearlyProjectedMinor: MoneyMinorUnits | null;
  readonly fxUnavailable: boolean;
  readonly missingFxPairs: readonly string[];
  readonly nativeMonthlyByCurrency: readonly SubscriptionNativeBurn[];
}

export function normalizeSubscriptionMonthlyMinor(
  amountMinor: MoneyMinorUnits,
  billingCycle: SubscriptionBillingCycle
): MoneyMinorUnits {
  const amtBig = BigInt(toPositiveMinorUnits(amountMinor));
  switch (billingCycle) {
    case 'WEEKLY':
      return toMoneyMinorUnits(Number(roundHalfUpBigInt(amtBig * 52n, 12n)));
    case 'YEARLY':
      return toMoneyMinorUnits(Number(roundHalfUpBigInt(amtBig, 12n)));
    case 'MONTHLY':
    default:
      return toPositiveMinorUnits(amountMinor);
  }
}

export function computeNextBillingDate(
  currentDate: LocalDate,
  billingCycle: SubscriptionBillingCycle
): LocalDate {
  const valid = parseLocalDate(currentDate);
  const anchor = Number(valid.slice(8, 10));
  switch (billingCycle) {
    case 'WEEKLY':
      return addDaysToLocalDate(valid, 7);
    case 'YEARLY':
      return addMonthsToLocalDate(valid, 12, anchor);
    case 'MONTHLY':
    default:
      return addMonthsToLocalDate(valid, 1, anchor);
  }
}

export function validateSubscriptionInput(
  input: SaveSubscriptionInput,
  accountsById: ReadonlyMap<string, AccountRecord>,
  categoriesById: ReadonlyMap<string, CategoryRecord>,
  options: { readonly allowArchivedExistingIds?: ReadonlySet<string> } = {}
): NormalizedSaveSubscriptionInput {
  const serviceName = input.serviceName.trim();
  if (serviceName.length === 0 || serviceName.length > 80) {
    throw new ValidationError('Service name must be between 1 and 80 characters.');
  }

  const amountMinor = toPositiveMinorUnits(input.amountMinor);
  const nextBillingDate = parseLocalDate(input.nextBillingDate);

  const reminderDaysBefore = input.reminderDaysBefore ?? 2;
  if (!Number.isInteger(reminderDaysBefore) || reminderDaysBefore < 0 || reminderDaysBefore > 30) {
    throw new ValidationError('Reminder lead days must be between 0 and 30.');
  }

  const allowSet = options.allowArchivedExistingIds ?? new Set<string>();
  const account = accountsById.get(input.accountId.trim());
  if (!account) {
    throw new ValidationError('Select a valid payment account.');
  }
  if (account.isArchived && !allowSet.has(account.id)) {
    throw new DomainRuleError(
      `Archived account "${account.name}" cannot be linked to an active subscription.`
    );
  }

  const category = categoriesById.get(input.categoryId.trim());
  if (!category) {
    throw new ValidationError('Select an Expense category for this subscription.');
  }
  if (category.txType !== 'EXPENSE') {
    throw new ValidationError('Subscriptions must use an Expense category.');
  }
  if (category.isArchived && !allowSet.has(category.id)) {
    throw new DomainRuleError(
      `Archived category "${category.name}" cannot be linked to a subscription.`
    );
  }

  const trimmedNotes = input.notes ? input.notes.trim() : '';
  if (trimmedNotes.length > 500) {
    throw new ValidationError('Notes must be 500 characters or fewer.');
  }

  return {
    serviceName,
    amountMinor,
    billingCycle: input.billingCycle,
    accountId: account.id,
    categoryId: category.id,
    nextBillingDate,
    reminderDaysBefore,
    notes: trimmedNotes.length > 0 ? trimmedNotes : null,
  };
}

export function evaluateSubscriptionSpendSummary(params: {
  readonly subscriptions: readonly SubscriptionRecord[];
  readonly reportingCurrencyCode: string;
  readonly fxRates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}): SubscriptionSpendSummary {
  const active = params.subscriptions.filter((s) => s.status === 'ACTIVE');
  const nativeMap = new Map<string, MoneyMinorUnits>();
  let consolidatedMonthly = toMoneyMinorUnits(0);
  let fxUnavailable = false;
  const missingPairs = new Set<string>();

  for (const sub of active) {
    const monthlyNative = normalizeSubscriptionMonthlyMinor(sub.amountMinor, sub.billingCycle);
    nativeMap.set(
      sub.currencyCode,
      addMinorUnits(nativeMap.get(sub.currencyCode) ?? toMoneyMinorUnits(0), monthlyNative)
    );

    if (sub.currencyCode === params.reportingCurrencyCode) {
      consolidatedMonthly = addMinorUnits(consolidatedMonthly, monthlyNative);
      continue;
    }

    const rateRes = resolveCurrentValuationRate({
      fromCurrencyCode: sub.currencyCode,
      toCurrencyCode: params.reportingCurrencyCode,
      rates: params.fxRates,
      referenceNowUtc: params.referenceNowUtc,
    });
    if (!rateRes.available) {
      fxUnavailable = true;
      missingPairs.add(`${sub.currencyCode}/${params.reportingCurrencyCode}`);
      continue;
    }

    const convertedMonthly = toMoneyMinorUnits(
      Number(
        roundHalfUpBigInt(
          BigInt(monthlyNative) * rateRes.rateNumerator,
          rateRes.rateDenominator
        )
      )
    );
    consolidatedMonthly = addMinorUnits(consolidatedMonthly, convertedMonthly);
  }

  return {
    reportingCurrencyCode: params.reportingCurrencyCode,
    activeCount: active.length,
    totalMonthlyNormalizedMinor: fxUnavailable ? null : consolidatedMonthly,
    totalYearlyProjectedMinor: fxUnavailable
      ? null
      : toMoneyMinorUnits(consolidatedMonthly * 12),
    fxUnavailable,
    missingFxPairs: Array.from(missingPairs).sort(),
    nativeMonthlyByCurrency: Array.from(nativeMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currencyCode, monthlyMinor]) => ({ currencyCode, monthlyMinor })),
  };
}
