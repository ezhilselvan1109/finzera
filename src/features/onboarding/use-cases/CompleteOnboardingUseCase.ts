import { normalizeCurrencyCode } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { resolveOnboardingDisplayName } from '../domain/OnboardingPolicy';

export interface CompleteOnboardingInput {
  readonly displayName?: string;
  readonly reportingCurrencyCode: string;
}

export interface CompleteOnboardingResult {
  readonly displayName: string;
  readonly reportingCurrencyCode: string;
  readonly categoriesInserted: number;
  readonly onboardingCompleted: true;
}

export class CompleteOnboardingUseCase {
  constructor(
    private readonly txManager: TransactionManager,
    private readonly categoryRepo: CategoryRepository,
    private readonly settingsRepo: ApplicationSettingsRepository
  ) {}

  async completeOnboarding(input: CompleteOnboardingInput): Promise<CompleteOnboardingResult> {
    const reportingCurrencyCode = normalizeCurrencyCode(input.reportingCurrencyCode);
    const displayName = resolveOnboardingDisplayName(input.displayName);
    const grouping = reportingCurrencyCode === 'INR' ? 'INDIAN' : 'WESTERN';

    const result = await this.txManager.runInTransaction(async (conn) => {
      const seedResult = await this.categoryRepo.seedDefaultCategoriesInConnection(conn);
      await this.settingsRepo.saveRegionalPreferencesInConnection(conn, {
        displayName,
        reportingCurrencyCode,
        defaultAccountCurrencyCode: reportingCurrencyCode,
        numberGrouping: grouping,
      });
      await this.settingsRepo.setOnboardingCompletedInConnection(conn, true);

      return {
        displayName,
        reportingCurrencyCode,
        categoriesInserted: seedResult.insertedCount,
        onboardingCompleted: true as const,
      };
    });

    const refreshedPrefs = await this.settingsRepo.loadPreferences();
    const store = useSessionStore.getState();
    store.setPreferences(refreshedPrefs);
    store.setOnboardingCompleted(true);
    store.bumpFocusTick();

    return result;
  }
}
