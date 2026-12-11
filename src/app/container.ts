import { Logger } from '@core/logging/Logger';
import {
  DEFAULT_DATABASE_NAME,
  generateOpenSslRandomHex32Async,
  openEncryptedExpoSQLiteConnection,
} from '@database/ExpoSQLiteClient';
import { getOrCreateDatabaseKeyHex } from '@database/KeyManager';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import type { SafetyBackupHandler, SecureKeyStorePort, SQLiteConnection } from '@database/types';
import type { NativeCryptoProvider } from '@infra/crypto/CryptoService';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import { ExpoBiometricAuthService, type BiometricAuthPort } from '@infra/security/BiometricAuthService';
import { ExpoSecureStorageService } from '@infra/security/SecureStorageService';
import { ExpoFileSystemAdapter } from '@infra/storage/ExpoFileSystemAdapter';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import { RestoreStateStore } from '@infra/storage/RestoreStateStore';
import { AccountRepository } from '@features/accounts/repositories/AccountRepository';
import { AccountUseCases } from '@features/accounts/use-cases/AccountUseCases';
import { CategoryRepository } from '@features/categories/repositories/CategoryRepository';
import { CategoryUseCases } from '@features/categories/use-cases/CategoryUseCases';
import { CompleteOnboardingUseCase } from '@features/onboarding/use-cases/CompleteOnboardingUseCase';
import { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { SecurityAndSettingsUseCases } from '@features/security/use-cases/SecurityAndSettingsUseCases';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { TagRepository } from '@features/tags/repositories/TagRepository';
import { TagUseCases } from '@features/tags/use-cases/TagUseCases';
import { HomeDashboardUseCase } from '@features/home/use-cases/HomeDashboardUseCase';
import { FxRateRepository } from '@features/fx/repositories/FxRateRepository';
import { FxUseCases } from '@features/fx/use-cases/FxUseCases';
import { TransactionQueryRepository } from '@features/transactions/repositories/TransactionQueryRepository';
import { TransactionRepository } from '@features/transactions/repositories/TransactionRepository';
import { TransactionUseCases } from '@features/transactions/use-cases/TransactionUseCases';
import { CurrencyApiFallbackProvider } from '@infra/fx/CurrencyApiFallbackProvider';
import { FrankfurterV2Provider } from '@infra/fx/FrankfurterV2Provider';
import type { FxRateProviderPort, NetworkConnectivityPort } from '@infra/fx/FxProviderTypes';
import { BudgetRepository } from '@features/budgets/repositories/BudgetRepository';
import { BudgetUseCases } from '@features/budgets/use-cases/BudgetUseCases';
import { NotificationRepository } from '@features/notifications/repositories/NotificationRepository';
import { ScheduledTransactionRepository } from '@features/scheduled/repositories/ScheduledTransactionRepository';
import { ProcessDueSchedulesUseCase } from '@features/scheduled/use-cases/ProcessDueSchedulesUseCase';
import { ScheduledUseCases } from '@features/scheduled/use-cases/ScheduledUseCases';
import { ContactRepository } from '@features/contacts/repositories/ContactRepository';
import { ContactUseCases } from '@features/contacts/use-cases/ContactUseCases';
import { DebtRepository } from '@features/debts/repositories/DebtRepository';
import { DebtUseCases } from '@features/debts/use-cases/DebtUseCases';
import { CalendarUseCases } from '@features/calendar/use-cases/CalendarUseCases';
import { SubscriptionRepository } from '@features/subscriptions/repositories/SubscriptionRepository';
import { SubscriptionUseCases } from '@features/subscriptions/use-cases/SubscriptionUseCases';
import { NotificationUseCases } from '@features/notifications/use-cases/NotificationUseCases';
import { AttachmentRepository } from '@features/attachments/repositories/AttachmentRepository';
import { AttachmentUseCases } from '@features/attachments/use-cases/AttachmentUseCases';
import { SavingsGoalRepository } from '@features/goals/repositories/SavingsGoalRepository';
import { GoalUseCases } from '@features/goals/use-cases/GoalUseCases';
import { GetNetWorthUseCase } from '@features/wealth/use-cases/GetNetWorthUseCase';
import { AnalyticsAggregationUseCase } from '@features/analytics/use-cases/AnalyticsAggregationUseCase';
import {
  ExpoAttachmentStorageAdapter,
  ExpoReceiptPickerAdapter,
  type AttachmentStoragePort,
  type ReceiptPickerPort,
} from '@infra/storage/AttachmentStoragePort';
import {
  ExpoLocalNotificationAdapter,
  type LocalNotificationPort,
} from '@infra/notifications/LocalNotificationScheduler';

export interface DatabaseInfrastructure {
  readonly connection: SQLiteConnection;
  readonly txManager: TransactionManager;
  readonly migrationRunner: MigrationRunner;
  readonly keyStore: SecureKeyStorePort;
  readonly fs: FileSystemPort;
  readonly crypto: NativeCryptoProvider;
  readonly schemaVersion: number;
  readonly sqlCipherVersion: string | null;
  readonly databaseName: string;
  readonly databasePath: string;
  readonly documentDirectory: string;
  readonly cacheDirectory: string;
  readonly rolledBackOnStartup: boolean;
}

export interface LedgerContainer {
  readonly categoryRepo: CategoryRepository;
  readonly accountRepo: AccountRepository;
  readonly tagRepo: TagRepository;
  readonly fxRateRepo: FxRateRepository;
  readonly txRepo: TransactionRepository;
  readonly txQueryRepo: TransactionQueryRepository;
  readonly categoryUseCases: CategoryUseCases;
  readonly accountUseCases: AccountUseCases;
  readonly tagUseCases: TagUseCases;
  readonly fxUseCases: FxUseCases;
  readonly txUseCases: TransactionUseCases;
  readonly budgetRepo: BudgetRepository;
  readonly notificationRepo: NotificationRepository;
  readonly budgetUseCases: BudgetUseCases;
  readonly scheduledRepo: ScheduledTransactionRepository;
  readonly scheduledUseCases: ScheduledUseCases;
  readonly processDueSchedulesUseCase: ProcessDueSchedulesUseCase;
  readonly contactRepo: ContactRepository;
  readonly debtRepo: DebtRepository;
  readonly contactUseCases: ContactUseCases;
  readonly debtUseCases: DebtUseCases;
  readonly calendarUseCase: CalendarUseCases;
  readonly subscriptionRepo: SubscriptionRepository;
  readonly subscriptionUseCases: SubscriptionUseCases;
  readonly notificationUseCases: NotificationUseCases;
  readonly attachmentRepo: AttachmentRepository;
  readonly attachmentStorage: AttachmentStoragePort;
  readonly attachmentUseCases: AttachmentUseCases;
  readonly goalRepo: SavingsGoalRepository;
  readonly goalUseCases: GoalUseCases;
  readonly getNetWorthUseCase: GetNetWorthUseCase;
  readonly analyticsUseCase: AnalyticsAggregationUseCase;
  readonly homeUseCase: HomeDashboardUseCase;
  readonly completeOnboardingUseCase: CompleteOnboardingUseCase;
}

export interface PlatformContainer {
  readonly settingsRepo: ApplicationSettingsRepository;
  readonly securityEventRepo: SecurityEventRepository;
  readonly biometricService: BiometricAuthPort;
  readonly securityUseCases: SecurityAndSettingsUseCases;
}

export interface AppContainer {
  readonly infra: DatabaseInfrastructure;
  readonly ledger: LedgerContainer;
  readonly platform: PlatformContainer;
  readonly schemaVersion: number;
  readonly sqlCipherVersion: string | null;
  readonly securityUseCases: SecurityAndSettingsUseCases;
  readonly settingsRepo: ApplicationSettingsRepository;
  close(): Promise<void>;
}

export interface ContainerBootstrapOverrides {
  readonly databaseName?: string;
  readonly connectionOverride?: SQLiteConnection;
  readonly sqlCipherVersionOverride?: string | null;
  readonly keyStore?: SecureKeyStorePort;
  readonly fs?: FileSystemPort;
  readonly crypto?: NativeCryptoProvider;
  readonly biometricService?: BiometricAuthPort;
  readonly fxPrimaryProvider?: FxRateProviderPort;
  readonly fxFallbackProvider?: FxRateProviderPort | null;
  readonly networkConnectivityPort?: NetworkConnectivityPort;
  readonly localNotificationPort?: LocalNotificationPort;
  readonly attachmentStoragePort?: AttachmentStoragePort;
  readonly receiptPickerPort?: ReceiptPickerPort;
  readonly documentDirectoryUri?: string;
  readonly cacheDirectoryUri?: string;
  readonly nowMs?: () => number;
}

function createDefaultDirectories(): { documentDir: string; cacheDir: string } {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const expoFs = require('expo-file-system') as {
    Paths?: { document?: { uri?: string }; cache?: { uri?: string } };
  };
  const docUri = expoFs.Paths?.document?.uri ?? '';
  const cacheUri = expoFs.Paths?.cache?.uri ?? '';
  return {
    documentDir: docUri.replace(/\/+$/, ''),
    cacheDir: cacheUri.replace(/\/+$/, ''),
  };
}

function joinPath(base: string, segment: string): string {
  if (!base) return segment;
  return `${base.replace(/\/+$/, '')}/${segment.replace(/^\/+/, '')}`;
}

export async function createDatabaseInfrastructure(
  overrides: ContainerBootstrapOverrides = {}
): Promise<DatabaseInfrastructure> {
  const databaseName = overrides.databaseName ?? DEFAULT_DATABASE_NAME;
  const keyStore = overrides.keyStore ?? new ExpoSecureStorageService();
  const fs = overrides.fs ?? new ExpoFileSystemAdapter();
  const crypto = overrides.crypto ?? QuickCryptoProvider.createDefault();

  let documentDir = overrides.documentDirectoryUri;
  let cacheDir = overrides.cacheDirectoryUri;
  if (documentDir === undefined || cacheDir === undefined) {
    const defaults = createDefaultDirectories();
    documentDir = documentDir ?? defaults.documentDir;
    cacheDir = cacheDir ?? defaults.cacheDir;
  }

  const databasePath = joinPath(documentDir, `SQLite/${databaseName}`);
  const restoreMarkerPath = joinPath(documentDir, 'restore_state.json');

  const restoreStore = new RestoreStateStore(fs, restoreMarkerPath, crypto);
  const recoveryOutcome = await restoreStore.recoverInterruptedRestoreIfNeeded();
  const rolledBackOnStartup = recoveryOutcome === 'ROLLED_BACK';
  if (rolledBackOnStartup) {
    Logger.warn('Boot', 'Rolled back interrupted restore using safety copy.');
  }

  let connection: SQLiteConnection;
  let sqlCipherVersion: string | null;

  if (overrides.connectionOverride) {
    connection = overrides.connectionOverride;
    sqlCipherVersion = overrides.sqlCipherVersionOverride ?? null;
  } else {
    const { keyHex } = await getOrCreateDatabaseKeyHex(
      keyStore,
      generateOpenSslRandomHex32Async
    );
    const opened = await openEncryptedExpoSQLiteConnection(databaseName, keyHex);
    connection = opened.connection;
    sqlCipherVersion = opened.sqlCipherVersion;
  }

  const txManager = new TransactionManager(connection);
  const safetyBackupHandler: SafetyBackupHandler | undefined = cacheDir
    ? {
        async createPreMigrationBackup(currentVersion: number): Promise<string> {
          const snapDir = joinPath(cacheDir, 'migrations');
          await fs.ensureDirectory(snapDir);
          const targetPath = joinPath(
            snapDir,
            `pre_migrate_v${currentVersion}_${Date.now()}.db`
          );
          if (typeof connection.exportConsistentSnapshotAsync === 'function') {
            await connection.exportConsistentSnapshotAsync(targetPath);
          }
          return targetPath;
        },
        async cleanupPreMigrationBackup(backupPath: string): Promise<void> {
          await fs.deleteFileIfExists(backupPath);
        },
      }
    : undefined;

  const migrationRunner = new MigrationRunner(
    connection,
    txManager,
    DATABASE_MIGRATIONS,
    safetyBackupHandler
  );
  const schemaVersion = await migrationRunner.runPendingMigrations();

  return {
    connection,
    txManager,
    migrationRunner,
    keyStore,
    fs,
    crypto,
    schemaVersion,
    sqlCipherVersion,
    databaseName,
    databasePath,
    documentDirectory: documentDir,
    cacheDirectory: cacheDir,
    rolledBackOnStartup,
  };
}

export function createLedgerContainer(
  infra: DatabaseInfrastructure,
  platform?: PlatformContainer,
  overrides: Pick<
    ContainerBootstrapOverrides,
    | 'fxPrimaryProvider'
    | 'fxFallbackProvider'
    | 'networkConnectivityPort'
    | 'localNotificationPort'
    | 'attachmentStoragePort'
    | 'receiptPickerPort'
    | 'nowMs'
  > = {}
): LedgerContainer {
  const categoryRepo = new CategoryRepository(infra.connection, infra.txManager);
  const accountRepo = new AccountRepository(infra.connection, infra.txManager);
  const tagRepo = new TagRepository(infra.connection, infra.txManager);
  const fxRateRepo = new FxRateRepository(infra.connection, infra.txManager);
  const txRepo = new TransactionRepository(infra.connection, infra.txManager);
  const txQueryRepo = new TransactionQueryRepository(infra.connection, infra.txManager);
  const budgetRepo = new BudgetRepository(infra.connection, infra.txManager);
  const notificationRepo = new NotificationRepository(infra.connection, infra.txManager);
  const scheduledRepo = new ScheduledTransactionRepository(infra.connection, infra.txManager);
  const contactRepo = new ContactRepository(infra.connection, infra.txManager);
  const debtRepo = new DebtRepository(infra.connection, infra.txManager);
  const subscriptionRepo = new SubscriptionRepository(infra.connection, infra.txManager);
  const settingsRepo =
    platform?.settingsRepo ?? new ApplicationSettingsRepository(infra.connection, infra.txManager);

  const primaryProvider = overrides.fxPrimaryProvider ?? new FrankfurterV2Provider();
  const fallbackProvider =
    overrides.fxFallbackProvider === undefined
      ? new CurrencyApiFallbackProvider()
      : overrides.fxFallbackProvider;

  const categoryUseCases = new CategoryUseCases(categoryRepo);
  const accountUseCases = new AccountUseCases(accountRepo);
  const tagUseCases = new TagUseCases(tagRepo);
  const fxUseCases = new FxUseCases(
    fxRateRepo,
    settingsRepo,
    primaryProvider,
    fallbackProvider,
    overrides.networkConnectivityPort,
    overrides.nowMs
  );
  const txUseCases = new TransactionUseCases(
    infra.txManager,
    txRepo,
    txQueryRepo,
    accountRepo,
    categoryRepo,
    fxRateRepo,
    settingsRepo
  );
  const budgetUseCases = new BudgetUseCases(
    infra.txManager,
    budgetRepo,
    categoryRepo,
    txQueryRepo,
    settingsRepo,
    fxRateRepo,
    notificationRepo
  );
  const scheduledUseCases = new ScheduledUseCases(
    infra.txManager,
    scheduledRepo,
    txRepo,
    txQueryRepo,
    accountRepo,
    categoryRepo,
    fxRateRepo,
    settingsRepo
  );
  const processDueSchedulesUseCase = new ProcessDueSchedulesUseCase(
    infra.txManager,
    scheduledRepo,
    txRepo,
    accountRepo,
    fxRateRepo,
    settingsRepo,
    notificationRepo
  );
  const contactUseCases = new ContactUseCases(infra.txManager, contactRepo, debtRepo);
  const debtUseCases = new DebtUseCases(
    infra.txManager,
    debtRepo,
    contactRepo,
    accountRepo,
    txRepo,
    fxRateRepo,
    settingsRepo
  );
  const calendarUseCase = new CalendarUseCases(
    infra.connection,
    txQueryRepo,
    scheduledRepo,
    debtRepo,
    fxRateRepo,
    settingsRepo
  );
  const subscriptionUseCases = new SubscriptionUseCases(
    infra.txManager,
    subscriptionRepo,
    scheduledRepo,
    txQueryRepo,
    accountRepo,
    categoryRepo,
    fxRateRepo,
    settingsRepo
  );
  const localNotificationPort =
    overrides.localNotificationPort ?? new ExpoLocalNotificationAdapter();
  const notificationUseCases = new NotificationUseCases(
    infra.txManager,
    notificationRepo,
    settingsRepo,
    scheduledRepo,
    accountRepo,
    debtRepo,
    subscriptionRepo,
    localNotificationPort
  );
  const evaluateBudgetsForDates = async (dates: readonly import('@core/domain/LocalDate').LocalDate[]) => {
    for (const d of dates) {
      await budgetUseCases.evaluateThresholds({ referenceDate: d });
    }
  };
  scheduledUseCases.registerOnExpensePostedHook(evaluateBudgetsForDates);
  processDueSchedulesUseCase.registerOnExpensePostedHook(evaluateBudgetsForDates);
  const resyncOsReminders = () =>
    notificationUseCases.rescheduleOsTriggersOnly().then(() => undefined);
  scheduledUseCases.registerOnReminderSourceChangedHook(resyncOsReminders);
  debtUseCases.registerOnReminderSourceChangedHook(resyncOsReminders);
  subscriptionUseCases.registerOnReminderSourceChangedHook(resyncOsReminders);
  accountUseCases.registerOnReminderSourceChangedHook(resyncOsReminders);
  txUseCases.registerPostMutationHook(async (event) => {
    if (event.touchesCreditCard) {
      await resyncOsReminders();
    }
    if (
      event.kind === 'SOFT_DELETE' ||
      (event.txType !== 'EXPENSE' && event.txType !== 'REFUND')
    ) {
      return;
    }
    await budgetUseCases.evaluateThresholds({ referenceDate: event.txDate });
  });
  const attachmentRepo = new AttachmentRepository(infra.connection);
  const attachmentStorage =
    overrides.attachmentStoragePort ??
    new ExpoAttachmentStorageAdapter(infra.documentDirectory, infra.fs, infra.crypto);
  const receiptPicker = overrides.receiptPickerPort ?? new ExpoReceiptPickerAdapter();
  const attachmentUseCases = new AttachmentUseCases(
    infra.txManager,
    attachmentRepo,
    txRepo,
    attachmentStorage,
    receiptPicker
  );
  const goalRepo = new SavingsGoalRepository(infra.connection);
  const goalUseCases = new GoalUseCases(
    infra.txManager,
    goalRepo,
    accountRepo,
    fxRateRepo,
    settingsRepo
  );
  const getNetWorthUseCase = new GetNetWorthUseCase(
    accountRepo,
    debtRepo,
    fxRateRepo,
    settingsRepo,
    goalRepo
  );
  const analyticsUseCase = new AnalyticsAggregationUseCase(
    infra.connection,
    categoryRepo,
    fxRateRepo,
    settingsRepo
  );
  const homeUseCase = new HomeDashboardUseCase(
    infra.connection,
    accountRepo,
    txQueryRepo,
    fxRateRepo,
    settingsRepo
  );
  const completeOnboardingUseCase = new CompleteOnboardingUseCase(
    infra.txManager,
    categoryRepo,
    settingsRepo
  );

  return {
    categoryRepo,
    accountRepo,
    tagRepo,
    fxRateRepo,
    txRepo,
    txQueryRepo,
    categoryUseCases,
    accountUseCases,
    tagUseCases,
    fxUseCases,
    txUseCases,
    budgetRepo,
    notificationRepo,
    budgetUseCases,
    scheduledRepo,
    scheduledUseCases,
    processDueSchedulesUseCase,
    contactRepo,
    debtRepo,
    contactUseCases,
    debtUseCases,
    calendarUseCase,
    subscriptionRepo,
    subscriptionUseCases,
    notificationUseCases,
    attachmentRepo,
    attachmentStorage,
    attachmentUseCases,
    goalRepo,
    goalUseCases,
    getNetWorthUseCase,
    analyticsUseCase,
    homeUseCase,
    completeOnboardingUseCase,
  };
}

export function createPlatformContainer(
  infra: DatabaseInfrastructure,
  overrides: Pick<ContainerBootstrapOverrides, 'biometricService' | 'nowMs'> = {}
): PlatformContainer {
  const settingsRepo = new ApplicationSettingsRepository(infra.connection, infra.txManager);
  const securityEventRepo = new SecurityEventRepository(infra.connection, infra.txManager);
  const biometricService = overrides.biometricService ?? new ExpoBiometricAuthService();

  const securityUseCases = new SecurityAndSettingsUseCases(
    infra.keyStore,
    infra.crypto,
    biometricService,
    settingsRepo,
    securityEventRepo,
    infra.txManager,
    overrides.nowMs
  );

  return {
    settingsRepo,
    securityEventRepo,
    biometricService,
    securityUseCases,
  };
}

let activeContainer: AppContainer | null = null;

export async function initializeAppContainer(
  overrides: ContainerBootstrapOverrides = {}
): Promise<AppContainer> {
  if (activeContainer && !overrides.connectionOverride) {
    return activeContainer;
  }
  const infra = await createDatabaseInfrastructure(overrides);
  const platform = createPlatformContainer(infra, overrides);
  const ledger = createLedgerContainer(infra, platform, overrides);

  const container: AppContainer = {
    infra,
    ledger,
    platform,
    schemaVersion: infra.schemaVersion,
    sqlCipherVersion: infra.sqlCipherVersion,
    securityUseCases: platform.securityUseCases,
    settingsRepo: platform.settingsRepo,
    async close() {
      await infra.connection.closeAsync();
      if (activeContainer === container) {
        activeContainer = null;
      }
    },
  };

  activeContainer = container;
  return container;
}

export function getAppContainer(): AppContainer {
  if (!activeContainer) {
    throw new Error('AppContainer has not been initialized yet.');
  }
  return activeContainer;
}

export function resetAppContainerForTests(): void {
  activeContainer = null;
}
