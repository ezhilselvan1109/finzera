import { nowUtcIso, parseLocalDate, parseUtcIsoTimestamp, type LocalDate } from '@core/domain/LocalDate';
import {
  parseExchangeRateString,
  toMoneyMinorUnits,
  toPositiveMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { DomainRuleError, FxRateUnavailableError, ValidationError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { SQLiteConnection } from '@database/types';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import {
  buildImmutableTransactionFxSnapshot,
  buildInheritedRefundFxSnapshot,
  calculateCrossCurrencyTransfer,
  resolveCurrentValuationRate,
  resolveHistoricalExactDateRate,
  type FxRateEntry,
  type TransactionFxSnapshotFields,
} from '@features/fx/domain/FxConversionPolicy';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import {
  assertTransferEligibility,
  normalizeOptionalText,
  parseLocalTimeHHmm,
  validateAccountForTransaction,
  validateBalanceAdjustment,
  validateCategoriesForTransaction,
  validateRefundCreation,
  validateSplitExpenseItems,
  type NormalizedSplitItem,
  type RecordBalanceAdjustmentInput,
  type RecordRefundInput,
  type SaveSplitItemInput,
  type TransactionRecord,
  type UserEditableTxType,
} from '../domain/TransactionPolicy';
import {
  assertTransactionDeletable,
  assertTransactionEditable,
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
  readonly toAmountMinor?: MoneyMinorUnits | null;
  readonly feeMinor?: MoneyMinorUnits | null;
  readonly manualFxRateText?: string | null;
  readonly accountId: string;
  readonly toAccountId?: string | null;
  readonly categoryId?: string | null;
  readonly subcategoryId?: string | null;
  readonly isSplit?: boolean;
  readonly splits?: readonly SaveSplitItemInput[];
  readonly txDate: LocalDate;
  readonly txTime: string;
  readonly title?: string | null;
  readonly notes?: string | null;
  readonly tagIds?: readonly string[];
  readonly confirmCashAdvance?: boolean;
  readonly confirmOverpayment?: boolean;
}

export interface TransactionPostMutationEvent {
  readonly kind: 'CREATE' | 'UPDATE' | 'REFUND' | 'ADJUSTMENT' | 'SOFT_DELETE' | 'RESTORE';
  readonly txType: TransactionRecord['txType'];
  readonly txDate: LocalDate;
  readonly previousTxDate?: LocalDate;
  readonly touchesCreditCard: boolean;
}

export class TransactionUseCases {
  private readonly postMutationHooks: Array<(event: TransactionPostMutationEvent) => Promise<void>> = [];

  constructor(
    private readonly txManager: TransactionManager,
    private readonly txRepo: TransactionRepository,
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly accountRepo: AccountRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly fxRateRepo?: FxRateRepository,
    private readonly settingsRepo?: ApplicationSettingsRepository
  ) {}

  registerPostMutationHook(hook: (event: TransactionPostMutationEvent) => Promise<void>): void {
    this.postMutationHooks.push(hook);
  }

  private async runPostMutationHooks(event: TransactionPostMutationEvent): Promise<void> {
    for (const hook of this.postMutationHooks) {
      await hook(event);
    }
  }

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

    await this.runPostMutationHooks({
      kind: 'CREATE',
      txType: created.txType,
      txDate: created.txDate,
      touchesCreditCard:
        created.accountType === 'CREDIT_CARD' || created.toAccountType === 'CREDIT_CARD',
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
    const { saved: updated, previousTxDate, existingTouchesCard } =
      await this.txManager.runInTransaction(async (conn) => {
        const existing = await this.txRepo.getById(transactionId, conn);
        if (!existing) {
          throw new DomainRuleError(`Transaction "${transactionId}" was not found.`);
        }
        const refundCount = await this.txRepo.countActiveRefundsForParent(transactionId, conn);
        assertTransactionEditable(existing, refundCount);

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
        return {
          saved,
          previousTxDate: existing.txDate,
          existingTouchesCard:
            existing.accountType === 'CREDIT_CARD' || existing.toAccountType === 'CREDIT_CARD',
        };
      }
    );

    await this.runPostMutationHooks({
      kind: 'UPDATE',
      txType: updated.txType,
      txDate: updated.txDate,
      previousTxDate,
      touchesCreditCard:
        existingTouchesCard ||
        updated.accountType === 'CREDIT_CARD' ||
        updated.toAccountType === 'CREDIT_CARD',
    });
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async createExpenseRefund(input: RecordRefundInput): Promise<TransactionRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const parent = await this.txRepo.getById(input.parentTransactionId, conn);
      const priorRefundTotal = parent
        ? await this.txRepo.getActiveRefundTotalForParent(parent.id, conn)
        : toMoneyMinorUnits(0);
      const refundAccount = await this.accountRepo.getById(input.accountId, conn);

      const validated = validateRefundCreation({
        parent,
        activePriorRefundTotalMinor: priorRefundTotal,
        refundAccount,
        input,
      });

      if (!parent || !refundAccount) {
        throw new DomainRuleError('Refund preconditions failed.');
      }

      const nowUtc = nowUtcIso();
      const fxSnapshot = buildInheritedRefundFxSnapshot({
        parentCurrencyCode: parent.currencyCode,
        parentAmountMinor: parent.amountMinor,
        parentSnapshot: parent.fxSnapshot,
        refundAmountMinor: validated.amountMinor,
        refundDate: validated.txDate,
      });

      const refundTitle = parent.title
        ? `Refund — ${parent.title}`
        : parent.isSplit
          ? 'Refund — Split Expense'
          : parent.categoryName
            ? `Refund — ${parent.categoryName}`
            : 'Expense Refund';

      const record = await this.txRepo.insertTransactionInConnection(
        conn,
        {
          txType: 'REFUND',
          amountMinor: validated.amountMinor,
          currencyCode: parent.currencyCode,
          toAmountMinor: null,
          toCurrencyCode: null,
          feeMinor: null,
          feeCurrencyCode: null,
          fxSnapshot,
          accountId: refundAccount.id,
          toAccountId: null,
          categoryId: validated.categoryId,
          subcategoryId: validated.subcategoryId,
          parentTransactionId: parent.id,
          isSplit: false,
          txDate: validated.txDate,
          txTime: validated.txTime,
          title: refundTitle.slice(0, 200),
          notes: validated.notes,
          tagIds: [],
        },
        nowUtc
      );

      const forwardDeltas = computeForwardAccountDeltas({
        txType: 'REFUND',
        amountMinor: validated.amountMinor,
        accountId: refundAccount.id,
        accountType: refundAccount.accountType,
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

      return record;
    });

    await this.runPostMutationHooks({
      kind: 'REFUND',
      txType: created.txType,
      txDate: created.txDate,
      touchesCreditCard: created.accountType === 'CREDIT_CARD',
    });
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async recordAccountBalanceAdjustment(
    input: RecordBalanceAdjustmentInput
  ): Promise<TransactionRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const account = await this.accountRepo.getById(input.accountId, conn);
      const validated = validateBalanceAdjustment({ account, input });
      if (!account) {
        throw new DomainRuleError('Account preconditions failed.');
      }

      const nowUtc = nowUtcIso();
      const { reportingCurrencyCode, rates } = await this.resolveFxContextInConnection(conn);
      const fxSnapshot = buildImmutableTransactionFxSnapshot({
        transactionCurrencyCode: account.currencyCode,
        amountMinor: validated.absAmountMinor,
        reportingCurrencyCode,
        txDate: validated.txDate,
        rates,
        referenceNowUtc: nowUtc,
      });

      const record = await this.txRepo.insertTransactionInConnection(
        conn,
        {
          txType: 'ADJUSTMENT',
          amountMinor: validated.absAmountMinor,
          signedDeltaMinor: validated.signedDeltaMinor,
          currencyCode: account.currencyCode,
          toAmountMinor: null,
          toCurrencyCode: null,
          feeMinor: null,
          feeCurrencyCode: null,
          fxSnapshot,
          accountId: account.id,
          toAccountId: null,
          categoryId: null,
          subcategoryId: null,
          parentTransactionId: null,
          isSplit: false,
          txDate: validated.txDate,
          txTime: validated.txTime,
          title: 'Balance Adjustment',
          notes: validated.notes,
          tagIds: [],
        },
        nowUtc
      );

      const forwardDeltas = computeForwardAccountDeltas({
        txType: 'ADJUSTMENT',
        amountMinor: validated.absAmountMinor,
        signedDeltaMinor: validated.signedDeltaMinor,
        accountId: account.id,
        accountType: account.accountType,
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

      return record;
    });

    await this.runPostMutationHooks({
      kind: 'ADJUSTMENT',
      txType: created.txType,
      txDate: created.txDate,
      touchesCreditCard: created.accountType === 'CREDIT_CARD',
    });
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async softDeleteTransaction(transactionId: string): Promise<TransactionRecord> {
    const deletedRecord = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.txRepo.getById(transactionId, conn);
      if (!existing) {
        throw new DomainRuleError(`Transaction "${transactionId}" was not found.`);
      }
      const refundCount = await this.txRepo.countActiveRefundsForParent(transactionId, conn);
      assertTransactionDeletable(existing, refundCount);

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

    await this.runPostMutationHooks({
      kind: 'SOFT_DELETE',
      txType: deletedRecord.txType,
      txDate: deletedRecord.txDate,
      touchesCreditCard:
        deletedRecord.accountType === 'CREDIT_CARD' ||
        deletedRecord.toAccountType === 'CREDIT_CARD',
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
      if (existing.txType === 'REFUND') {
        if (!existing.parentTransactionId) {
          throw new DomainRuleError('Refund has no linked parent expense.');
        }
        const parent = await this.txRepo.getById(existing.parentTransactionId, conn);
        if (!parent || parent.deletedAtUtc !== null) {
          throw new DomainRuleError(
            'Parent expense was deleted; refund cannot be restored.'
          );
        }
        const currentActiveRefundTotal = await this.txRepo.getActiveRefundTotalForParent(
          parent.id,
          conn
        );
        if (BigInt(currentActiveRefundTotal) + BigInt(existing.amountMinor) > BigInt(parent.amountMinor)) {
          throw new DomainRuleError(
            'Restoring this refund would exceed the parent expense amount.'
          );
        }
      }
      const nowUtc = nowUtcIso();
      const revived = await this.txRepo.restoreSoftDeletedInConnection(conn, transactionId, nowUtc);
      if (
        revived.txType !== 'EXPENSE' &&
        revived.txType !== 'INCOME' &&
        revived.txType !== 'TRANSFER' &&
        revived.txType !== 'REFUND' &&
        revived.txType !== 'ADJUSTMENT'
      ) {
        throw new DomainRuleError(`Restoring transaction type ${revived.txType} is unsupported here.`);
      }
      const forwardDeltas = computeForwardAccountDeltas({
        txType: revived.txType,
        amountMinor: revived.amountMinor,
        signedDeltaMinor: revived.signedDeltaMinor,
        toAmountMinor: revived.toAmountMinor,
        feeMinor: revived.feeMinor,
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

    await this.runPostMutationHooks({
      kind: 'RESTORE',
      txType: restored.txType,
      txDate: restored.txDate,
      touchesCreditCard:
        restored.accountType === 'CREDIT_CARD' || restored.toAccountType === 'CREDIT_CARD',
    });
    useSessionStore.getState().bumpFocusTick();
    return restored;
  }

  async getTransactionDetails(id: string): Promise<{
    readonly transaction: TransactionRecord | null;
    readonly activeRefundCount: number;
    readonly totalRefundedMinor: MoneyMinorUnits;
    readonly refundableRemainingMinor: MoneyMinorUnits;
    readonly refunds: readonly TransactionRecord[];
    readonly parentTransaction: TransactionRecord | null;
  }> {
    const [transaction, refunds] = await Promise.all([
      this.txRepo.getById(id),
      this.txRepo.listActiveRefundsForParent(id),
    ]);
    const totalRefundedMinor = toMoneyMinorUnits(
      refunds.reduce((acc, r) => acc + r.amountMinor, 0)
    );
    const refundableRemainingMinor =
      transaction && transaction.txType === 'EXPENSE'
        ? toMoneyMinorUnits(Math.max(0, transaction.amountMinor - totalRefundedMinor))
        : toMoneyMinorUnits(0);
    const parentTransaction =
      transaction?.parentTransactionId
        ? await this.txRepo.getById(transaction.parentTransactionId)
        : null;
    return {
      transaction,
      activeRefundCount: refunds.length,
      totalRefundedMinor,
      refundableRemainingMinor,
      refunds,
      parentTransaction,
    };
  }

  async queryLedger(options: LedgerQueryOptions = {}): Promise<LedgerQueryResult> {
    return this.txQueryRepo.queryLedger(options);
  }

  async listTransactionsForAccount(accountId: string, limit = 25): Promise<TransactionRecord[]> {
    return this.txQueryRepo.listTransactionsForAccount(accountId, limit);
  }

  private async resolveFxContextInConnection(
    conn: SQLiteConnection
  ): Promise<{ readonly reportingCurrencyCode: string; readonly rates: readonly FxRateEntry[] }> {
    const reportingCurrencyCode = this.settingsRepo
      ? (await this.settingsRepo.loadPreferencesInConnection(conn)).regional.reportingCurrencyCode
      : useSessionStore.getState().preferences.regional.reportingCurrencyCode;
    const rates = this.fxRateRepo ? await this.fxRateRepo.listAll(conn) : [];
    return { reportingCurrencyCode, rates };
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
    const referenceNowUtc = parseUtcIsoTimestamp(nowUtcIso());
    const todayDate = referenceNowUtc.slice(0, 10) as LocalDate;

    const fromAccountRaw = await this.accountRepo.getById(input.accountId, conn);
    const fromAccount = validateAccountForTransaction(
      fromAccountRaw,
      'Account',
      existing?.accountId ?? null
    );

    const { reportingCurrencyCode, rates } = await this.resolveFxContextInConnection(conn);
    const manualRateTextTrimmed = input.manualFxRateText?.trim() || null;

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

      const isCrossCurrency = fromAccount.currencyCode !== toAccount.currencyCode;
      let resolvedToAmountMinor: MoneyMinorUnits = amountMinor;
      let resolvedFeeMinor: MoneyMinorUnits | null =
        input.feeMinor && input.feeMinor > 0 ? toMoneyMinorUnits(input.feeMinor) : null;
      let fxSnapshot: TransactionFxSnapshotFields = {
        appliedFxNumerator: '1',
        appliedFxDenominator: '1',
        fxRateScale: 0,
        fxEffectiveDate: txDate,
        fxRetrievedUtc: referenceNowUtc,
        fxSource: 'IDENTITY',
        fxProviderName: null,
        reportingCurrencyAtPost: fromAccount.currencyCode === reportingCurrencyCode ? reportingCurrencyCode : null,
        convertedReportingMinor: fromAccount.currencyCode === reportingCurrencyCode ? amountMinor : null,
      };

      if (isCrossCurrency) {
        let explicitToAmountMinor =
          input.toAmountMinor !== undefined && input.toAmountMinor !== null
            ? toPositiveMinorUnits(input.toAmountMinor)
            : null;
        let explicitRate: {
          readonly numerator: bigint;
          readonly denominator: bigint;
          readonly rateScale: number;
          readonly source: string;
          readonly providerName: string | null;
          readonly effectiveDate: LocalDate;
          readonly retrievedUtc: ReturnType<typeof parseUtcIsoTimestamp>;
        } | null = null;

        if (manualRateTextTrimmed) {
          const parsedRatio = parseExchangeRateString(manualRateTextTrimmed);
          const frac = manualRateTextTrimmed.split('.')[1] ?? '';
          explicitRate = {
            numerator: parsedRatio.numerator,
            denominator: parsedRatio.denominator,
            rateScale: frac.length,
            source: 'MANUAL',
            providerName: 'Manual Entry',
            effectiveDate: txDate,
            retrievedUtc: referenceNowUtc,
          };
        } else if (
          !explicitToAmountMinor &&
          existing &&
          existing.txType === 'TRANSFER' &&
          existing.currencyCode === fromAccount.currencyCode &&
          existing.toCurrencyCode === toAccount.currencyCode &&
          existing.amountMinor === amountMinor &&
          existing.toAmountMinor
        ) {
          explicitToAmountMinor = existing.toAmountMinor;
        } else if (!explicitToAmountMinor) {
          const lookup =
            txDate < todayDate
              ? resolveHistoricalExactDateRate({
                  fromCurrencyCode: fromAccount.currencyCode,
                  toCurrencyCode: toAccount.currencyCode,
                  effectiveDate: txDate,
                  rates,
                  referenceNowUtc,
                  allowProviderOnExactDate: true,
                })
              : resolveCurrentValuationRate({
                  fromCurrencyCode: fromAccount.currencyCode,
                  toCurrencyCode: toAccount.currencyCode,
                  rates,
                  referenceNowUtc,
                });

          if (!lookup.available) {
            throw new FxRateUnavailableError(
              fromAccount.currencyCode,
              toAccount.currencyCode,
              `Enter a valid exchange rate or destination amount for ${fromAccount.currencyCode} -> ${toAccount.currencyCode} transfer.`
            );
          }

          explicitRate = {
            numerator: lookup.rateNumerator,
            denominator: lookup.rateDenominator,
            rateScale: lookup.rateScale,
            source: lookup.rateType === 'MANUAL' ? 'MANUAL' : lookup.source,
            providerName: lookup.providerName,
            effectiveDate: lookup.effectiveDate,
            retrievedUtc: lookup.retrievedAtUtc,
          };
        }

        const calc = calculateCrossCurrencyTransfer({
          fromCurrencyCode: fromAccount.currencyCode,
          toCurrencyCode: toAccount.currencyCode,
          fromAmountMinor: amountMinor,
          explicitToAmountMinor,
          explicitRate: explicitRate
            ? {
                numerator: explicitRate.numerator,
                denominator: explicitRate.denominator,
                rateScale: explicitRate.rateScale,
              }
            : null,
          feeMinor: resolvedFeeMinor,
          feeCurrencyCode: fromAccount.currencyCode,
        });

        resolvedToAmountMinor = calc.toAmountMinor;
        resolvedFeeMinor = calc.feeMinor;

        const reportingConv = buildImmutableTransactionFxSnapshot({
          transactionCurrencyCode: fromAccount.currencyCode,
          amountMinor,
          reportingCurrencyCode,
          txDate,
          rates,
          referenceNowUtc,
          explicitOverrideRate:
            fromAccount.currencyCode === reportingCurrencyCode
              ? null
              : toAccount.currencyCode === reportingCurrencyCode && explicitToAmountMinor
                ? {
                    rateText: calc.formattedRateText,
                    source: 'EXPLICIT_TRANSFER',
                    providerName: 'Explicit Transfer Amount',
                  }
                : manualRateTextTrimmed && toAccount.currencyCode === reportingCurrencyCode
                  ? { rateText: manualRateTextTrimmed, source: 'MANUAL', providerName: 'Manual Entry' }
                  : null,
        });

        fxSnapshot = {
          appliedFxNumerator: calc.appliedFxNumerator.toString(),
          appliedFxDenominator: calc.appliedFxDenominator.toString(),
          fxRateScale: calc.fxRateScale,
          fxEffectiveDate: explicitRate?.effectiveDate ?? txDate,
          fxRetrievedUtc: explicitRate?.retrievedUtc ?? referenceNowUtc,
          fxSource: explicitToAmountMinor && !explicitRate ? 'EXPLICIT_TRANSFER' : (explicitRate?.source ?? 'MANUAL'),
          fxProviderName:
            explicitToAmountMinor && !explicitRate
              ? 'Explicit Transfer Amount'
              : (explicitRate?.providerName ?? 'Manual Entry'),
          reportingCurrencyAtPost: reportingConv.reportingCurrencyAtPost,
          convertedReportingMinor: reportingConv.convertedReportingMinor,
        };
      } else if (resolvedFeeMinor) {
        const feeCalc = calculateCrossCurrencyTransfer({
          fromCurrencyCode: fromAccount.currencyCode,
          toCurrencyCode: toAccount.currencyCode,
          fromAmountMinor: amountMinor,
          feeMinor: resolvedFeeMinor,
          feeCurrencyCode: fromAccount.currencyCode,
        });
        resolvedFeeMinor = feeCalc.feeMinor;
      }

      assertTransferEligibility({
        fromAccount,
        toAccount,
        amountMinor,
        toAmountMinor: resolvedToAmountMinor,
        confirmCashAdvance: input.confirmCashAdvance,
        confirmOverpayment: input.confirmOverpayment,
      });

      const persistInput: PersistTransactionRowInput = {
        txType: 'TRANSFER',
        amountMinor,
        currencyCode: fromAccount.currencyCode,
        toAmountMinor: resolvedToAmountMinor,
        toCurrencyCode: toAccount.currencyCode,
        feeMinor: resolvedFeeMinor,
        feeCurrencyCode: resolvedFeeMinor ? fromAccount.currencyCode : null,
        fxSnapshot,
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
        toAmountMinor: resolvedToAmountMinor,
        feeMinor: resolvedFeeMinor,
        accountId: fromAccount.id,
        accountType: fromAccount.accountType,
        toAccountId: toAccount.id,
        toAccountType: toAccount.accountType,
      });

      return { persistInput, forwardDeltas };
    }

    const isSplitRequested = input.txType === 'EXPENSE' && Boolean(input.isSplit);
    let resolvedCategoryId: string | null = null;
    let resolvedSubcategoryId: string | null = null;
    let normalizedSplits: NormalizedSplitItem[] = [];

    if (isSplitRequested) {
      const allCategories = await this.categoryRepo.listAll({ includeArchived: true }, conn);
      const categoriesById = new Map(allCategories.map((c) => [c.id, c]));
      const allowedArchived = new Set<string>();
      for (const oldSplit of existing?.splits ?? []) {
        allowedArchived.add(oldSplit.categoryId);
        if (oldSplit.subcategoryId) {
          allowedArchived.add(oldSplit.subcategoryId);
        }
      }
      normalizedSplits = validateSplitExpenseItems({
        txType: input.txType,
        parentAmountMinor: amountMinor,
        items: input.splits ?? [],
        categoriesById,
        allowedArchivedCategoryIds: allowedArchived,
      });
      // OD-P5-01 Option A: split parent stores category_id = NULL, subcategory_id = NULL.
      resolvedCategoryId = null;
      resolvedSubcategoryId = null;
    } else {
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
      resolvedCategoryId = categoryId;
      resolvedSubcategoryId = subcategoryId;
    }

    // Preserve existing immutable FX snapshot on ordinary edits that do not change currency/amount/date/override
    const canKeepExistingSnapshot =
      Boolean(existing) &&
      !manualRateTextTrimmed &&
      existing?.txType === input.txType &&
      existing?.currencyCode === fromAccount.currencyCode &&
      existing?.amountMinor === amountMinor &&
      existing?.txDate === txDate &&
      existing?.fxSnapshot.appliedFxNumerator !== null;

    const fxSnapshot = canKeepExistingSnapshot && existing
      ? existing.fxSnapshot
      : buildImmutableTransactionFxSnapshot({
          transactionCurrencyCode: fromAccount.currencyCode,
          amountMinor,
          reportingCurrencyCode,
          txDate,
          rates,
          referenceNowUtc,
          explicitOverrideRate: manualRateTextTrimmed
            ? { rateText: manualRateTextTrimmed, source: 'MANUAL', providerName: 'Manual Entry' }
            : null,
        });

    const persistInput: PersistTransactionRowInput = {
      txType: input.txType,
      amountMinor,
      currencyCode: fromAccount.currencyCode,
      toAmountMinor: null,
      toCurrencyCode: null,
      feeMinor: null,
      feeCurrencyCode: null,
      fxSnapshot,
      accountId: fromAccount.id,
      toAccountId: null,
      categoryId: resolvedCategoryId,
      subcategoryId: resolvedSubcategoryId,
      isSplit: isSplitRequested,
      splits: normalizedSplits,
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
