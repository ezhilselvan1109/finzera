import { nowUtcIso } from '@core/domain/LocalDate';
import type { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import type { DebtRepository } from '@features/debts/repositories/DebtRepository';
import type { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import type { SavingsGoalRepository } from '@features/goals/repositories/SavingsGoalRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import {
  computeNetWorthBalanceSheet,
  type NetWorthBalanceSheetSnapshot,
} from '../domain/NetWorthPolicy';

export interface NetWorthScreenData {
  readonly balanceSheet: NetWorthBalanceSheetSnapshot;
  readonly activeGoalsCount: number;
}

export class GetNetWorthUseCase {
  constructor(
    private readonly accountRepo: AccountRepository,
    private readonly debtRepo: DebtRepository,
    private readonly fxRateRepo: FxRateRepository,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly goalRepo?: SavingsGoalRepository
  ) {}

  async execute(): Promise<NetWorthScreenData> {
    const [accounts, debts, fxRates, prefs] = await Promise.all([
      this.accountRepo.listAll({ includeArchived: false }),
      this.debtRepo.listDebts({ status: 'ACTIVE_ONLY' }),
      this.fxRateRepo.listAll(),
      this.settingsRepo.loadPreferences(),
    ]);

    const goals = this.goalRepo
      ? await this.goalRepo.listGoals(prefs.regional.reportingCurrencyCode, {
          includeArchived: false,
        })
      : [];

    const balanceSheet = computeNetWorthBalanceSheet({
      accounts,
      debts,
      reportingCurrencyCode: prefs.regional.reportingCurrencyCode,
      fxRates,
      referenceNowUtc: nowUtcIso(),
    });

    return {
      balanceSheet,
      activeGoalsCount: goals.length,
    };
  }
}
