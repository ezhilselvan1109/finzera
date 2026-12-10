import { nowUtcIso, parseLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { toPositiveMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { SQLiteConnection } from '@database/types';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import {
  assertTransferEligibility,
  normalizeOptionalText,
  parseLocalTimeHHmm,
  validateAccountForTransaction,
  validateCategoriesForTransaction,
  type TransactionRecord,
  type UserEditableTxType,
} from '../domain/TransactionPolicy';
import {
  assertTransactionMutable,
  computeForwardAccountDeltas,
  computeReverseAccountDeltas,
} from '../domain/TransactionReversalPolicy';
import type {
  LedgerQueryOptions,
  LedgerQueryResult,
  TransactionQueryRepository,
} from '../repositories/TransactionQueryRepository';
import type {
  PersistTransactionRowInput,
  TransactionRepository,
} from '../repositories/TransactionRepository';

export interface SaveTransactionInput {
  readonly txType: UserEditableTxType;
  readonly amountMinor: MoneyMinorUnits;
  readonly accountId: string;
  readonly toAccountId?: string | null;
  readonly categoryId?: string | null;
  readonly subcategoryId?: string | null;
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly title?: string | null;
  readonly notes?: string | null;
  readonly tagIds?: readonly string[];
  readonly confirmCashAdvance?: boolean;
  readonly confirmOverpayment?: boolean;
}

export class TransactionUseCases {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly txRepo: TransactionRepository,
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly accountRepo: AccountRepository,
    private readonly categoryRepo: CategoryRepository
  ) {}

  async createExpense(
    input: Omit<SaveTransactionInput, 'txType' | 'toAccountId'>
  ): Promise<TransactionRecord> {
    return this.createTransaction({ ...input, txType: 'EXPENSE', toAccountId: null });
  }

  async createIncome(
    input: Omit<SaveTransactionInput, 'txType' | 'toAccountId'>
  ): Promise<TransactionRecord> {
    return this.createTransaction({ ...input, txType: 'INCOME', toAccountId: null });
  }

  async createTransfer(
    input: Omit<SaveTransactionInput, 'txType' | 'categoryId' | 'subcategoryId'>
  ): Promise<TransactionRecord> {
    return this.createTransaction({
      ...input,
      txType: 'TRANSFER',
      categoryId: null,
      subcategoryId: null,
    });
  }

  async createTransaction(input: SaveTransactionInput): Promise<TransactionRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const nowUtc = nowUtcIso();
      const { persistInput, forwardDeltas } = await this.validateAndBuild(conn, input, null);
      const record = await this.txRepo.insertTransactionInConnection(conn, persistInput, nowUtc);
      for (const delta of forwardDeltas) {
        await this.accountRepo.applyBalanceDeltasInConnection(
          conn,
          delta.accountId,
          delta.currentBalanceDeltaMinor,
          delta.outstandingDeltaMinor,
          nowUtc
        );
      }
      return record;
    });

    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  /**
   * BR-FIN-009: reverses original footprint before validating & applying updated effects inside 1 atomic lock.
   */
  async updateTransaction(
    transactionId: string,
    input: SaveTransactionInput
  ): Promise<TransactionRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.txRepo.getById(transactionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Transaction "${transactionId}" was not found.`);
      }
      const refundCount = await this.txRepo.countActiveRefundsForParent(transactionId, conn);
      assertTransactionMutable(existing, refundCount);

      const nowUtc = nowUtcIso();
      const reverseDeltas = computeReverseAccountDeltas(existing);
      for (const delta of reverseDeltas) {
        await this.accountRepo.applyBalanceDeltasInConnection(
          conn,
          delta.accountId,
          delta.currentBalanceDeltaMinor,
          delta.outstandingDeltaMinor,
          nowUtc
        );
      }

      const { persistInput, forwardDeltas } = await this.validateAndBuild(conn, input, existing);
      const saved = await this.txRepo.updateTransactionInConnection(
        conn,
        transactionId,
        persistInput,
        nowUtc
      );
      for (const delta of forwardDeltas) {
        await this.accountRepo.applyBalanceDeltasInConnection(
          conn,
          delta.accountId,
          delta.currentBalanceDeltaMinor,
          delta.outstandingDeltaMinor,
          nowUtc
        );
      }
      return saved;
    });

    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async softDeleteTransaction(transactionId: string): Promise<TransactionRecord> {
    const deletedRecord = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.txRepo.getById(transactionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Transaction "${transactionId}" was not found.`);
      }
      const refundCount = await this.txRepo.countActiveRefundsForParent(transactionId, conn);
      assertTransactionMutable(existing, refundCount);

      const nowUtc = nowUtcIso();
      const reverseDeltas = computeReverseAccountDeltas(existing);
      await this.txRepo.softDeleteInConnection(conn, transactionId, nowUtc);
      for (const delta of reverseDeltas) {
        await this.accountRepo.applyBalanceDeltasInConnection(
          conn,
          delta.accountId,
          delta.currentBalanceDeltaMinor,
          delta.outstandingDeltaMinor,
          nowUtc
        );
      }
      return existing;
    });

    useSessionStore.getState().bumpFocusTick();
    return deletedRecord;
  }

  async restoreSoftDeletedTransaction(transactionId: string): Promise<TransactionRecord> {
    const restored = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.txRepo.getById(transactionId, conn, { includeDeleted: true });
      if (!existing || existing.deletedAtUtc === null) {
        throw new DomainRuleError(`Deleted transaction "${transactionId}" is not available to restore.`);
      }
      const nowUtc = nowUtcIso();
      const revived = await this.txRepo.restoreSoftDeletedInConnection(conn, transactionId, nowUtc);
      if (
        revived.txType !== 'EXPENSE' &&
        revived.txType !== 'INCOME' &&
        revived.txType !== 'TRANSFER'
      ) {
        throw new DomainRuleError(`Restoring transaction type ${revived.txType} is unsupported here.`);
      }
      const forwardDeltas = computeForwardAccountDeltas({
        txType: revived.txType,
        amountMinor: revived.amountMinor,
        accountId: revived.accountId,
        accountType: revived.accountType,
        toAccountId: revived.toAccountId,
        toAccountType: revived.toAccountType,
      });
      for (const delta of forwardDeltas) {
        await this.accountRepo.applyBalanceDeltasInConnection(
          conn,
          delta.accountId,
          delta.currentBalanceDeltaMinor,
          delta.outstandingDeltaMinor,
          nowUtc
        );
      }
      return revived;
    });

    useSessionStore.getState().bumpFocusTick();
    return restored;
  }

  async getTransactionDetails(id: string): Promise<{
    readonly transaction: TransactionRecord | null;
    readonly activeRefundCount: number;
  }> {
    const [transaction, activeRefundCount] = await Promise.all([
      this.txRepo.getById(id),
      this.txRepo.countActiveRefundsForParent(id),
    ]);
    return { transaction, activeRefundCount };
  }

  async queryLedger(options: LedgerQueryOptions = {}): Promise<LedgerQueryResult> {
    return this.txQueryRepo.queryLedger(options);
  }

  async listTransactionsForAccount(accountId: string, limit = 25): Promise<TransactionRecord[]> {
    return this.txQueryRepo.listTransactionsForAccount(accountId, limit);
  }

  private async validateAndBuild(
    conn: SQLiteConnection,
    input: SaveTransactionInput,
    existing: TransactionRecord | null
  ) {
    const amountMinor = toPositiveMinorUnits(input.amountMinor);
    const txDate = parseLocalDate(input.txDate);
    const txTime = parseLocalTimeHHmm(input.txTime);
    const title = normalizeOptionalText(input.title, 200, 'Description');
    const notes = normalizeOptionalText(input.notes, 1000, 'Notes');

    const fromAccountRaw = await this.accountRepo.getById(input.accountId, conn);
    const fromAccount = validateAccountForTransaction(
      fromAccountRaw,
      'Account',
      existing?.accountId ?? null
    );

    if (input.txType === 'TRANSFER') {
      const toAccountId = input.toAccountId?.trim() ?? '';
      if (!toAccountId) {
        throw new ValidationError('Select a destination account for transfer.');
      }
      const toAccountRaw = await this.accountRepo.getById(toAccountId, conn);
      const toAccount = validateAccountForTransaction(
        toAccountRaw,
        'Destination account',
        existing?.toAccountId ?? null
      );

      assertTransferEligibility({
        fromAccount,
        toAccount,
        amountMinor,
        confirmCashAdvance: input.confirmCashAdvance,
        confirmOverpayment: input.confirmOverpayment,
      });

      const persistInput: PersistTransactionRowInput = {
        txType: 'TRANSFER',
        amountMinor,
        currencyCode: fromAccount.currencyCode,
        accountId: fromAccount.id,
        toAccountId: toAccount.id,
        categoryId: null,
        subcategoryId: null,
        txDate,
        txTime,
        title,
        notes,
        tagIds: input.tagIds ?? [],
      };

      const forwardDeltas = computeForwardAccountDeltas({
        txType: 'TRANSFER',
        amountMinor,
        accountId: fromAccount.id,
        accountType: fromAccount.accountType,
        toAccountId: toAccount.id,
        toAccountType: toAccount.accountType,
      });

      return { persistInput, forwardDeltas };
    }

    const categoryId = input.categoryId?.trim() ?? '';
    if (!categoryId) {
      throw new ValidationError(`Select a ${input.txType.toLowerCase()} category.`);
    }
    const subcategoryId = input.subcategoryId?.trim() || null;
    const [category, subcategory] = await Promise.all([
      this.categoryRepo.getById(categoryId, conn),
      subcategoryId ? this.categoryRepo.getById(subcategoryId, conn) : Promise.resolve(null),
    ]);

    validateCategoriesForTransaction(input.txType, category, subcategory, {
      categoryId: existing?.categoryId ?? null,
      subcategoryId: existing?.subcategoryId ?? null,
    });

    const persistInput: PersistTransactionRowInput = {
      txType: input.txType,
      amountMinor,
      currencyCode: fromAccount.currencyCode,
      accountId: fromAccount.id,
      toAccountId: null,
      categoryId,
      subcategoryId,
      txDate,
      txTime,
      title,
      notes,
      tagIds: input.tagIds ?? [],
    };

    const forwardDeltas = computeForwardAccountDeltas({
      txType: input.txType,
      amountMinor,
      accountId: fromAccount.id,
      accountType: fromAccount.accountType,
    });

    return { persistInput, forwardDeltas };
  }
}
