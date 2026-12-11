import {
  compareLocalDates,
  parseLocalDate,
  todayLocalDate,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import {
  addMinorUnits,
  convertMinorUnitsByRate,
  getCurrencyMinorUnitsDecimals,
  roundHalfUpBigInt,
  subtractMinorUnits,
  toMoneyMinorUnits,
  toNonNegativeMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import {
  resolveCurrentValuationRate,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';

export type GoalStatus = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
export type GoalContributionDirection = 'CONTRIBUTION' | 'WITHDRAWAL';

export interface SavingsGoalRecord {
  readonly id: string;
  readonly name: string;
  readonly targetMinor: MoneyMinorUnits;
  readonly savedMinor: MoneyMinorUnits;
  readonly remainingMinor: MoneyMinorUnits;
  readonly progressPct: number;
  readonly currencyCode: string;
  readonly targetDate: LocalDate | null;
  readonly linkedAccountId: string | null;
  readonly linkedAccountName: string | null;
  readonly linkedAccountIsArchived: boolean;
  readonly iconName: string;
  readonly colorHex: string;
  readonly status: GoalStatus;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export interface GoalContributionRecord {
  readonly id: string;
  readonly goalId: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly direction: GoalContributionDirection;
  readonly accountId: string | null;
  readonly accountName: string | null;
  readonly accountCurrencyCode: string | null;
  readonly contributionDate: LocalDate;
  readonly note: string | null;
  readonly createdAtUtc: UtcIsoTimestamp;
}

export interface SaveGoalInput {
  readonly name: string;
  readonly targetMinor: MoneyMinorUnits;
  readonly targetDate?: LocalDate | null;
  readonly linkedAccountId?: string | null;
  readonly iconName?: string;
  readonly colorHex?: string;
}

export interface RecordGoalContributionInput {
  readonly goalId: string;
  readonly direction: GoalContributionDirection;
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId?: string | null;
  readonly contributionDate?: LocalDate;
  readonly note?: string | null;
}

export interface GoalsNativeCurrencyTotal {
  readonly currencyCode: string;
  readonly targetMinor: MoneyMinorUnits;
  readonly savedMinor: MoneyMinorUnits;
}

export interface GoalsOverviewSummary {
  readonly reportingCurrencyCode: string;
  readonly activeCount: number;
  readonly completedCount: number;
  readonly totalTargetMinor: MoneyMinorUnits | null;
  readonly totalSavedMinor: MoneyMinorUnits | null;
  readonly fxUnavailable: boolean;
  readonly missingFxPairs: readonly string[];
  readonly nativeByCurrency: readonly GoalsNativeCurrencyTotal[];
}

/**
 * OD-P7-01 Option A: Derive goal currency from linked_account_id or reportingCurrencyCode when unlinked.
 */
export function resolveGoalCurrencyCode(
  linkedAccountCurrency: string | null | undefined,
  reportingCurrencyCode: string
): string {
  return linkedAccountCurrency && linkedAccountCurrency.trim().length === 3
    ? linkedAccountCurrency.trim().toUpperCase()
    : reportingCurrencyCode.trim().toUpperCase();
}

export function computeGoalProgressPct(
  savedMinor: MoneyMinorUnits,
  targetMinor: MoneyMinorUnits
): number {
  if (targetMinor <= 0 || savedMinor <= 0) {
    return 0;
  }
  const pct = Number(roundHalfUpBigInt(BigInt(savedMinor) * 100n, BigInt(targetMinor)));
  return Math.max(0, Math.min(100, pct));
}

export function resolveGoalStatusForSaved(
  savedMinor: MoneyMinorUnits,
  targetMinor: MoneyMinorUnits,
  currentStatus: GoalStatus
): GoalStatus {
  if (currentStatus === 'ARCHIVED') {
    return 'ARCHIVED';
  }
  return savedMinor >= targetMinor ? 'COMPLETED' : 'ACTIVE';
}

export function validateSaveGoalInput(
  input: SaveGoalInput,
  accountsById: ReadonlyMap<string, AccountRecord>,
  options: { readonly allowArchivedAccountId?: string | null } = {}
): {
  readonly name: string;
  readonly targetMinor: MoneyMinorUnits;
  readonly targetDate: LocalDate | null;
  readonly linkedAccountId: string | null;
  readonly iconName: string;
  readonly colorHex: string;
} {
  const name = input.name.trim();
  if (name.length === 0 || name.length > 80) {
    throw new ValidationError('Goal name must be between 1 and 80 characters.');
  }

  const targetMinor = toPositiveMinorUnits(input.targetMinor);
  const targetDate = input.targetDate ? parseLocalDate(input.targetDate) : null;

  let linkedAccountId: string | null = null;
  const rawAccId = input.linkedAccountId?.trim() ?? '';
  if (rawAccId.length > 0) {
    const account = accountsById.get(rawAccId);
    if (!account) {
      throw new ValidationError('Selected linked account was not found.');
    }
    if (account.accountType === 'CREDIT_CARD') {
      throw new ValidationError('Savings goals cannot link to a credit card account.');
    }
    if (account.isArchived && options.allowArchivedAccountId !== account.id) {
      throw new DomainRuleError(
        `Archived account "${account.name}" cannot be linked to a savings goal.`
      );
    }
    linkedAccountId = account.id;
  }

  return {
    name,
    targetMinor,
    targetDate,
    linkedAccountId,
    iconName: input.iconName?.trim() || 'target',
    colorHex: input.colorHex?.trim() || '#7C3AED',
  };
}

export function validateGoalContributionMutation(params: {
  readonly goal: SavingsGoalRecord | null;
  readonly input: RecordGoalContributionInput;
  readonly accountsById: ReadonlyMap<string, AccountRecord>;
}): {
  readonly goal: SavingsGoalRecord;
  readonly direction: GoalContributionDirection;
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId: string | null;
  readonly contributionDate: LocalDate;
  readonly note: string | null;
  readonly nextSavedMinor: MoneyMinorUnits;
  readonly nextStatus: GoalStatus;
} {
  const { goal, input, accountsById } = params;
  if (!goal) {
    throw new DomainRuleError('Savings goal was not found.');
  }
  if (goal.status === 'ARCHIVED') {
    throw new DomainRuleError('Unarchive this goal before recording contributions or withdrawals.');
  }

  const amountMinor = toPositiveMinorUnits(input.amountMinor);
  if (input.direction === 'WITHDRAWAL' && amountMinor > goal.savedMinor) {
    throw new DomainRuleError('Withdrawal cannot exceed currently saved goal amount (BR-FIN-017).');
  }

  let accountId: string | null = goal.linkedAccountId;
  if (input.accountId !== undefined) {
    const trimmed = input.accountId?.trim() ?? '';
    accountId = trimmed.length > 0 ? trimmed : null;
  }
  if (accountId) {
    const acc = accountsById.get(accountId);
    if (!acc) {
      throw new ValidationError('Selected source account was not found.');
    }
    if (acc.accountType === 'CREDIT_CARD') {
      throw new ValidationError('Goal contributions must come from a Bank or Cash/Wallet account.');
    }
    if (acc.isArchived) {
      throw new DomainRuleError(`Archived account "${acc.name}" cannot be selected.`);
    }
    if (goal.linkedAccountId && acc.currencyCode !== goal.currencyCode) {
      throw new ValidationError(
        `Account currency must match this goal's currency (${goal.currencyCode}).`
      );
    }
  }

  const contributionDate = input.contributionDate
    ? parseLocalDate(input.contributionDate)
    : todayLocalDate();
  if (goal.targetDate && compareLocalDates(contributionDate, '1900-01-01' as LocalDate) < 0) {
    throw new ValidationError('Invalid contribution date.');
  }

  const rawNote = input.note ? input.note.trim() : '';
  if (rawNote.length > 300) {
    throw new ValidationError('Contribution note must be 300 characters or fewer.');
  }

  const nextSavedMinor =
    input.direction === 'CONTRIBUTION'
      ? addMinorUnits(goal.savedMinor, amountMinor)
      : toNonNegativeMinorUnits(subtractMinorUnits(goal.savedMinor, amountMinor));

  const nextStatus = resolveGoalStatusForSaved(nextSavedMinor, goal.targetMinor, goal.status);

  return {
    goal,
    direction: input.direction,
    amountMinor,
    accountId,
    contributionDate,
    note: rawNote.length > 0 ? rawNote : null,
    nextSavedMinor,
    nextStatus,
  };
}

export function summarizeGoalsOverview(params: {
  readonly goals: readonly SavingsGoalRecord[];
  readonly reportingCurrencyCode: string;
  readonly fxRates: readonly FxRateEntry[];
  readonly referenceNowUtc: UtcIsoTimestamp;
}): GoalsOverviewSummary {
  const nonArchived = params.goals.filter((g) => g.status !== 'ARCHIVED');
  const activeCount = nonArchived.filter((g) => g.status === 'ACTIVE').length;
  const completedCount = nonArchived.filter((g) => g.status === 'COMPLETED').length;

  const nativeMap = new Map<
    string,
    { targetMinor: MoneyMinorUnits; savedMinor: MoneyMinorUnits }
  >();
  let totalTargetMinor = toMoneyMinorUnits(0);
  let totalSavedMinor = toMoneyMinorUnits(0);
  let fxUnavailable = false;
  const missingPairs = new Set<string>();

  for (const goal of nonArchived) {
    const existing = nativeMap.get(goal.currencyCode) ?? {
      targetMinor: toMoneyMinorUnits(0),
      savedMinor: toMoneyMinorUnits(0),
    };
    nativeMap.set(goal.currencyCode, {
      targetMinor: addMinorUnits(existing.targetMinor, goal.targetMinor),
      savedMinor: addMinorUnits(existing.savedMinor, goal.savedMinor),
    });

    if (goal.currencyCode === params.reportingCurrencyCode) {
      totalTargetMinor = addMinorUnits(totalTargetMinor, goal.targetMinor);
      totalSavedMinor = addMinorUnits(totalSavedMinor, goal.savedMinor);
      continue;
    }

    const rateRes = resolveCurrentValuationRate({
      fromCurrencyCode: goal.currencyCode,
      toCurrencyCode: params.reportingCurrencyCode,
      rates: params.fxRates,
      referenceNowUtc: params.referenceNowUtc,
    });
    if (!rateRes.available) {
      fxUnavailable = true;
      missingPairs.add(`${goal.currencyCode}/${params.reportingCurrencyCode}`);
      continue;
    }

    const srcDec = getCurrencyMinorUnitsDecimals(goal.currencyCode);
    const dstDec = getCurrencyMinorUnitsDecimals(params.reportingCurrencyCode);
    const rational = {
      numerator: rateRes.rateNumerator,
      denominator: rateRes.rateDenominator,
    };
    totalTargetMinor = addMinorUnits(
      totalTargetMinor,
      convertMinorUnitsByRate(goal.targetMinor, srcDec, dstDec, rational)
    );
    totalSavedMinor = addMinorUnits(
      totalSavedMinor,
      convertMinorUnitsByRate(goal.savedMinor, srcDec, dstDec, rational)
    );
  }

  return {
    reportingCurrencyCode: params.reportingCurrencyCode,
    activeCount,
    completedCount,
    totalTargetMinor: fxUnavailable ? null : totalTargetMinor,
    totalSavedMinor: fxUnavailable ? null : totalSavedMinor,
    fxUnavailable,
    missingFxPairs: Array.from(missingPairs).sort(),
    nativeByCurrency: Array.from(nativeMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currencyCode, v]) => ({
        currencyCode,
        targetMinor: v.targetMinor,
        savedMinor: v.savedMinor,
      })),
  };
}
