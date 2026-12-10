import { z } from 'zod';
import {
  parseLocalDate,
  type LocalDate,
  type UtcIsoTimestamp,
} from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  toMoneyMinorUnits,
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

export interface TransactionSplitRecord {
  readonly id: string;
  readonly transactionId: string;
  readonly categoryId: string;
  readonly categoryName: string | null;
  readonly categoryIconName: string | null;
  readonly categoryColorHex: string | null;
  readonly categoryIsArchived: boolean;
  readonly subcategoryId: string | null;
  readonly subcategoryName: string | null;
  readonly subcategoryIsArchived: boolean;
  readonly amountMinor: MoneyMinorUnits;
  readonly note: string | null;
  readonly createdAtUtc: UtcIsoTimestamp;
}

export interface SaveSplitItemInput {
  readonly categoryId: string;
  readonly subcategoryId?: string | null;
  readonly amountMinor: MoneyMinorUnits;
  readonly note?: string | null;
}

export interface NormalizedSplitItem {
  readonly categoryId: string;
  readonly subcategoryId: string | null;
  readonly amountMinor: MoneyMinorUnits;
  readonly note: string | null;
}

export interface SplitDraftRow {
  readonly key: string;
  readonly categoryId: string;
  readonly subcategoryId: string;
  readonly amountText: string;
  readonly note: string;
}

export interface EvaluatedSplitDraftResult {
  readonly totalSplitBig: bigint;
  readonly remainingBig: bigint | null;
  readonly rowErrors: Readonly<Record<string, string>>;
  readonly parsedItems: SaveSplitItemInput[];
  readonly summaryError: string | null;
}

export function createEmptySplitDraftRow(indexHint: number): SplitDraftRow {
  return {
    key: `split_draft_${Date.now()}_${indexHint}_${Math.random().toString(36).slice(2, 7)}`,
    categoryId: '',
    subcategoryId: '',
    amountText: '',
    note: '',
  };
}

