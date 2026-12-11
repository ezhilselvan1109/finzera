import { nowUtcIso } from '@core/domain/LocalDate';
import { addMinorUnits, toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { ContactRepository } from '@features/contacts/repositories/ContactRepository';
import { buildImmutableTransactionFxSnapshot } from '@features/fx/domain/FxConversionPolicy';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { computeForwardAccountDeltas, computeReverseAccountDeltas } from '@features/transactions/domain/TransactionReversalPolicy';
import type { TransactionRepository } from '@features/transactions/repositories/TransactionRepository';
import {
  computeDebtStatus,
  resolvePrincipalTxType,
  resolveRepaymentTxType,
  validateCreateDebtInput,
  validateDebtRepaymentMutation,
  type CreateDebtInput,
  type DebtDirection,
  type DebtRecord,
  type DebtRepaymentRecord,
  type DebtStatus,
  type RecordDebtRepaymentInput,
  type UpdateDebtRepaymentInput,
} from '../domain/DebtPolicy';
import type { DebtRepository } from '../repositories/DebtRepository';

export interface DebtDetailsSnapshot {
  readonly debt: DebtRecord;
  readonly repayments: readonly DebtRepaymentRecord[];
}

export interface DebtTotalByCurrency {
  readonly currencyCode: string;
  readonly lentOpenMinor: number;
  readonly borrowedOpenMinor: number;
}

export class DebtUseCases {
  private onReminderSourceChangedHook?: () => Promise<void>;

  constructor(
    private readonly txManager: TransactionManager,
    private readonly debtRepo: DebtRepository,
    private readonly contactRepo: ContactRepository,
    private readonly accountRepo: AccountRepository,
    private readonly txRepo: TransactionRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository
  ) {}

  registerOnReminderSourceChangedHook(hook: () => Promise<void>): void {
    this.onReminderSourceChangedHook = hook;
  }

  private async notifyReminderSourceChanged(): Promise<void> {
    if (this.onReminderSourceChangedHook) {
      await this.onReminderSourceChangedHook();
    }
  }

  async listDebts(
    options: {
      readonly direction?: DebtDirection;
      readonly contactId?: string;
      readonly status?: DebtStatus | 'ACTIVE_ONLY';
    } = {}
  ): Promise<DebtRecord[]> {
    return this.debtRepo.listDebts(options);
  }

  async getDebtDetails(debtId: string): Promise<DebtDetailsSnapshot> {
    const [debt, repayments] = await Promise.all([
      this.debtRepo.getById(debtId),
      this.debtRepo.listRepaymentsForDebt(debtId),
    ]);
    if (!debt) {
      throw new DomainRuleError(`Debt "${debtId}" was not found.`);
    }
    return { debt, repayments };
  }

  async createDebt(input: CreateDebtInput): Promise<DebtRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const [contact, account, prefs, fxRates] = await Promise.all([
        this.contactRepo.getById(input.contactId, conn),
        this.accountRepo.getById(input.accountId, conn),
        this.settingsRepo.loadPreferencesInConnection(conn),
        this.fxRateRepo.listAll(conn),
      ]);

      const valid = validateCreateDebtInput({ input, contact, account });
      const nowUtc = nowUtcIso();
      const principalTxType = resolvePrincipalTxType(valid.direction);
      const fxSnapshot = buildImmutableTransactionFxSnapshot({
        transactionCurrencyCode: valid.account.currencyCode,
        amountMinor: valid.principalMinor,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        txDate: valid.debtDate,
        rates: fxRates,
        referenceNowUtc: nowUtc,
      });

      const principalTitle =
        valid.direction === 'LENDING'
          ? `Lent to ${valid.contact.name}`
          : `Borrowed from ${valid.contact.name}`;

      // Mutual FK safety: insert principal transaction with null debtId first, then create debt row,
      // then link transactions.debt_id -> debt.id atomically inside this TransactionManager lock.
      const principalTx = await this.txRepo.insertTransactionInConnection(
        conn,
        {
          txType: principalTxType,
          amountMinor: valid.principalMinor,
          currencyCode: valid.account.currencyCode,
          toAmountMinor: null,
          toCurrencyCode: null,
          feeMinor: null,
          feeCurrencyCode: null,
          fxSnapshot,
          accountId: valid.account.id,
          toAccountId: null,
          categoryId: null,
          subcategoryId: null,
          contactId: valid.contact.id,
          debtId: null,
          txDate: valid.debtDate,
          txTime: '09:00',
          title: principalTitle,
          notes: valid.note,
          tagIds: [],
        },
        nowUtc
      );

      const debt = await this.debtRepo.createDebtInConnection(conn, {
        contactId: valid.contact.id,
        direction: valid.direction,
        principalMinor: valid.principalMinor,
        accountId: valid.account.id,
        principalTxId: principalTx.id,
        debtDate: valid.debtDate,
        dueDate: valid.dueDate,
        note: valid.note,
        nowUtc,
      });

      await this.txRepo.setDebtLinkInConnection(conn, principalTx.id, debt.id, nowUtc);

      const forwardDeltas = computeForwardAccountDeltas({
        txType: principalTxType,
        amountMinor: valid.principalMinor,
        accountId: valid.account.id,
        accountType: valid.account.accountType,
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

      return debt;
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async recordRepayment(input: RecordDebtRepaymentInput): Promise<{
    readonly debt: DebtRecord;
    readonly repayment: DebtRepaymentRecord;
  }> {
    const result = await this.txManager.runInTransaction(async (conn) => {
      const [debt, repaymentAccount, prefs, fxRates] = await Promise.all([
        this.debtRepo.getById(input.debtId, conn),
        this.accountRepo.getById(input.accountId, conn),
        this.settingsRepo.loadPreferencesInConnection(conn),
        this.fxRateRepo.listAll(conn),
      ]);

      const valid = validateDebtRepaymentMutation({
        debt,
        repaymentAccount,
        amountMinor: input.amountMinor,
        repaymentDate: input.repaymentDate,
        note: input.note,
      });

      const nowUtc = nowUtcIso();
      const repayTxType = resolveRepaymentTxType(valid.debt.direction);
      const fxSnapshot = buildImmutableTransactionFxSnapshot({
        transactionCurrencyCode: valid.repaymentAccount.currencyCode,
        amountMinor: valid.amountMinor,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        txDate: valid.repaymentDate,
        rates: fxRates,
        referenceNowUtc: nowUtc,
      });

      const repayTitle =
        valid.debt.direction === 'LENDING'
          ? `Repaid by ${valid.debt.contactName}`
          : `Repaid to ${valid.debt.contactName}`;

      const ledgerTx = await this.txRepo.insertTransactionInConnection(
        conn,
        {
          txType: repayTxType,
          amountMinor: valid.amountMinor,
          currencyCode: valid.repaymentAccount.currencyCode,
          toAmountMinor: null,
          toCurrencyCode: null,
          feeMinor: null,
          feeCurrencyCode: null,
          fxSnapshot,
          accountId: valid.repaymentAccount.id,
          toAccountId: null,
          categoryId: null,
          subcategoryId: null,
          contactId: valid.debt.contactId,
          debtId: valid.debt.id,
          txDate: valid.repaymentDate,
          txTime: '09:00',
          title: repayTitle,
          notes: valid.note,
          tagIds: [],
        },
        nowUtc
      );

      const forwardDeltas = computeForwardAccountDeltas({
        txType: repayTxType,
        amountMinor: valid.amountMinor,
        accountId: valid.repaymentAccount.id,
        accountType: valid.repaymentAccount.accountType,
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

      const repayment = await this.debtRepo.createRepaymentInConnection(conn, {
        debtId: valid.debt.id,
        amountMinor: valid.amountMinor,
        accountId: valid.repaymentAccount.id,
        ledgerTxId: ledgerTx.id,
        repaymentDate: valid.repaymentDate,
        note: valid.note,
        nowUtc,
      });

      const updatedDebt = await this.debtRepo.updateDebtRemainingAndStatusInConnection(
        conn,
        valid.debt.id,
        valid.nextRemainingMinor,
        valid.nextStatus,
        nowUtc
      );

      return { debt: updatedDebt, repayment };
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return result;
  }

  async updateRepayment(
    repaymentId: string,
    input: UpdateDebtRepaymentInput
  ): Promise<{ readonly debt: DebtRecord; readonly repayment: DebtRepaymentRecord }> {
    const result = await this.txManager.runInTransaction(async (conn) => {
      const existingRepayment = await this.debtRepo.getRepaymentById(repaymentId, conn);
      if (!existingRepayment) {
        throw new DomainRuleError(`Repayment "${repaymentId}" was not found.`);
      }

      const [debt, oldLedgerTx, nextAccount, prefs, fxRates] = await Promise.all([
        this.debtRepo.getById(existingRepayment.debtId, conn),
        this.txRepo.getById(existingRepayment.ledgerTxId, conn),
        this.accountRepo.getById(input.accountId, conn),
        this.settingsRepo.loadPreferencesInConnection(conn),
        this.fxRateRepo.listAll(conn),
      ]);

      if (!oldLedgerTx) {
        throw new DomainRuleError('Linked repayment ledger entry was not found.');
      }

      const valid = validateDebtRepaymentMutation({
        debt,
        repaymentAccount: nextAccount,
        amountMinor: input.amountMinor,
        repaymentDate: input.repaymentDate,
        note: input.note,
        priorRepaidToAddBackMinor: existingRepayment.amountMinor,
      });

      const nowUtc = nowUtcIso();
      // 1. Reverse prior ledger transaction's balance effect
      const reverseDeltas = computeReverseAccountDeltas(oldLedgerTx);
      for (const delta of reverseDeltas) {
        await this.accountRepo.applyBalanceDeltasInConnection(
          conn,
          delta.accountId,
          delta.currentBalanceDeltaMinor,
          delta.outstandingDeltaMinor,
          nowUtc
        );
      }

      // 2. Update linked ledger transaction with recalculated FX snapshot & date/account
      const repayTxType = resolveRepaymentTxType(valid.debt.direction);
      const fxSnapshot = buildImmutableTransactionFxSnapshot({
        transactionCurrencyCode: valid.repaymentAccount.currencyCode,
        amountMinor: valid.amountMinor,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        txDate: valid.repaymentDate,
        rates: fxRates,
        referenceNowUtc: nowUtc,
      });

      await this.txRepo.updateTransactionInConnection(
        conn,
        oldLedgerTx.id,
        {
          txType: repayTxType,
          amountMinor: valid.amountMinor,
          currencyCode: valid.repaymentAccount.currencyCode,
          toAmountMinor: null,
          toCurrencyCode: null,
          feeMinor: null,
          feeCurrencyCode: null,
          fxSnapshot,
          accountId: valid.repaymentAccount.id,
          toAccountId: null,
          categoryId: null,
          subcategoryId: null,
          txDate: valid.repaymentDate,
          txTime: oldLedgerTx.txTime,
          title: oldLedgerTx.title,
          notes: valid.note,
          tagIds: [],
        },
        nowUtc
      );

      // 3. Apply new balance delta
      const forwardDeltas = computeForwardAccountDeltas({
        txType: repayTxType,
        amountMinor: valid.amountMinor,
        accountId: valid.repaymentAccount.id,
        accountType: valid.repaymentAccount.accountType,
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

      const repayment = await this.debtRepo.updateRepaymentInConnection(conn, repaymentId, {
        amountMinor: valid.amountMinor,
        accountId: valid.repaymentAccount.id,
        repaymentDate: valid.repaymentDate,
        note: valid.note,
        nowUtc,
      });

      const updatedDebt = await this.debtRepo.updateDebtRemainingAndStatusInConnection(
        conn,
        valid.debt.id,
        valid.nextRemainingMinor,
        valid.nextStatus,
        nowUtc
      );

      return { debt: updatedDebt, repayment };
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return result;
  }

  async deleteRepayment(repaymentId: string): Promise<DebtRecord> {
    const updatedDebt = await this.txManager.runInTransaction(async (conn) => {
      const repayment = await this.debtRepo.getRepaymentById(repaymentId, conn);
      if (!repayment) {
        throw new DomainRuleError(`Repayment "${repaymentId}" was not found.`);
      }
      const debt = await this.debtRepo.getById(repayment.debtId, conn);
      if (!debt) {
        throw new DomainRuleError(`Debt "${repayment.debtId}" was not found.`);
      }

      const ledgerTx = await this.txRepo.getById(repayment.ledgerTxId, conn);
      const nowUtc = nowUtcIso();

      if (ledgerTx) {
        const reverseDeltas = computeReverseAccountDeltas(ledgerTx);
        for (const delta of reverseDeltas) {
          await this.accountRepo.applyBalanceDeltasInConnection(
            conn,
            delta.accountId,
            delta.currentBalanceDeltaMinor,
            delta.outstandingDeltaMinor,
            nowUtc
          );
        }
        await this.txRepo.softDeleteInConnection(conn, ledgerTx.id, nowUtc);
      }

      await this.debtRepo.softDeleteRepaymentInConnection(conn, repayment.id, nowUtc);

      const restoredRemaining = toMoneyMinorUnits(
        Math.min(
          debt.principalMinor,
          addMinorUnits(debt.remainingMinor, repayment.amountMinor)
        )
      );
      const nextStatus = computeDebtStatus(debt.principalMinor, restoredRemaining);

      return this.debtRepo.updateDebtRemainingAndStatusInConnection(
        conn,
        debt.id,
        restoredRemaining,
        nextStatus,
        nowUtc
      );
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return updatedDebt;
  }

  async deleteDebt(debtId: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const debt = await this.debtRepo.getById(debtId, conn);
      if (!debt) {
        throw new DomainRuleError(`Debt "${debtId}" was not found.`);
      }
      const repayments = await this.debtRepo.listRepaymentsForDebt(debtId, conn);
      const nowUtc = nowUtcIso();

      // 1. Reverse and soft-delete every active repayment & its ledger tx
      for (const rep of repayments) {
        const repTx = await this.txRepo.getById(rep.ledgerTxId, conn);
        if (repTx) {
          const reverseDeltas = computeReverseAccountDeltas(repTx);
          for (const delta of reverseDeltas) {
            await this.accountRepo.applyBalanceDeltasInConnection(
              conn,
              delta.accountId,
              delta.currentBalanceDeltaMinor,
              delta.outstandingDeltaMinor,
              nowUtc
            );
          }
          await this.txRepo.softDeleteInConnection(conn, repTx.id, nowUtc);
        }
        await this.debtRepo.softDeleteRepaymentInConnection(conn, rep.id, nowUtc);
      }

      // 2. Reverse and soft-delete principal transaction
      const principalTx = await this.txRepo.getById(debt.principalTxId, conn);
      if (principalTx) {
        const reversePrincipal = computeReverseAccountDeltas(principalTx);
        for (const delta of reversePrincipal) {
          await this.accountRepo.applyBalanceDeltasInConnection(
            conn,
            delta.accountId,
            delta.currentBalanceDeltaMinor,
            delta.outstandingDeltaMinor,
            nowUtc
          );
        }
        await this.txRepo.softDeleteInConnection(conn, principalTx.id, nowUtc);
      }

      // 3. Soft-delete the debt itself
      await this.debtRepo.softDeleteDebtInConnection(conn, debt.id, nowUtc);
    });

    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
  }

  summarizeOpenByCurrency(debts: readonly DebtRecord[]): DebtTotalByCurrency[] {
    const byCurrency = new Map<string, { lent: number; borrowed: number }>();
    for (const d of debts) {
      if (d.status === 'SETTLED' || d.remainingMinor <= 0) continue;
      const entry = byCurrency.get(d.currencyCode) ?? { lent: 0, borrowed: 0 };
      if (d.direction === 'LENDING') {
        entry.lent += d.remainingMinor;
      } else {
        entry.borrowed += d.remainingMinor;
      }
      byCurrency.set(d.currencyCode, entry);
    }
    return Array.from(byCurrency.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currencyCode, v]) => ({
        currencyCode,
        lentOpenMinor: v.lent,
        borrowedOpenMinor: v.borrowed,
      }));
  }
}
