import {
  compareLocalDates,
  parseLocalDate,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import {
  subtractMinorUnits,
  toMoneyMinorUnits,
  toNonNegativeMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import type { AccountRecord, AccountType } from '@features/accounts/domain/AccountPolicy';
import type { ContactRecord } from '@features/contacts/domain/ContactPolicy';

export type DebtDirection = 'LENDING' | 'BORROWING';
export type DebtStatus = 'OPEN' | 'PARTIALLY_REPAID' | 'SETTLED';

export interface DebtRecord {
  readonly id: string;
  readonly contactId: string;
  readonly contactName: string;
  readonly contactIsArchived: boolean;
  readonly direction: DebtDirection;
  readonly principalMinor: MoneyMinorUnits;
  readonly remainingMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly accountId: string;
  readonly accountName: string;
  readonly accountType: AccountType;
  readonly accountIsArchived: boolean;
  readonly principalTxId: string;
  readonly debtDate: LocalDate;
  readonly dueDate: LocalDate | null;
  readonly status: DebtStatus;
  readonly note: string | null;
  readonly deletedAtUtc: UtcIsoTimestamp | null;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export interface DebtRepaymentRecord {
  readonly id: string;
  readonly debtId: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly currencyCode: string;
  readonly accountId: string;
  readonly accountName: string;
  readonly accountType: AccountType;
  readonly accountIsArchived: boolean;
  readonly ledgerTxId: string;
  readonly repaymentDate: LocalDate;
  readonly note: string | null;
  readonly deletedAtUtc: UtcIsoTimestamp | null;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
}

export interface CreateDebtInput {
  readonly contactId: string;
  readonly direction: DebtDirection;
  readonly principalMinor: MoneyMinorUnits;
  readonly accountId: string;
  readonly debtDate: LocalDate;
  readonly dueDate?: LocalDate | null;
  readonly note?: string | null;
}

export interface RecordDebtRepaymentInput {
  readonly debtId: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId: string;
  readonly repaymentDate: LocalDate;
  readonly note?: string | null;
}

export interface UpdateDebtRepaymentInput {
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId: string;
  readonly repaymentDate: LocalDate;
  readonly note?: string | null;
}

export function computeDebtStatus(
  principalMinor: MoneyMinorUnits,
  remainingMinor: MoneyMinorUnits
): DebtStatus {
  const principal = toPositiveMinorUnits(principalMinor);
  const remaining = toNonNegativeMinorUnits(remainingMinor);
  if (remaining === 0) {
    return 'SETTLED';
  }
  if (remaining >= principal) {
    return 'OPEN';
  }
  return 'PARTIALLY_REPAID';
}

export function validateCreateDebtInput(params: {
  readonly input: CreateDebtInput;
  readonly contact: ContactRecord | null;
  readonly account: AccountRecord | null;
}): {
  readonly contact: ContactRecord;
  readonly account: AccountRecord;
  readonly direction: DebtDirection;
  readonly principalMinor: MoneyMinorUnits;
  readonly debtDate: LocalDate;
  readonly dueDate: LocalDate | null;
  readonly note: string | null;
} {
  const { input, contact, account } = params;
  if (!contact) {
    throw new ValidationError('Select a valid contact.');
  }
  if (contact.isArchived) {
    throw new DomainRuleError(
      `Archived contact "${contact.name}" cannot be used for a new debt (BR-FIN-010).`
    );
  }

  if (!account) {
    throw new ValidationError('Select a valid account.');
  }
  if (account.isArchived) {
    throw new DomainRuleError(
      `Archived account "${account.name}" cannot be used for a new debt (BR-FIN-010).`
    );
  }
  if (account.accountType === 'CREDIT_CARD') {
    throw new ValidationError(
      'Debts must be issued from or deposited into a Bank or Cash/Wallet account.'
    );
  }

  const principalMinor = toPositiveMinorUnits(input.principalMinor);
  const debtDate = parseLocalDate(input.debtDate);
  let dueDate: LocalDate | null = null;
  if (input.dueDate) {
    dueDate = parseLocalDate(input.dueDate);
    if (compareLocalDates(dueDate, debtDate) < 0) {
      throw new ValidationError('Due date cannot precede the debt date.');
    }
  }

  const rawNote = input.note ? input.note.trim() : '';
  if (rawNote.length > 500) {
    throw new ValidationError('Debt note must be 500 characters or fewer.');
  }

  return {
    contact,
    account,
    direction: input.direction,
    principalMinor,
    debtDate,
    dueDate,
    note: rawNote.length > 0 ? rawNote : null,
  };
}

export function validateDebtRepaymentMutation(params: {
  readonly debt: DebtRecord | null;
  readonly repaymentAccount: AccountRecord | null;
  readonly amountMinor: MoneyMinorUnits;
  readonly repaymentDate: LocalDate;
  readonly note?: string | null;
  readonly priorRepaidToAddBackMinor?: MoneyMinorUnits;
}): {
  readonly debt: DebtRecord;
  readonly repaymentAccount: AccountRecord;
  readonly amountMinor: MoneyMinorUnits;
  readonly nextRemainingMinor: MoneyMinorUnits;
  readonly nextStatus: DebtStatus;
  readonly repaymentDate: LocalDate;
  readonly note: string | null;
} {
  const { debt, repaymentAccount } = params;
  if (!debt || debt.deletedAtUtc !== null) {
    throw new DomainRuleError('Debt record was not found or has been deleted.');
  }

  if (!repaymentAccount) {
    throw new ValidationError('Select a valid repayment account.');
  }
  if (repaymentAccount.isArchived) {
    throw new DomainRuleError(
      `Archived account "${repaymentAccount.name}" cannot be used for repayment (BR-FIN-010).`
    );
  }
  if (repaymentAccount.accountType === 'CREDIT_CARD') {
    throw new ValidationError(
      'Repayments must settle through a Bank or Cash/Wallet account.'
    );
  }
  if (repaymentAccount.currencyCode !== debt.currencyCode) {
    throw new ValidationError(
      `Repayment account must use ${debt.currencyCode} to match this debt (OD-P6-02).`
    );
  }

  const addBack = params.priorRepaidToAddBackMinor ?? toMoneyMinorUnits(0);
  const availableRemaining = toNonNegativeMinorUnits(debt.remainingMinor + addBack);
  if (availableRemaining <= 0) {
    throw new DomainRuleError('This debt is already completely settled.');
  }

  const amountMinor = toPositiveMinorUnits(params.amountMinor);
  if (amountMinor > availableRemaining) {
    throw new DomainRuleError(
      `Repayment exceeds remaining debt balance (${availableRemaining} minor units remaining).`
    );
  }

  const repaymentDate = parseLocalDate(params.repaymentDate);
  if (compareLocalDates(repaymentDate, debt.debtDate) < 0) {
    throw new ValidationError('Repayment date cannot precede the original debt date.');
  }

  const rawNote = params.note ? params.note.trim() : '';
  if (rawNote.length > 500) {
    throw new ValidationError('Repayment note must be 500 characters or fewer.');
  }

  const nextRemainingMinor = subtractMinorUnits(availableRemaining, amountMinor);
  const nextStatus = computeDebtStatus(debt.principalMinor, nextRemainingMinor);

  return {
    debt,
    repaymentAccount,
    amountMinor,
    nextRemainingMinor,
    nextStatus,
    repaymentDate,
    note: rawNote.length > 0 ? rawNote : null,
  };
}

export function resolvePrincipalTxType(direction: DebtDirection): 'DEBT_LEND' | 'DEBT_BORROW' {
  return direction === 'LENDING' ? 'DEBT_LEND' : 'DEBT_BORROW';
}

export function resolveRepaymentTxType(
  direction: DebtDirection
): 'DEBT_REPAY_IN' | 'DEBT_REPAY_OUT' {
  return direction === 'LENDING' ? 'DEBT_REPAY_IN' : 'DEBT_REPAY_OUT';
}
