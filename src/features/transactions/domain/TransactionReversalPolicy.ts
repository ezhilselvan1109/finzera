import {
  addMinorUnits,
  negateMinorUnits,
  toNonNegativeMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { DomainRuleError } from '@core/errors/AppError';
import type { AccountRecord, AccountType } from '@features/accounts/domain/AccountPolicy';
import type { LedgerTxType, TransactionRecord } from './TransactionPolicy';

export interface AccountBalanceDelta {
  readonly accountId: string;
  readonly currentBalanceDeltaMinor: MoneyMinorUnits;
  readonly outstandingDeltaMinor: MoneyMinorUnits;
}

const DEBT_LINKED_TYPES: ReadonlySet<LedgerTxType> = new Set([
  'DEBT_LEND',
  'DEBT_BORROW',
  'DEBT_REPAY_IN',
  'DEBT_REPAY_OUT',
]);

export function isDebtLinkedTxType(txType: LedgerTxType): boolean {
  return DEBT_LINKED_TYPES.has(txType);
}

/**
 * Checks whether a transaction can be edited in the Add/Edit form.
 */
export function assertTransactionEditable(
  tx: TransactionRecord,
  activeRefundCount: number
): void {
  if (tx.deletedAtUtc !== null) {
    throw new DomainRuleError('Deleted transaction cannot be modified directly.');
  }
  if (isDebtLinkedTxType(tx.txType) || tx.debtId !== null) {
    throw new DomainRuleError(
      'Debt-linked transactions cannot be edited or deleted directly. Manage via Debt Details.'
    );
  }
  if (tx.txType === 'REFUND' || tx.txType === 'ADJUSTMENT') {
    throw new DomainRuleError(
      `${tx.txType === 'REFUND' ? 'Refund' : 'Adjustment'} entries cannot be edited directly. Delete and record a new entry if needed.`
    );
  }
  if (activeRefundCount > 0) {
    throw new DomainRuleError(
      'This transaction has linked refunds and cannot be edited until refunds are deleted.'
    );
  }
}

/**
 * Checks whether a transaction can be soft-deleted with exact balance reversal.
 * REFUND entries support soft-delete + undo; parent EXPENSE remains locked until active refunds are deleted (OD-P5-03).
 */
export function assertTransactionDeletable(
  tx: TransactionRecord,
  activeRefundCount: number
): void {
  if (tx.deletedAtUtc !== null) {
    throw new DomainRuleError('Deleted transaction cannot be deleted again.');
  }
  if (isDebtLinkedTxType(tx.txType) || tx.debtId !== null) {
    throw new DomainRuleError(
      'Debt-linked transactions cannot be edited or deleted directly. Manage via Debt Details.'
    );
  }
  if (tx.txType === 'EXPENSE' && activeRefundCount > 0) {
    throw new DomainRuleError(
      'This expense has active linked refunds and cannot be modified or deleted until refunds are removed.'
    );
  }
}

/**
 * Pure domain invariant check protecting debt-linked rows (BR-FIN-015) and
 * parent expenses with active child refunds (BR-FIN-013).
 */
export function assertTransactionMutable(
  tx: TransactionRecord,
  activeRefundCount: number
): void {
  assertTransactionEditable(tx, activeRefundCount);
}

/**
 * Computes exact signed integer deltas applied to each touched account when
 * posting an EXPENSE, INCOME, TRANSFER, REFUND, or ADJUSTMENT transaction.
 */
export function computeForwardAccountDeltas(params: {
  readonly txType: 'EXPENSE' | 'INCOME' | 'TRANSFER' | 'REFUND' | 'ADJUSTMENT';
  readonly amountMinor: MoneyMinorUnits;
  readonly signedDeltaMinor?: MoneyMinorUnits | null;
  readonly toAmountMinor?: MoneyMinorUnits | null;
  readonly feeMinor?: MoneyMinorUnits | null;
  readonly accountId: string;
  readonly accountType: AccountType;
  readonly toAccountId?: string | null;
  readonly toAccountType?: AccountType | null;
}): AccountBalanceDelta[] {
  if (params.txType === 'ADJUSTMENT') {
    if (params.signedDeltaMinor === null || params.signedDeltaMinor === undefined || params.signedDeltaMinor === 0) {
      throw new DomainRuleError('Balance adjustment requires a non-zero signedDeltaMinor.');
    }
    const delta = params.signedDeltaMinor;
    if (params.accountType === 'CREDIT_CARD') {
      return [
        {
          accountId: params.accountId,
          currentBalanceDeltaMinor: 0 as MoneyMinorUnits,
          outstandingDeltaMinor: delta,
        },
      ];
    }
    return [
      {
        accountId: params.accountId,
        currentBalanceDeltaMinor: delta,
        outstandingDeltaMinor: 0 as MoneyMinorUnits,
      },
    ];
  }

  const positive = toPositiveMinorUnits(params.amountMinor);
  const negative = negateMinorUnits(positive);

  if (params.txType === 'EXPENSE') {
    if (params.accountType === 'CREDIT_CARD') {
      return [
        {
          accountId: params.accountId,
          currentBalanceDeltaMinor: 0 as MoneyMinorUnits,
          outstandingDeltaMinor: positive,
        },
      ];
    }
    return [
      {
        accountId: params.accountId,
        currentBalanceDeltaMinor: negative,
        outstandingDeltaMinor: 0 as MoneyMinorUnits,
      },
    ];
  }

  if (params.txType === 'INCOME' || params.txType === 'REFUND') {
    if (params.accountType === 'CREDIT_CARD') {
      return [
        {
          accountId: params.accountId,
          currentBalanceDeltaMinor: 0 as MoneyMinorUnits,
          outstandingDeltaMinor: negative,
        },
      ];
    }
    return [
      {
        accountId: params.accountId,
        currentBalanceDeltaMinor: positive,
        outstandingDeltaMinor: 0 as MoneyMinorUnits,
      },
    ];
  }

  // TRANSFER: debit source (plus explicit fee if any) -> credit exact destination amount.
  if (!params.toAccountId || !params.toAccountType) {
    throw new DomainRuleError('Transfer reversal requires a valid destination account.');
  }

  const feePositive = params.feeMinor ? toNonNegativeMinorUnits(params.feeMinor) : (0 as MoneyMinorUnits);
  const sourceTotalDebit = addMinorUnits(positive, feePositive);
  const negativeSource = negateMinorUnits(sourceTotalDebit);
  const destPositive = params.toAmountMinor ? toPositiveMinorUnits(params.toAmountMinor) : positive;
  const negativeDest = negateMinorUnits(destPositive);

  const fromDelta: AccountBalanceDelta =
    params.accountType === 'CREDIT_CARD'
      ? {
          accountId: params.accountId,
          currentBalanceDeltaMinor: 0 as MoneyMinorUnits,
          outstandingDeltaMinor: sourceTotalDebit,
        }
      : {
          accountId: params.accountId,
          currentBalanceDeltaMinor: negativeSource,
          outstandingDeltaMinor: 0 as MoneyMinorUnits,
        };

  const toDelta: AccountBalanceDelta =
    params.toAccountType === 'CREDIT_CARD'
      ? {
          accountId: params.toAccountId,
          currentBalanceDeltaMinor: 0 as MoneyMinorUnits,
          outstandingDeltaMinor: negativeDest,
        }
      : {
          accountId: params.toAccountId,
          currentBalanceDeltaMinor: destPositive,
          outstandingDeltaMinor: 0 as MoneyMinorUnits,
        };

  return [fromDelta, toDelta];
}

export function computeReverseAccountDeltas(
  tx: Pick<
    TransactionRecord,
    | 'txType'
    | 'amountMinor'
    | 'signedDeltaMinor'
    | 'toAmountMinor'
    | 'feeMinor'
    | 'accountId'
    | 'accountType'
    | 'toAccountId'
    | 'toAccountType'
  >
): AccountBalanceDelta[] {
  if (
    tx.txType !== 'EXPENSE' &&
    tx.txType !== 'INCOME' &&
    tx.txType !== 'TRANSFER' &&
    tx.txType !== 'REFUND' &&
    tx.txType !== 'ADJUSTMENT'
  ) {
    throw new DomainRuleError(`Unsupported reversal for transaction type ${tx.txType}.`);
  }
  const forward = computeForwardAccountDeltas({
    txType: tx.txType,
    amountMinor: tx.amountMinor,
    signedDeltaMinor: tx.signedDeltaMinor,
    toAmountMinor: tx.toAmountMinor,
    feeMinor: tx.feeMinor,
    accountId: tx.accountId,
    accountType: tx.accountType,
    toAccountId: tx.toAccountId,
    toAccountType: tx.toAccountType,
  });
  return forward.map((d) => ({
    accountId: d.accountId,
    currentBalanceDeltaMinor: negateMinorUnits(d.currentBalanceDeltaMinor),
    outstandingDeltaMinor: negateMinorUnits(d.outstandingDeltaMinor),
  }));
}

export function formatDeleteConfirmationDescription(
  tx: TransactionRecord,
  fromAccount: AccountRecord | null,
  toAccount: AccountRecord | null,
  formatAmount: (minor: MoneyMinorUnits, currencyCode: string) => string
): string {
  const formatted = formatAmount(tx.amountMinor, tx.currencyCode);
  const sourceName = fromAccount?.name ?? tx.accountName;

  if (tx.txType === 'EXPENSE') {
    if (tx.accountType === 'CREDIT_CARD') {
      return `Soft-deleting this expense will reduce "${sourceName}" outstanding balance by ${formatted}.`;
    }
    return `Soft-deleting this expense will credit ${formatted} back to "${sourceName}".`;
  }
  if (tx.txType === 'INCOME') {
    if (tx.accountType === 'CREDIT_CARD') {
      return `Soft-deleting this card credit will restore ${formatted} to "${sourceName}" outstanding balance.`;
    }
    return `Soft-deleting this income will deduct ${formatted} from "${sourceName}".`;
  }
  if (tx.txType === 'REFUND') {
    if (tx.accountType === 'CREDIT_CARD') {
      return `Soft-deleting this refund will restore ${formatted} to "${sourceName}" outstanding balance and reopen refundable allowance on the parent expense.`;
    }
    return `Soft-deleting this refund will deduct ${formatted} from "${sourceName}" and reopen refundable allowance on the parent expense.`;
  }
  if (tx.txType === 'ADJUSTMENT') {
    const sign = (tx.signedDeltaMinor ?? 0) >= 0 ? '+' : '-';
    const target = tx.accountType === 'CREDIT_CARD' ? 'outstanding balance' : 'balance';
    return `Soft-deleting this adjustment will reverse ${sign}${formatted} on "${sourceName}" ${target}.`;
  }
  if (tx.txType === 'TRANSFER') {
    const destName = toAccount?.name ?? tx.toAccountName ?? 'destination';
    return `Soft-deleting this transfer will reverse ${formatted} between "${sourceName}" and "${destName}".`;
  }
  return `Soft-deleting this transaction will reverse ${formatted}.`;
}
