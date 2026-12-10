import { z } from 'zod';
import {
  parseLocalDate,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import {
  DomainRuleError,
  FxRateUnavailableError,
  ValidationError,
} from '@core/errors/AppError';
import type { AccountRecord, AccountType } from '@features/accounts/domain/AccountPolicy';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { TransactionFxSnapshotFields } from '@features/fx/domain/FxConversionPolicy';

export type UserEditableTxType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

export type LedgerTxType =
  | 'EXPENSE'
  | 'INCOME'
  | 'TRANSFER'
  | 'REFUND'
  | 'ADJUSTMENT'
  | 'DEBT_LEND'
  | 'DEBT_BORROW'
  | 'DEBT_REPAY_IN'
  | 'DEBT_REPAY_OUT';

export interface TransactionTagSummary {
  readonly id: string;
  readonly name: string;
  readonly colorHex: string | null;
}

export interface TransactionRecord {
  readonly id: string;
  readonly txType: LedgerTxType;
  readonly amountMinor: MoneyMinorUnits;
  readonly signedDeltaMinor: MoneyMinorUnits | null;
  readonly currencyCode: string;
  readonly toAmountMinor: MoneyMinorUnits | null;
  readonly toCurrencyCode: string | null;
  readonly feeMinor: MoneyMinorUnits | null;
  readonly feeCurrencyCode: string | null;
  readonly fxSnapshot: TransactionFxSnapshotFields;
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
  readonly categoryIconName: string | null;
  readonly categoryColorHex: string | null;
  readonly categoryIsArchived: boolean;
  readonly subcategoryId: string | null;
  readonly subcategoryName: string | null;
  readonly subcategoryIsArchived: boolean;
  readonly parentTransactionId: string | null;
  readonly scheduledTransactionId: string | null;
  readonly occurrenceDate: LocalDate | null;
  readonly contactId: string | null;
  readonly debtId: string | null;
  readonly isSplit: boolean;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly title: string | null;
  readonly notes: string | null;
  readonly deletedAtUtc: UtcIsoTimestamp | null;
  readonly createdAtUtc: UtcIsoTimestamp;
  readonly updatedAtUtc: UtcIsoTimestamp;
  readonly tags: readonly TransactionTagSummary[];
}

export type TransactionFormValues = {
  txType: UserEditableTxType;
  amountText: string;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  subcategoryId: string;
  txDate: LocalDate;
  txTime: string;
  title: string;
  notes: string;
};

export interface TransferConfirmationRequirement {
  readonly kind: 'CASH_ADVANCE' | 'CARD_OVERPAYMENT';
  readonly title: string;
  readonly description: string;
}

const LOCAL_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseLocalTimeHHmm(raw: string): string {
  const trimmed = raw.trim();
  if (!LOCAL_TIME_RE.test(trimmed)) {
    throw new ValidationError(`Invalid local time (expected HH:mm): ${raw}`);
  }
  return trimmed;
}

export function nowLocalTimeHHmm(now = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function normalizeOptionalText(
  raw: string | null | undefined,
  maxLength: number,
  fieldLabel: string
): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${fieldLabel} must be at most ${maxLength} characters.`);
  }
  return trimmed;
}

export function buildTransactionFormSchema(currencyCode: string) {
  return z
    .object({
      txType: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
      amountText: z.string().trim().min(1, 'Enter a transaction amount.'),
      accountId: z.string().trim().min(1, 'Select an account.'),
      toAccountId: z.string(),
      categoryId: z.string(),
      subcategoryId: z.string(),
      txDate: z.custom<LocalDate>(
        (val) => {
          if (typeof val !== 'string') return false;
          try {
            parseLocalDate(val);
            return true;
          } catch {
            return false;
          }
        },
        { message: 'Enter a valid transaction date.' }
      ),
      txTime: z.string().refine((val) => LOCAL_TIME_RE.test(val.trim()), {
        message: 'Enter a valid time (HH:mm).',
      }),
      title: z.string().max(200, 'Description cannot exceed 200 characters.'),
      notes: z.string().max(1000, 'Notes cannot exceed 1000 characters.'),
    })
    .superRefine((data, ctx) => {
      try {
        const decimals = getCurrencyMinorUnitsDecimals(currencyCode);
        const parsed = parseMajorAmountToMinorUnits(data.amountText, decimals, false);
        toPositiveMinorUnits(parsed);
      } catch (err) {
        ctx.addIssue({
          code: 'custom',
          path: ['amountText'],
          message:
            err instanceof Error ? err.message : 'Enter a valid positive transaction amount.',
        });
      }

      if (data.txType === 'TRANSFER') {
        if (!data.toAccountId.trim()) {
          ctx.addIssue({
            code: 'custom',
            path: ['toAccountId'],
            message: 'Select a destination account.',
          });
        } else if (data.toAccountId.trim() === data.accountId.trim()) {
          ctx.addIssue({
            code: 'custom',
            path: ['toAccountId'],
            message: 'Source and destination accounts must be different.',
          });
        }
      } else if (!data.categoryId.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['categoryId'],
          message: `Select ${data.txType === 'INCOME' ? 'an income' : 'an expense'} category.`,
        });
      }
    });
}

export function formatMinorUnitsForInput(minor: MoneyMinorUnits, currencyCode: string): string {
  const decimals = getCurrencyMinorUnitsDecimals(currencyCode);
  const abs = Math.abs(minor);
  if (decimals === 0) {
    return String(abs);
  }
  const factor = 10 ** decimals;
  const whole = Math.floor(abs / factor);
  const frac = String(abs % factor).padStart(decimals, '0');
  return `${whole}.${frac}`;
}

export function validateAccountForTransaction(
  account: AccountRecord | null,
  label: string,
  allowedArchivedAccountId?: string | null
): AccountRecord {
  if (!account) {
    throw new ValidationError(`${label} was not found.`);
  }
  if (account.isArchived && account.id !== allowedArchivedAccountId) {
    throw new DomainRuleError(`Archived account "${account.name}" cannot be used for new transactions.`);
  }
  return account;
}

export function validateCategoriesForTransaction(
  txType: 'EXPENSE' | 'INCOME',
  category: CategoryRecord | null,
  subcategory: CategoryRecord | null,
  allowedArchivedCategoryIds: {
    readonly categoryId?: string | null;
    readonly subcategoryId?: string | null;
  } = {}
): void {
  if (!category) {
    throw new ValidationError(`Select a valid ${txType.toLowerCase()} category.`);
  }
  if (category.txType !== txType) {
    throw new ValidationError(
      `Category "${category.name}" belongs to ${category.txType}, not ${txType}.`
    );
  }
  if (category.parentId !== null) {
    throw new ValidationError(`Category "${category.name}" is a subcategory and cannot be root.`);
  }
  if (category.isArchived && category.id !== allowedArchivedCategoryIds.categoryId) {
    throw new DomainRuleError(
      `Archived category "${category.name}" cannot be selected for active entries.`
    );
  }

  if (subcategory) {
    if (subcategory.parentId !== category.id) {
      throw new ValidationError(
        `Subcategory "${subcategory.name}" does not belong to "${category.name}".`
      );
    }
    if (subcategory.txType !== txType) {
      throw new ValidationError(
        `Subcategory "${subcategory.name}" belongs to ${subcategory.txType}, not ${txType}.`
      );
    }
    if (
      subcategory.isArchived &&
      subcategory.id !== allowedArchivedCategoryIds.subcategoryId
    ) {
      throw new DomainRuleError(
        `Archived subcategory "${subcategory.name}" cannot be selected for active entries.`
      );
    }
  }
}

export function detectTransferConfirmations(
  fromAccount: AccountRecord,
  toAccount: AccountRecord,
  amountMinor: MoneyMinorUnits,
  formatAmount: (minor: MoneyMinorUnits, currencyCode: string) => string,
  options?: { readonly toAmountMinor?: MoneyMinorUnits | null; readonly feeMinor?: MoneyMinorUnits | null }
): TransferConfirmationRequirement[] {
  const requirements: TransferConfirmationRequirement[] = [];
  const totalSourceDebit = (amountMinor + (options?.feeMinor ?? 0)) as MoneyMinorUnits;
  const effectiveDestAmount = options?.toAmountMinor ?? amountMinor;
  if (fromAccount.accountType === 'CREDIT_CARD') {
    requirements.push({
      kind: 'CASH_ADVANCE',
      title: 'Confirm Credit Card Cash Advance',
      description: `Transferring ${formatAmount(totalSourceDebit, fromAccount.currencyCode)} from "${fromAccount.name}" will increase your card outstanding balance (cash advance). Continue?`,
    });
  }
  if (toAccount.accountType === 'CREDIT_CARD' && effectiveDestAmount > toAccount.outstandingMinor) {
    requirements.push({
      kind: 'CARD_OVERPAYMENT',
      title: 'Confirm Card Overpayment',
      description: `Payment ${formatAmount(effectiveDestAmount, toAccount.currencyCode)} exceeds current outstanding (${formatAmount(toAccount.outstandingMinor, toAccount.currencyCode)}) on "${toAccount.name}", creating a credit surplus.`,
    });
  }
  return requirements;
}

export function assertTransferEligibility(params: {
  fromAccount: AccountRecord;
  toAccount: AccountRecord;
  amountMinor: MoneyMinorUnits;
  toAmountMinor?: MoneyMinorUnits | null;
  confirmCashAdvance?: boolean;
  confirmOverpayment?: boolean;
}): void {
  const {
    fromAccount,
    toAccount,
    amountMinor,
    toAmountMinor,
    confirmCashAdvance,
    confirmOverpayment,
  } = params;

  if (fromAccount.id === toAccount.id) {
    throw new ValidationError('Source and destination accounts must be different.');
  }

  const isCrossCurrency = fromAccount.currencyCode !== toAccount.currencyCode;
  if (isCrossCurrency && (!toAmountMinor || toAmountMinor <= 0)) {
    throw new FxRateUnavailableError(
      fromAccount.currencyCode,
      toAccount.currencyCode,
      `Enter a valid exchange rate or destination amount for cross-currency transfer (${fromAccount.currencyCode} -> ${toAccount.currencyCode}).`
    );
  }

  const effectiveDestAmount = toAmountMinor ?? amountMinor;

  if (fromAccount.accountType === 'CREDIT_CARD' && !confirmCashAdvance) {
    throw new DomainRuleError(
      'Transfers from a Credit Card require explicit cash-advance confirmation (BR-FIN-016).'
    );
  }

  if (
    toAccount.accountType === 'CREDIT_CARD' &&
    effectiveDestAmount > toAccount.outstandingMinor &&
    !confirmOverpayment
  ) {
    throw new DomainRuleError(
      'Payment exceeding credit card outstanding requires explicit overpayment confirmation (BR-FIN-003).'
    );
  }
}

export function getDisplayTitleForTransaction(tx: Pick<TransactionRecord, 'txType' | 'title' | 'categoryName' | 'subcategoryName' | 'accountName' | 'toAccountName'>): string {
  if (tx.title && tx.title.trim().length > 0) {
    return tx.title.trim();
  }
  if (tx.txType === 'TRANSFER') {
    return tx.toAccountName ? `Transfer to ${tx.toAccountName}` : 'Account Transfer';
  }
  if (tx.subcategoryName) {
    return tx.subcategoryName;
  }
  if (tx.categoryName) {
    return tx.categoryName;
  }
  return tx.txType === 'INCOME' ? 'Income' : 'Expense';
}