export function evaluateSplitDraftRows(params: {
  readonly rows: readonly SplitDraftRow[];
  readonly parentAmountMinor: MoneyMinorUnits | null;
  readonly currencyCode: string;
  readonly formatAmount: (minor: MoneyMinorUnits, currencyCode: string) => string;
}): EvaluatedSplitDraftResult {
  const decimals = getCurrencyMinorUnitsDecimals(params.currencyCode);
  const rowErrors: Record<string, string> = {};
  const seenPairs = new Set<string>();
  const parsedItems: SaveSplitItemInput[] = [];
  let totalSplitBig = 0n;

  for (let i = 0; i < params.rows.length; i += 1) {
    const row = params.rows[i];
    const rowNum = i + 1;
    const trimmedCat = row.categoryId.trim();
    const trimmedSub = row.subcategoryId.trim();

    if (!trimmedCat) {
      rowErrors[row.key] = `Split #${rowNum}: Select a category.`;
    } else {
      const pairKey = `${trimmedCat}::${trimmedSub}`;
      if (seenPairs.has(pairKey)) {
        rowErrors[row.key] = `Split #${rowNum}: Duplicate category selection.`;
      } else {
        seenPairs.add(pairKey);
      }
    }

    let parsedAmount: MoneyMinorUnits | null = null;
    const rawAmount = row.amountText.trim();
    if (!rawAmount) {
      rowErrors[row.key] = rowErrors[row.key] ?? `Split #${rowNum}: Enter an amount > 0.`;
    } else {
      try {
        const minor = parseMajorAmountToMinorUnits(rawAmount, decimals, false);
        if (minor <= 0) {
          rowErrors[row.key] = rowErrors[row.key] ?? `Split #${rowNum}: Amount must be > 0.`;
        } else {
          parsedAmount = minor;
          totalSplitBig += BigInt(minor);
        }
      } catch (err) {
        rowErrors[row.key] =
          rowErrors[row.key] ??
          (err instanceof Error ? err.message : `Split #${rowNum}: Invalid amount.`);
      }
    }

    if (trimmedCat && parsedAmount && !rowErrors[row.key]) {
      parsedItems.push({
        categoryId: trimmedCat,
        subcategoryId: trimmedSub || null,
        amountMinor: parsedAmount,
        note: row.note.trim() || null,
      });
    }
  }

  let summaryError: string | null = null;
  if (params.rows.length < 2) {
    summaryError = 'Add at least 2 split rows.';
  } else if (params.parentAmountMinor === null || params.parentAmountMinor <= 0) {
    summaryError = 'Enter a valid expense amount above first.';
  } else if (Object.keys(rowErrors).length === 0) {
    const remainingBig = BigInt(params.parentAmountMinor) - totalSplitBig;
    if (remainingBig > 0n) {
      const diffMinor = toMoneyMinorUnits(Number(remainingBig));
      summaryError = `Remaining unallocated: ${params.formatAmount(diffMinor, params.currencyCode)}`;
    } else if (remainingBig < 0n) {
      const overMinor = toMoneyMinorUnits(Number(-remainingBig));
      summaryError = `Overallocated by ${params.formatAmount(overMinor, params.currencyCode)}`;
    }
  } else {
    summaryError = Object.values(rowErrors)[0] ?? 'Complete all split rows.';
  }

  const remainingBig =
    params.parentAmountMinor !== null && params.parentAmountMinor > 0
      ? BigInt(params.parentAmountMinor) - totalSplitBig
      : null;

  return {
    totalSplitBig,
    remainingBig,
    rowErrors,
    parsedItems,
    summaryError,
  };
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
  readonly splits: readonly TransactionSplitRecord[];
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

export function buildTransactionFormSchema(
  currencyCode: string,
  options?: { readonly isSplit?: boolean }
) {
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
      } else if (!(options?.isSplit && data.txType === 'EXPENSE') && !data.categoryId.trim()) {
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

export function validateSplitExpenseItems(params: {
  readonly txType: UserEditableTxType;
  readonly parentAmountMinor: MoneyMinorUnits;
  readonly items: readonly SaveSplitItemInput[];
  readonly categoriesById: ReadonlyMap<string, CategoryRecord>;
  readonly allowedArchivedCategoryIds?: ReadonlySet<string>;
}): NormalizedSplitItem[] {
  if (params.txType !== 'EXPENSE') {
    throw new ValidationError('Only expense transactions can be split across categories.');
  }
  if (params.items.length < 2) {
    throw new ValidationError('Add at least 2 split rows.');
  }

  const seenPairs = new Set<string>();
  const normalized: NormalizedSplitItem[] = [];
  let sumBig = 0n;

  for (let i = 0; i < params.items.length; i += 1) {
    const raw = params.items[i];
    const rowLabel = `Split #${i + 1}`;
    const categoryId = raw.categoryId.trim();
    if (!categoryId) {
      throw new ValidationError(`${rowLabel}: Select an expense category.`);
    }
    const category = params.categoriesById.get(categoryId) ?? null;
    const subcategoryId = raw.subcategoryId?.trim() || null;
    const subcategory = subcategoryId ? params.categoriesById.get(subcategoryId) ?? null : null;

    if (subcategoryId && !subcategory) {
      throw new ValidationError(`${rowLabel}: Selected subcategory was not found.`);
    }

    const allowedCat = params.allowedArchivedCategoryIds?.has(categoryId) ? categoryId : null;
    const allowedSub =
      subcategoryId && params.allowedArchivedCategoryIds?.has(subcategoryId)
        ? subcategoryId
        : null;

    validateCategoriesForTransaction('EXPENSE', category, subcategory, {
      categoryId: allowedCat,
      subcategoryId: allowedSub,
    });

    const pairKey = `${categoryId}::${subcategoryId ?? ''}`;
    if (seenPairs.has(pairKey)) {
      throw new ValidationError(
        `${rowLabel}: Duplicate category selection. Combine rows with the same category or choose distinct subcategories.`
      );
    }
    seenPairs.add(pairKey);

    let splitAmount: MoneyMinorUnits;
    try {
      splitAmount = toPositiveMinorUnits(raw.amountMinor);
    } catch {
      throw new ValidationError(`${rowLabel}: Amount must be greater than 0.`);
    }

    const note = normalizeOptionalText(raw.note, 200, `${rowLabel} note`);
    sumBig += BigInt(splitAmount);
    normalized.push({
      categoryId,
      subcategoryId,
      amountMinor: splitAmount,
      note,
    });
  }

  const parentBig = BigInt(toPositiveMinorUnits(params.parentAmountMinor));
  if (sumBig !== parentBig) {
    throw new ValidationError(
      'Split amounts must equal the total expense amount (BR-FIN-014).'
    );
  }

  return normalized;
}

export interface RecordRefundInput {
  readonly parentTransactionId: string;
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId: string;
  readonly targetCategoryId?: string | null;
  readonly targetSubcategoryId?: string | null;
  readonly isFullReceiptRefund?: boolean;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly notes?: string | null;
}

export interface ValidatedRefundAllocation {
  readonly amountMinor: MoneyMinorUnits;
  readonly remainingBeforeRefundMinor: MoneyMinorUnits;
  readonly remainingAfterRefundMinor: MoneyMinorUnits;
  readonly categoryId: string | null;
  readonly subcategoryId: string | null;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly notes: string | null;
}

export function validateRefundCreation(params: {
  readonly parent: TransactionRecord | null;
  readonly activePriorRefundTotalMinor: MoneyMinorUnits;
  readonly refundAccount: AccountRecord | null;
  readonly input: RecordRefundInput;
}): ValidatedRefundAllocation {
  const { parent, activePriorRefundTotalMinor, refundAccount, input } = params;
  if (!parent || parent.deletedAtUtc !== null) {
    throw new DomainRuleError('Original expense transaction was not found or was deleted.');
  }
  if (parent.txType !== 'EXPENSE') {
    throw new DomainRuleError('Refunds can only be recorded against expense transactions.');
  }

  const remainingBeforeBig = BigInt(parent.amountMinor) - BigInt(activePriorRefundTotalMinor);
  if (remainingBeforeBig <= 0n) {
    throw new DomainRuleError('This expense has already been fully refunded.');
  }
  const remainingBeforeRefundMinor = toPositiveMinorUnits(Number(remainingBeforeBig));

  const amountMinor = toPositiveMinorUnits(input.amountMinor);
  if (BigInt(amountMinor) > remainingBeforeBig) {
    throw new DomainRuleError(
      `Refund amount exceeds remaining refundable amount (${remainingBeforeRefundMinor} minor units).`
    );
  }

  const validatedAccount = validateAccountForTransaction(refundAccount, 'Refund destination account');
  if (validatedAccount.currencyCode !== parent.currencyCode) {
    throw new ValidationError(
      `Refund destination account must use ${parent.currencyCode} (parent expense currency).`
    );
  }

  const txDate = parseLocalDate(input.txDate);
  if (txDate < parent.txDate) {
    throw new ValidationError('Refund date cannot be earlier than the original expense date.');
  }
  const txTime = parseLocalTimeHHmm(input.txTime);
  const notes = normalizeOptionalText(input.notes, 1000, 'Notes');

  let categoryId: string | null = null;
  let subcategoryId: string | null = null;

  if (parent.isSplit) {
    const useFullReceipt = Boolean(input.isFullReceiptRefund);
    if (useFullReceipt) {
      if (BigInt(amountMinor) !== remainingBeforeBig) {
        throw new ValidationError(
          'Full Receipt Refund is only available when refunding 100% of the remaining expense balance.'
        );
      }
      categoryId = null;
      subcategoryId = null;
    } else {
      const targetCatId = input.targetCategoryId?.trim() ?? '';
      const targetSubId = input.targetSubcategoryId?.trim() || null;
      if (!targetCatId) {
        throw new ValidationError(
          'Select a category from the split expense (or choose Full Receipt Refund when refunding 100% remaining).'
        );
      }
      const matchedSplit = parent.splits.find(
        (split) =>
          split.categoryId === targetCatId && (split.subcategoryId ?? null) === targetSubId
      );
      if (!matchedSplit) {
        throw new ValidationError(
          'Selected refund category must match one of the parent split expense categories.'
        );
      }
      categoryId = matchedSplit.categoryId;
      subcategoryId = matchedSplit.subcategoryId;
    }
  } else {
    categoryId = parent.categoryId;
    subcategoryId = parent.subcategoryId;
  }

  const remainingAfterRefundMinor = toMoneyMinorUnits(
    Number(remainingBeforeBig - BigInt(amountMinor))
  );

  return {
    amountMinor,
    remainingBeforeRefundMinor,
    remainingAfterRefundMinor,
    categoryId,
    subcategoryId,
    txDate,
    txTime,
    notes,
  };
}

export interface RecordBalanceAdjustmentInput {
  readonly accountId: string;
  readonly targetBalanceMinor: MoneyMinorUnits;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly notes?: string | null;
}

export interface ValidatedBalanceAdjustment {
  readonly absAmountMinor: MoneyMinorUnits;
  readonly signedDeltaMinor: MoneyMinorUnits;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly notes: string | null;
}

export function validateBalanceAdjustment(params: {
  readonly account: AccountRecord | null;
  readonly input: RecordBalanceAdjustmentInput;
}): ValidatedBalanceAdjustment {
  const account = validateAccountForTransaction(params.account, 'Account');
  const currentMinor =
    account.accountType === 'CREDIT_CARD'
      ? account.outstandingMinor
      : account.currentBalanceMinor;
  const targetMinor = toMoneyMinorUnits(params.input.targetBalanceMinor);
  if (account.accountType === 'CREDIT_CARD' && targetMinor < 0) {
    throw new ValidationError('Target outstanding cannot be negative.');
  }

  const deltaBig = BigInt(targetMinor) - BigInt(currentMinor);
  if (deltaBig === 0n) {
    throw new ValidationError('Target balance already matches current balance.');
  }

  const signedDeltaMinor = toMoneyMinorUnits(Number(deltaBig));
  const absBig = deltaBig < 0n ? -deltaBig : deltaBig;
  const absAmountMinor = toPositiveMinorUnits(Number(absBig));
  const txDate = parseLocalDate(params.input.txDate);
  const txTime = parseLocalTimeHHmm(params.input.txTime);
  const notes = normalizeOptionalText(params.input.notes, 500, 'Reason note');

  return {
    absAmountMinor,
    signedDeltaMinor,
    txDate,
    txTime,
    notes,
  };
}

export interface TransactionVisualMeta {
  readonly rowKind: 'INCOME' | 'EXPENSE' | 'TRANSFER' | 'ADJUSTMENT';
  readonly signPrefix: '+' | '-' | '';
  readonly semanticTone: 'INCOME' | 'EXPENSE' | 'NEUTRAL';
}

export function resolveTransactionVisualMeta(
  tx: Pick<TransactionRecord, 'txType' | 'signedDeltaMinor' | 'accountType'>
): TransactionVisualMeta {
  if (tx.txType === 'INCOME' || tx.txType === 'DEBT_BORROW' || tx.txType === 'DEBT_REPAY_IN') {
    return { rowKind: 'INCOME', signPrefix: '+', semanticTone: 'INCOME' };
  }
  if (tx.txType === 'REFUND') {
    return { rowKind: 'INCOME', signPrefix: '+', semanticTone: 'INCOME' };
  }
  if (tx.txType === 'TRANSFER') {
    return { rowKind: 'TRANSFER', signPrefix: '', semanticTone: 'NEUTRAL' };
  }
  if (tx.txType === 'ADJUSTMENT') {
    const delta = tx.signedDeltaMinor ?? 0;
    const signPrefix: '+' | '-' | '' = delta > 0 ? '+' : delta < 0 ? '-' : '';
    const isPositiveEffect = tx.accountType === 'CREDIT_CARD' ? delta < 0 : delta > 0;
    return {
      rowKind: 'ADJUSTMENT',
      signPrefix,
      semanticTone: isPositiveEffect ? 'INCOME' : delta === 0 ? 'NEUTRAL' : 'EXPENSE',
    };
  }
  return { rowKind: 'EXPENSE', signPrefix: '-', semanticTone: 'EXPENSE' };
}

export function getDisplayTitleForTransaction(
  tx: Pick<
    TransactionRecord,
    'txType' | 'title' | 'categoryName' | 'subcategoryName' | 'accountName' | 'toAccountName' | 'isSplit' | 'splits'
  >
): string {
  if (tx.title && tx.title.trim().length > 0) {
    return tx.title.trim();
  }
  if (tx.txType === 'TRANSFER') {
    return tx.toAccountName ? `Transfer to ${tx.toAccountName}` : 'Account Transfer';
  }
  if (tx.isSplit) {
    return tx.splits.length > 0 ? `Split Expense (${tx.splits.length} categories)` : 'Split Expense';
  }
  if (tx.subcategoryName) {
    return tx.subcategoryName;
  }
  if (tx.categoryName) {
    return tx.categoryName;
  }
  if (tx.txType === 'REFUND') {
    return 'Expense Refund';
  }
  if (tx.txType === 'ADJUSTMENT') {
    return 'Balance Adjustment';
  }
  if (tx.txType === 'DEBT_LEND') {
    return 'Money Lent';
  }
  if (tx.txType === 'DEBT_BORROW') {
    return 'Money Borrowed';
  }
  if (tx.txType === 'DEBT_REPAY_IN') {
    return 'Debt Repayment Received';
  }
  if (tx.txType === 'DEBT_REPAY_OUT') {
    return 'Debt Repayment Paid';
  }
  return tx.txType === 'INCOME' ? 'Income' : 'Expense';
}
