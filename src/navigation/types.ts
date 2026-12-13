import type { LocalDate } from '@core/domain/LocalDate';
import type { AccountType } from '@features/accounts/domain/AccountPolicy';
import type { CategoryTxType } from '@features/categories/domain/CategoryPolicy';
import type { LedgerTypeTab } from '@features/transactions/domain/TransactionFilterPolicy';
import type { UserEditableTxType } from '@features/transactions/domain/TransactionPolicy';

export type MainTabKey = 'Home' | 'Transactions' | 'Calendar' | 'Analysis' | 'More';

export type RootStackParamList = {
  OnboardingWelcome: undefined;
  OnboardingProfile: undefined;
  OnboardingPinSetup: { displayName: string; currencyCode: string };
  OnboardingBiometric: { displayName: string; currencyCode: string };
  WorkspaceShell: { initialTab?: MainTabKey } | undefined;
  Settings: undefined;
  SecurityAndPrivacy: undefined;
  RecoveryDiagnostics: { errorMessage?: string | null } | undefined;
  AccountsOverview: undefined;
  AccountDetails: { accountId: string };
  AddEditAccount: { accountId?: string; presetAccountType?: AccountType } | undefined;
  Categories: undefined;
  AddEditCategory:
    | { categoryId?: string; presetTxType?: CategoryTxType; presetParentId?: string | null }
    | undefined;
  TagsManager: undefined;
  AddEditTransaction:
    | {
        mode?: 'CREATE' | 'EDIT' | 'DUPLICATE';
        transactionId?: string;
        initialType?: UserEditableTxType;
        presetAccountId?: string;
        presetToAccountId?: string;
        presetAmountMinor?: number;
        presetTitle?: string;
        presetDate?: LocalDate;
      }
    | undefined;
  TransactionDetails: { transactionId: string };
  CustomDateView:
    | {
        initialFromDate?: LocalDate;
        initialToDate?: LocalDate;
        initialTypeTab?: LedgerTypeTab;
        initialCategoryId?: string;
        initialCategoryLabel?: string;
      }
    | undefined;
  Budgets: undefined;
  BudgetDetails: { budgetId: string; referenceDate?: LocalDate };
  AddEditBudget: { budgetId?: string } | undefined;
  ScheduledTransactions: { scheduleId?: string } | undefined;
  AddEditSchedule:
    | {
        scheduleId?: string;
        presetTxType?: UserEditableTxType;
        presetTitle?: string;
        presetAmountMinor?: number;
        presetAccountId?: string;
        presetToAccountId?: string;
        presetCategoryId?: string | null;
        presetSubcategoryId?: string | null;
        presetNotes?: string | null;
      }
    | undefined;
  DebtsAndContacts: { initialTab?: 'LENDING' | 'BORROWING' | 'CONTACTS' } | undefined;
  DebtDetails: { debtId: string };
  ContactDetails: { contactId: string };
  DayView: { date?: LocalDate } | undefined;
  Subscriptions: undefined;
  Notifications: undefined;
  ReceiptsVault: undefined;
  SavingsGoals: undefined;
  NetWorth: undefined;
  DetailedReports:
    | {
        initialPeriodMode?: 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM';
        initialReferenceDate?: LocalDate;
      }
    | undefined;
  DataManagement: undefined;
  BackupRestore: { initialTab?: 'LOCAL' | 'DRIVE' } | undefined;
  Restore: { source?: 'LOCAL_FILE' | 'GOOGLE_DRIVE' } | undefined;
  ImportExport: { initialTab?: 'EXPORT' | 'IMPORT' } | undefined;
  HelpAndAbout: undefined;
  SecurityActivityLog: undefined;
};
