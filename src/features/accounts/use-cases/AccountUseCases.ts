import { useSessionStore } from '@core/session/SessionStore';
import {
  computeAccountsOverviewSummary,
  type AccountRecord,
  type AccountType,
  type AccountsOverviewSummary,
} from '../domain/AccountPolicy';
import type {
  AccountRepository,
  CreateAccountInput,
  UpdateAccountInput,
} from '../repositories/AccountRepository';

export class AccountUseCases {
  private onReminderSourceChangedHook?: () => Promise<void>;

  constructor(private readonly accountRepo: AccountRepository) {}

  registerOnReminderSourceChangedHook(hook: () => Promise<void>): void {
    this.onReminderSourceChangedHook = hook;
  }

  private async notifyReminderSourceChanged(): Promise<void> {
    if (this.onReminderSourceChangedHook) {
      await this.onReminderSourceChangedHook();
    }
  }

  async listAccounts(options: {
    readonly accountType?: AccountType;
    readonly includeArchived?: boolean;
  } = {}): Promise<AccountRecord[]> {
    return this.accountRepo.listAll(options);
  }

  async listActivePickerAccounts(accountType?: AccountType): Promise<AccountRecord[]> {
    return this.accountRepo.listAll({ accountType, includeArchived: false });
  }

  async getOverview(): Promise<{
    readonly accounts: AccountRecord[];
    readonly summary: AccountsOverviewSummary;
  }> {
    const accounts = await this.accountRepo.listAll({ includeArchived: true });
    return {
      accounts,
      summary: computeAccountsOverviewSummary(accounts),
    };
  }

  async getAccountDetails(id: string): Promise<{
    readonly account: AccountRecord | null;
    readonly referenceCount: number;
    readonly currencyLocked: boolean;
  }> {
    const [account, refs] = await Promise.all([
      this.accountRepo.getById(id),
      this.accountRepo.getReferenceCounts(id),
    ]);
    return {
      account,
      referenceCount: refs.total,
      currencyLocked: refs.total > 0,
    };
  }

  async createAccount(input: CreateAccountInput): Promise<AccountRecord> {
    const created = await this.accountRepo.createAccount(input);
    if (created.accountType === 'CREDIT_CARD') {
      await this.notifyReminderSourceChanged();
    }
    useSessionStore.getState().bumpFocusTick();
    return created;
  }

  async updateAccount(id: string, input: UpdateAccountInput): Promise<AccountRecord> {
    const updated = await this.accountRepo.updateAccount(id, input);
    if (updated.accountType === 'CREDIT_CARD') {
      await this.notifyReminderSourceChanged();
    }
    useSessionStore.getState().bumpFocusTick();
    return updated;
  }

  async archiveAccount(id: string): Promise<AccountRecord> {
    const archived = await this.accountRepo.archiveAccount(id);
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return archived;
  }

  async unarchiveAccount(id: string): Promise<AccountRecord> {
    const restored = await this.accountRepo.unarchiveAccount(id);
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
    return restored;
  }

  async deleteUnusedAccount(id: string): Promise<void> {
    await this.accountRepo.deleteUnusedAccount(id);
    await this.notifyReminderSourceChanged();
    useSessionStore.getState().bumpFocusTick();
  }
}
