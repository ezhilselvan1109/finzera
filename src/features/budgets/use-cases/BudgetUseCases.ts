import { nowUtcIso, todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { formatMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { SQLiteConnection } from '@database/types';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import type { FxRateEntry } from '@features/fx/domain/FxConversionPolicy';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { NotificationRecord } from '@features/notifications/domain/NotificationPolicy';
import type { NotificationRepository } from '@features/notifications/repositories/NotificationRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import type { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import {
  buildBudgetThresholdDedupKey,
  evaluateBudgetUtilization,
  resolveBudgetPeriodWindow,
  resolveTriggeredBudgetThreshold,
  validateBudgetInput,
  type BudgetRecord,
  type BudgetThresholdPercent,
  type BudgetUtilizationSummary,
  type SaveBudgetInput,
} from '../domain/BudgetPolicy';
import type { BudgetRepository } from '../repositories/BudgetRepository';

export interface BudgetDetailsSnapshot {
  readonly summary: BudgetUtilizationSummary;
  readonly matchingTransactions: readonly TransactionRecord[];
  readonly triggeredThresholds: readonly BudgetThresholdPercent[];
}

export interface ThresholdEvaluationResult {
  readonly budgetId: string;
  readonly periodKey: string;
  readonly thresholdPct: BudgetThresholdPercent | null;
  readonly createdNotification: NotificationRecord | null;
}

export class BudgetUseCases {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly budgetRepo: BudgetRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly txQueryRepo: TransactionQueryRepository,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly notificationRepo: NotificationRepository
  ) {}

  private async loadCategoryMap(conn?: SQLiteConnection): Promise<Map<string, CategoryRecord>> {
    const categories = await this.categoryRepo.listAll({ includeArchived: true }, conn);
    return new Map(categories.map((c) => [c.id, c]));
  }

  async listBudgets(options: { includeArchived?: boolean } = {}): Promise<BudgetRecord[]> {
    return this.budgetRepo.listAll(options);
  }

  async getBudgetById(budgetId: string): Promise<BudgetRecord | null> {
    return this.budgetRepo.getById(budgetId);
  }

  async listUtilizationSummaries(params: {
    readonly referenceDate?: LocalDate;
    readonly includeArchived?: boolean;
  } = {}): Promise<BudgetUtilizationSummary[]> {
    const referenceDate = params.referenceDate ?? todayLocalDate();
    const referenceNowUtc = nowUtcIso();
    const [budgets, prefs, categoriesMap, fxRates] = await Promise.all([
      this.budgetRepo.listAll({ includeArchived: params.includeArchived }),
      this.settingsRepo.loadPreferences(),
      this.loadCategoryMap(),
      this.fxRateRepo.listAll(),
    ]);

    if (budgets.length === 0) {
      return [];
    }

    const windows = budgets.map((b) =>
      resolveBudgetPeriodWindow(
        b,
        referenceDate,
        prefs.regional.weekStartsOn,
        prefs.regional.firstDayOfMonth
      )
    );

    let minStart = windows[0]!.startDate;
    let maxEnd = windows[0]!.endDate;
    for (const w of windows) {
      if (w.startDate < minStart) minStart = w.startDate;
      if (w.endDate > maxEnd) maxEnd = w.endDate;
    }

    const ledger = await this.txQueryRepo.queryLedger({
      startDate: minStart,
      endDate: maxEnd,
      limit: 5000,
      skipTagLoad: true,
    });

    const txById = new Map<string, TransactionRecord>(ledger.items.map((tx) => [tx.id, tx]));
    await this.hydrateMissingRefundParents(ledger.items, txById);

    return budgets.map((budget) =>
      evaluateBudgetUtilization({
        budget,
        transactions: ledger.items,
        transactionsById: txById,
        categoriesById: categoriesMap,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        fxRates,
        referenceDate,
        referenceNowUtc,
        weekStartsOn: prefs.regional.weekStartsOn,
        firstDayOfMonth: prefs.regional.firstDayOfMonth,
      })
    );
  }

  async getBudgetDetails(
    budgetId: string,
    referenceDate: LocalDate = todayLocalDate()
  ): Promise<BudgetDetailsSnapshot> {
    const budget = await this.budgetRepo.getById(budgetId);
    if (!budget) {
      throw new DomainRuleError(`Budget "${budgetId}" was not found.`);
    }

    const referenceNowUtc = nowUtcIso();
    const [prefs, categoriesMap, fxRates] = await Promise.all([
      this.settingsRepo.loadPreferences(),
      this.loadCategoryMap(),
      this.fxRateRepo.listAll(),
    ]);

    const window = resolveBudgetPeriodWindow(
      budget,
      referenceDate,
      prefs.regional.weekStartsOn,
      prefs.regional.firstDayOfMonth
    );

    const ledger = await this.txQueryRepo.queryLedger({
      startDate: window.startDate,
      endDate: window.endDate,
      limit: 5000,
      skipTagLoad: false,
    });

    const txById = new Map<string, TransactionRecord>(ledger.items.map((tx) => [tx.id, tx]));
    await this.hydrateMissingRefundParents(ledger.items, txById);

    const summary = evaluateBudgetUtilization({
      budget,
      transactions: ledger.items,
      transactionsById: txById,
      categoriesById: categoriesMap,
      reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
      fxRates,
      referenceDate,
      referenceNowUtc,
      weekStartsOn: prefs.regional.weekStartsOn,
      firstDayOfMonth: prefs.regional.firstDayOfMonth,
    });

    const matchingSet = new Set(summary.matchingTransactionIds);
    const matchingTransactions = ledger.items.filter((tx) => matchingSet.has(tx.id));

    const triggeredThresholds: BudgetThresholdPercent[] = [];
    for (const pct of [50, 75, 90, 100] as const) {
      const enabled =
        (pct === 50 && budget.alert50) ||
        (pct === 75 && budget.alert75) ||
        (pct === 90 && budget.alert90) ||
        (pct === 100 && budget.alert100);
      if (enabled && summary.utilizationPct !== null && summary.utilizationPct >= pct) {
        triggeredThresholds.push(pct);
      }
    }

    return { summary, matchingTransactions, triggeredThresholds };
  }

  private async hydrateMissingRefundParents(
    items: readonly TransactionRecord[],
    txById: Map<string, TransactionRecord>
  ): Promise<void> {
    const missingParentIds = new Set<string>();
    for (const tx of items) {
      if (
        tx.txType === 'REFUND' &&
        tx.parentTransactionId &&
        tx.categoryId === null &&
        !txById.has(tx.parentTransactionId)
      ) {
        missingParentIds.add(tx.parentTransactionId);
      }
    }
    if (missingParentIds.size === 0) return;

    const parents = await this.txQueryRepo.getTransactionsByIds(Array.from(missingParentIds));
    for (const parent of parents) {
      txById.set(parent.id, parent);
    }
  }

  async createBudget(input: SaveBudgetInput): Promise<BudgetRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const categoriesMap = await this.loadCategoryMap(conn);
      const valid = validateBudgetInput(input, categoriesMap);
      return this.budgetRepo.createInConnection(conn, valid, nowUtcIso());
    });

    useSessionStore.getState().bumpFocusTick();
    await this.evaluateThresholds({ referenceDate: created.startDate });
    return created;
  }

  async updateBudget(budgetId: string, input: SaveBudgetInput): Promise<BudgetRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.budgetRepo.getById(budgetId, conn);
      if (!existing) {
        throw new DomainRuleError(`Budget "${budgetId}" was not found.`);
      }
      const categoriesMap = await this.loadCategoryMap(conn);
      const valid = validateBudgetInput(input, categoriesMap, new Set(existing.categoryIds));
      return this.budgetRepo.updateInConnection(conn, budgetId, valid, nowUtcIso());
    });

    useSessionStore.getState().bumpFocusTick();
    await this.evaluateThresholds({ referenceDate: updated.startDate });
    return updated;
  }

  async setBudgetArchived(budgetId: string, archived: boolean): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.budgetRepo.getById(budgetId, conn);
      if (!existing) {
        throw new DomainRuleError(`Budget "${budgetId}" was not found.`);
      }
      await this.budgetRepo.setActiveInConnection(conn, budgetId, !archived, nowUtcIso());
    });
    useSessionStore.getState().bumpFocusTick();
  }

  async deleteBudget(budgetId: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const existing = await this.budgetRepo.getById(budgetId, conn);
      if (!existing) {
        throw new DomainRuleError(`Budget "${budgetId}" was not found.`);
      }
      await this.budgetRepo.deleteInConnection(conn, budgetId);
    });
    useSessionStore.getState().bumpFocusTick();
  }

  /**
   * TSK-0602-01 (`FEAT-06-02`): Evaluates active budgets for `referenceDate`, emitting at most
   * 1 deduplicated alert per `(budget_id, periodKey, percentage)` via `NotificationRepository`.
   */
  async evaluateThresholds(params: {
    readonly referenceDate?: LocalDate;
    readonly suppressAlertsIfPreferenceDisabled?: boolean;
  } = {}): Promise<ThresholdEvaluationResult[]> {
    const referenceDate = params.referenceDate ?? todayLocalDate();
    const referenceNowUtc = nowUtcIso();
    const [budgets, prefs, categoriesMap, fxRates, notifPrefs] = await Promise.all([
      this.budgetRepo.listAll({ includeArchived: false }),
      this.settingsRepo.loadPreferences(),
      this.loadCategoryMap(),
      this.fxRateRepo.listAll(),
      this.settingsRepo.getSettingJson('notification_preferences_v1'),
    ]);

    if (budgets.length === 0) {
      return [];
    }

    let budgetAlertsEnabled = true;
    if (notifPrefs) {
      try {
        const parsed = JSON.parse(notifPrefs) as { budgetAlertsEnabled?: boolean };
        if (parsed.budgetAlertsEnabled === false) {
          budgetAlertsEnabled = false;
        }
      } catch {
        budgetAlertsEnabled = true;
      }
    }

    const windows = budgets.map((b) =>
      resolveBudgetPeriodWindow(
        b,
        referenceDate,
        prefs.regional.weekStartsOn,
        prefs.regional.firstDayOfMonth
      )
    );
    let minStart = windows[0]!.startDate;
    let maxEnd = windows[0]!.endDate;
    for (const w of windows) {
      if (w.startDate < minStart) minStart = w.startDate;
      if (w.endDate > maxEnd) maxEnd = w.endDate;
    }

    const ledger = await this.txQueryRepo.queryLedger({
      startDate: minStart,
      endDate: maxEnd,
      limit: 5000,
      skipTagLoad: true,
    });
    const txById = new Map<string, TransactionRecord>(ledger.items.map((tx) => [tx.id, tx]));
    await this.hydrateMissingRefundParents(ledger.items, txById);

    const hideBalances = prefs.security.hideBalances;
    const sessionOverride = useSessionStore.getState().hideBalancesSessionOverride;
    const shouldMask = sessionOverride ?? hideBalances;

    const results: ThresholdEvaluationResult[] = [];
    for (const budget of budgets) {
      const summary = evaluateBudgetUtilization({
        budget,
        transactions: ledger.items,
        transactionsById: txById,
        categoriesById: categoriesMap,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        fxRates: fxRates as readonly FxRateEntry[],
        referenceDate,
        referenceNowUtc,
        weekStartsOn: prefs.regional.weekStartsOn,
        firstDayOfMonth: prefs.regional.firstDayOfMonth,
      });

      const thresholdPct = resolveTriggeredBudgetThreshold(budget, summary.utilizationPct);
      if (thresholdPct === null || (!budgetAlertsEnabled && params.suppressAlertsIfPreferenceDisabled !== false)) {
        results.push({
          budgetId: budget.id,
          periodKey: summary.periodWindow.periodKey,
          thresholdPct,
          createdNotification: null,
        });
        continue;
      }

      const dedupKey = buildBudgetThresholdDedupKey(
        budget.id,
        summary.periodWindow.periodKey,
        thresholdPct
      );
      const spentText =
        shouldMask || summary.spentMinor === null
          ? `${summary.utilizationPct ?? thresholdPct}%`
          : `${formatMinorUnits(summary.spentMinor as MoneyMinorUnits, summary.reportingCurrencyCode)} of ${formatMinorUnits(summary.limitMinor, summary.reportingCurrencyCode)} (${summary.utilizationPct}%)`;

      const title =
        thresholdPct >= 100
          ? `Budget exceeded: ${budget.name}`
          : `Budget alert (${thresholdPct}%): ${budget.name}`;
      const body = `Spending for "${budget.name}" (${summary.periodWindow.startDate} to ${summary.periodWindow.endDate}) reached ${spentText}.`;

      const created = await this.notificationRepo.insertDeduplicated(
        {
          category: 'BUDGET',
          title,
          body,
          dedupKey,
          targetRoute: 'BudgetDetails',
          targetParamsJson: JSON.stringify({ budgetId: budget.id }),
        },
        undefined,
        referenceNowUtc
      );

      if (created) {
        useSessionStore.getState().bumpFocusTick();
      }

      results.push({
        budgetId: budget.id,
        periodKey: summary.periodWindow.periodKey,
        thresholdPct,
        createdNotification: created,
      });
    }

    return results;
  }
}
