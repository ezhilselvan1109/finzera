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
 * Pure domain invariant check protecting debt-linked rows (BR-FIN-015) and
 * parent expenses with active child refunds (BR-FIN-013).
 */
export function assertTransactionMutable(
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
  if (tx.txType === 'REFUND' || tx.txType === 'ADJUSTMENT' || tx.isSplit) {
    throw new DomainRuleError(
      `Transactions of type ${tx.isSplit ? 'SPLIT' : tx.txType} cannot be modified in core ledger view.`
    );
  }
  if (activeRefundCount > 0) {
    throw new DomainRuleError(
      'This transaction has linked refunds and cannot be modified or deleted until refunds are removed.'
    );
  }
}

/**
 * Computes exact signed integer deltas applied to each touched account when
 * posting an EXPENSE, INCOME, or TRANSFER transaction (BR-FIN-001..003).
 */
export function computeForwardAccountDeltas(params: {
  readonly txType: 'EXPENSE' | 'INCOME' | 'TRANSFER';
  readonly amountMinor: MoneyMinorUnits;
  readonly toAmountMinor?: MoneyMinorUnits | null;
  readonly feeMinor?: MoneyMinorUnits | null;
  readonly accountId: string;
  readonly accountType: AccountType;
  readonly toAccountId?: string | null;
  readonly toAccountType?: AccountType | null;
}): AccountBalanceDelta[] {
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

  if (params.txType === 'INCOME') {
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
    | 'toAmountMinor'
    | 'feeMinor'
    | 'accountId'
    | 'accountType'
    | 'toAccountId'
    | 'toAccountType'
  >
): AccountBalanceDelta[] {
  if (tx.txType !== 'EXPENSE' && tx.txType !== 'INCOME' && tx.txType !== 'TRANSFER') {
    throw new DomainRuleError(`Unsupported reversal for transaction type ${tx.txType}.`);
  }
  const forward = computeForwardAccountDeltas({
    txType: tx.txType,
    amountMinor: tx.amountMinor,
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
  if (tx.txType === 'TRANSFER') {
    const destName = toAccount?.name ?? tx.toAccountName ?? 'destination';
    return `Soft-deleting this transfer will reverse ${formatted} between "${sourceName}" and "${destName}".`;
  }
  return `Soft-deleting this transaction will reverse ${formatted}.`;
}
