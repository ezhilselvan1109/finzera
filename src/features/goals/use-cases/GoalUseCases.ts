import { nowUtcIso } from '@core/domain/LocalDate';
import { DomainRuleError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import {
  resolveGoalStatusForSaved,
  summarizeGoalsOverview,
  validateGoalContributionMutation,
  validateSaveGoalInput,
  type GoalContributionRecord,
  type GoalsOverviewSummary,
  type RecordGoalContributionInput,
  type SaveGoalInput,
  type SavingsGoalRecord,
} from '../domain/GoalPolicy';
import type { SavingsGoalRepository } from '../repositories/SavingsGoalRepository';

export interface GoalsOverviewSnapshot {
  readonly goals: readonly SavingsGoalRecord[];
  readonly summary: GoalsOverviewSummary;
}

export interface GoalDetailsSnapshot {
  readonly goal: SavingsGoalRecord;
  readonly contributions: readonly GoalContributionRecord[];
}

export class GoalUseCases {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly goalRepo: SavingsGoalRepository,
    private readonly accountRepo: AccountRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository
  ) {}

  async listGoalsOverview(options: { readonly includeArchived?: boolean } = {}): Promise<
    GoalsOverviewSnapshot
  > {
    const [prefs, fxRates] = await Promise.all([
      this.settingsRepo.loadPreferences(),
      this.fxRateRepo.listAll(),
    ]);
    const goals = await this.goalRepo.listGoals(prefs.regional.reportingCurrencyCode, options);
    const summary = summarizeGoalsOverview({
      goals,
      reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
      fxRates,
      referenceNowUtc: nowUtcIso(),
    });
    return { goals, summary };
  }

  async getGoalDetails(goalId: string): Promise<GoalDetailsSnapshot> {
    const prefs = await this.settingsRepo.loadPreferences();
    const [goal, contributions] = await Promise.all([
      this.goalRepo.getById(goalId, prefs.regional.reportingCurrencyCode),
      this.goalRepo.listContributionsForGoal(goalId),
    ]);
    if (!goal) {
      throw new DomainRuleError(`Savings goal "${goalId}" was not found.`);
    }
    return { goal, contributions };
  }

  async createGoal(input: SaveGoalInput): Promise<SavingsGoalRecord> {
    const created = await this.txManager.runInTransaction(async (conn) => {
      const [accounts, prefs] = await Promise.all([
        this.accountRepo.listAll({ includeArchived: true }, conn),
        this.settingsRepo.loadPreferencesInConnection(conn),
      ]);
      const accountsMap = new Map<string, AccountRecord>(accounts.map((a) => [a.id, a]));
      const valid = validateSaveGoalInput(input, accountsMap);
      return this.goalRepo.createInConnection(conn, {
        ...valid,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        nowUtc: nowUtcIso(),
      });
    });

    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async updateGoal(goalId: string, input: SaveGoalInput): Promise<SavingsGoalRecord> {
    const updated = await this.txManager.runInTransaction(async (conn) => {
      const [accounts, prefs] = await Promise.all([
        this.accountRepo.listAll({ includeArchived: true }, conn),
        this.settingsRepo.loadPreferencesInConnection(conn),
      ]);
      const existing = await this.goalRepo.getById(
        goalId,
        prefs.regional.reportingCurrencyCode,
        conn
      );
      if (!existing) {
        throw new DomainRuleError(`Savings goal "${goalId}" was not found.`);
      }
      const accountsMap = new Map<string, AccountRecord>(accounts.map((a) => [a.id, a]));
      const valid = validateSaveGoalInput(input, accountsMap, {
        allowArchivedAccountId: existing.linkedAccountId,
      });
      const nextStatus = resolveGoalStatusForSaved(
        existing.savedMinor,
        valid.targetMinor,
        existing.status
      );
      return this.goalRepo.updateGoalInConnection(conn, goalId, {
        ...valid,
        status: nextStatus,
        reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
        nowUtc: nowUtcIso(),
      });
    });

    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  /**
   * BR-FIN-017 & OD-P7-01: Records earmarked savings contribution or withdrawal inside one atomic
   * transaction without inflating Expense/Income KPIs or mutating account balances.
   */
  async recordContribution(input: RecordGoalContributionInput): Promise<GoalDetailsSnapshot> {
    const result = await this.txManager.runInTransaction(async (conn) => {
      const [accounts, prefs] = await Promise.all([
        this.accountRepo.listAll({ includeArchived: true }, conn),
        this.settingsRepo.loadPreferencesInConnection(conn),
      ]);
      const goal = await this.goalRepo.getById(
        input.goalId,
        prefs.regional.reportingCurrencyCode,
        conn
      );
      const accountsMap = new Map<string, AccountRecord>(accounts.map((a) => [a.id, a]));
      const valid = validateGoalContributionMutation({ goal, input, accountsById: accountsMap });
      const nowUtc = nowUtcIso();

      await this.goalRepo.insertContributionInConnection(conn, {
        goalId: valid.goal.id,
        amountMinor: valid.amountMinor,
        direction: valid.direction,
        accountId: valid.accountId,
        contributionDate: valid.contributionDate,
        note: valid.note,
        nowUtc,
      });

      const updatedGoal = await this.goalRepo.updateSavedAndStatusInConnection(
        conn,
        valid.goal.id,
        valid.nextSavedMinor,
        valid.nextStatus,
        prefs.regional.reportingCurrencyCode,
        nowUtc
      );
      const contributions = await this.goalRepo.listContributionsForGoal(valid.goal.id, conn);
      return { goal: updatedGoal, contributions };
    });

    useSessionStore.getState().bumpFocusTick();
    return result;
  }

  async archiveGoal(goalId: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const prefs = await this.settingsRepo.loadPreferencesInConnection(conn);
      const existing = await this.goalRepo.getById(
        goalId,
        prefs.regional.reportingCurrencyCode,
        conn
      );
      if (!existing) throw new DomainRuleError(`Savings goal "${goalId}" was not found.`);
      await this.goalRepo.setStatusInConnection(conn, goalId, 'ARCHIVED', nowUtcIso());
    });
    useSessionStore.getState().bumpFocusTick();
  }

  async unarchiveGoal(goalId: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      const prefs = await this.settingsRepo.loadPreferencesInConnection(conn);
      const existing = await this.goalRepo.getById(
        goalId,
        prefs.regional.reportingCurrencyCode,
        conn
      );
      if (!existing) throw new DomainRuleError(`Savings goal "${goalId}" was not found.`);
      const nextStatus = existing.savedMinor >= existing.targetMinor ? 'COMPLETED' : 'ACTIVE';
      await this.goalRepo.setStatusInConnection(conn, goalId, nextStatus, nowUtcIso());
    });
    useSessionStore.getState().bumpFocusTick();
  }

  async deleteGoal(goalId: string): Promise<void> {
    await this.txManager.runInTransaction(async (conn) => {
      await this.goalRepo.deleteInConnection(conn, goalId);
    });
    useSessionStore.getState().bumpFocusTick();
  }
}
