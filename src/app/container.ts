import { Logger } from '@core/logging/Logger';
import {
  DEFAULT_DATABASE_NAME,
  generateOpenSslRandomHex32Async,
  openEncryptedExpoSQLiteConnection,
  verifyAndRekeyStagedSqlCipherDatabaseAsync,
} from '@database/ExpoSQLiteClient';
import { getOrCreateDatabaseKeyHex } from '@database/KeyManager';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import type { SafetyBackupHandler, SecureKeyStorePort, SQLiteConnection } from '@database/types';
import { useSessionStore } from '@core/session/SessionStore';
import { syncFlagSecurePreference } from '@infra/security/FlagSecureService';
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
import { BackupHistoryRepository } from '@features/backup/repositories/BackupHistoryRepository';
import { ImportHistoryRepository } from '@features/backup/repositories/ImportHistoryRepository';
import { BackupCredentialVaultService } from '@features/backup/services/BackupCredentialVaultService';
import { SqliteBackupSnapshotAdapter } from '@features/backup/services/BackupSnapshotPort';
import {
  GoogleDriveAppDataClient,
  type GoogleDrivePort,
} from '@features/backup/infra/GoogleDriveAppDataClient';
import { RunBackupPipeline } from '@features/backup/use-cases/RunBackupPipeline';
import {
  AutoBackupScheduler,
  ExpoSchedulerConnectivityAdapter,
  type SchedulerConnectivityPort,
} from '@features/backup/use-cases/AutoBackupScheduler';
import { ExecuteRestoreUseCase } from '@features/backup/use-cases/ExecuteRestoreUseCase';
import { BackupManagementUseCases } from '@features/backup/use-cases/BackupManagementUseCases';
import { GuidedImportUseCase } from '@features/backup/use-cases/GuidedImportUseCase';
import { FilteredExportUseCase } from '@features/backup/use-cases/FilteredExportUseCase';
import { DiagnosticsUseCase } from '@features/settings/use-cases/DiagnosticsUseCase';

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
  readonly guidedImportUseCase: GuidedImportUseCase;
  readonly filteredExportUseCase: FilteredExportUseCase;
}

export interface PlatformContainer {
  readonly settingsRepo: ApplicationSettingsRepository;
  readonly securityEventRepo: SecurityEventRepository;
  readonly biometricService: BiometricAuthPort;
  readonly securityUseCases: SecurityAndSettingsUseCases;
  readonly backupHistoryRepo: BackupHistoryRepository;
  readonly importHistoryRepo: ImportHistoryRepository;
  readonly backupCredentialVault: BackupCredentialVaultService;
  readonly driveClient: GoogleDrivePort;
  readonly autoBackupScheduler: AutoBackupScheduler;
  readonly backupUseCases: BackupManagementUseCases;
  readonly diagnosticsUseCase: DiagnosticsUseCase;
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
  readonly driveClient?: GoogleDrivePort;
  readonly schedulerConnectivityPort?: SchedulerConnectivityPort;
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
  const importHistoryRepo =
    platform?.importHistoryRepo ?? new ImportHistoryRepository(infra.connection, infra.txManager);
  const securityEventRepo =
    platform?.securityEventRepo ?? new SecurityEventRepository(infra.connection, infra.txManager);
  const guidedImportUseCase = new GuidedImportUseCase(
    infra.txManager,
    accountRepo,
    categoryRepo,
    importHistoryRepo,
    settingsRepo,
    securityEventRepo,
    infra.crypto,
    async () => {
      await resyncOsReminders();
    }
  );
  const filteredExportUseCase = new FilteredExportUseCase(
    txQueryRepo,
    attachmentRepo,
    attachmentStorage,
    securityEventRepo,
    infra.fs,
    infra.crypto,
    infra.cacheDirectory || infra.documentDirectory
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
    guidedImportUseCase,
    filteredExportUseCase,
  };
}

export function createPlatformContainer(
  infra: DatabaseInfrastructure,
  overrides: Pick<
    ContainerBootstrapOverrides,
    | 'biometricService'
    | 'driveClient'
    | 'schedulerConnectivityPort'
    | 'attachmentStoragePort'
    | 'nowMs'
  > = {},
  lifecycleCallbacks?: {
    readonly closeActiveContainer: () => Promise<void>;
    readonly reopenAfterRestore: () => Promise<{
      readonly schemaVersion: number;
      readonly securityEventRepo: SecurityEventRepository;
    }>;
  }
): PlatformContainer {
  const settingsRepo = new ApplicationSettingsRepository(infra.connection, infra.txManager);
  const securityEventRepo = new SecurityEventRepository(infra.connection, infra.txManager);
  const biometricService = overrides.biometricService ?? new ExpoBiometricAuthService();
  const backupHistoryRepo = new BackupHistoryRepository(infra.connection, infra.txManager);
  const importHistoryRepo = new ImportHistoryRepository(infra.connection, infra.txManager);
  const backupCredentialVault = new BackupCredentialVaultService(infra.keyStore, infra.crypto);
  const driveClient = overrides.driveClient ?? new GoogleDriveAppDataClient(infra.keyStore);

  const attachmentRepo = new AttachmentRepository(infra.connection);
  const attachmentStorage =
    overrides.attachmentStoragePort ??
    new ExpoAttachmentStorageAdapter(infra.documentDirectory, infra.fs, infra.crypto);

  const snapshotPort = new SqliteBackupSnapshotAdapter(
    infra.connection,
    infra.fs,
    infra.crypto,
    infra.keyStore,
    infra.sqlCipherVersion,
    joinPath(infra.cacheDirectory || infra.documentDirectory, 'backup_staging')
  );
  const runBackupPipeline = new RunBackupPipeline(
    snapshotPort,
    backupHistoryRepo,
    attachmentRepo,
    attachmentStorage,
    settingsRepo,
    securityEventRepo,
    infra.fs,
    infra.crypto,
    driveClient,
    joinPath(infra.documentDirectory, 'backups')
  );
  const schedulerConnectivity =
    overrides.schedulerConnectivityPort ?? new ExpoSchedulerConnectivityAdapter();
  const autoBackupScheduler = new AutoBackupScheduler(
    runBackupPipeline,
    settingsRepo,
    backupHistoryRepo,
    backupCredentialVault,
    driveClient,
    schedulerConnectivity,
    securityEventRepo,
    infra.crypto,
    infra.schemaVersion,
    overrides.nowMs
  );
  const executeRestoreUseCase = new ExecuteRestoreUseCase({
    fs: infra.fs,
    crypto: infra.crypto,
    currentAppSchemaVersion: infra.schemaVersion,
    liveDbPath: infra.databasePath,
    attachmentsRootDir: joinPath(infra.documentDirectory, 'attachments'),
    restoreMarkerPath: joinPath(infra.documentDirectory, 'restore_state.json'),
    safetyDirPath: joinPath(infra.documentDirectory, 'restore_safety'),
    getLiveConnection: () => infra.connection,
    closeLiveContainer: async () => {
      if (lifecycleCallbacks) {
        await lifecycleCallbacks.closeActiveContainer();
      } else {
        await infra.connection.closeAsync();
      }
    },
    verifyAndRekeyStagedDb: async ({ stagedDbFilePath, snapshotKeyHex }) => {
      if (!infra.sqlCipherVersion || !snapshotKeyHex) {
        return;
      }
      const { keyHex: destinationKeyHex } = await getOrCreateDatabaseKeyHex(
        infra.keyStore,
        generateOpenSslRandomHex32Async
      );
      const lastSlash = stagedDbFilePath.lastIndexOf('/');
      const stagedDirectory = lastSlash > 0 ? stagedDbFilePath.slice(0, lastSlash) : infra.cacheDirectory;
      const stagedDatabaseName = lastSlash > 0 ? stagedDbFilePath.slice(lastSlash + 1) : stagedDbFilePath;
      await verifyAndRekeyStagedSqlCipherDatabaseAsync({
        stagedDatabaseName,
        stagingDirectory: stagedDirectory,
        sourceKeyHex: snapshotKeyHex,
        destinationKeyHex,
      });
    },
    reopenAndMigrateLiveContainer: async () => {
      if (lifecycleCallbacks) {
        return lifecycleCallbacks.reopenAfterRestore();
      }
      return {
        schemaVersion: infra.schemaVersion,
        securityEventRepo,
      };
    },
    getSecurityEventRepoBeforeSwap: () => securityEventRepo,
  });
  const backupUseCases = new BackupManagementUseCases(
    runBackupPipeline,
    autoBackupScheduler,
    executeRestoreUseCase,
    backupHistoryRepo,
    backupCredentialVault,
    settingsRepo,
    securityEventRepo,
    driveClient,
    infra.crypto,
    infra.schemaVersion
  );
  const diagnosticsUseCase = new DiagnosticsUseCase(
    infra.connection,
    infra.schemaVersion,
    infra.sqlCipherVersion,
    infra.rolledBackOnStartup,
    backupHistoryRepo,
    backupCredentialVault,
    driveClient,
    attachmentRepo,
    (rel) => attachmentStorage.resolveLocalUri(rel),
    infra.fs
  );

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
    backupHistoryRepo,
    importHistoryRepo,
    backupCredentialVault,
    driveClient,
    autoBackupScheduler,
    backupUseCases,
    diagnosticsUseCase,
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
  let containerRef: AppContainer | null = null;

  const platform = createPlatformContainer(infra, overrides, {
    closeActiveContainer: async () => {
      if (containerRef) {
        await containerRef.close();
      } else {
        await infra.connection.closeAsync();
      }
    },
    reopenAfterRestore: async () => {
      const fresh = await initializeAppContainer(overrides);
      const [prefs, pinEnabled, onboardingDone] = await Promise.all([
        fresh.securityUseCases.loadPreferences(),
        fresh.securityUseCases.isAppLockEnabled(),
        fresh.settingsRepo.isOnboardingCompleted(),
      ]);
      const store = useSessionStore.getState();
      store.setPreferences(prefs);
      store.setOnboardingCompleted(onboardingDone);
      store.setPinConfigured(pinEnabled);
      store.setDatabaseReady(fresh.schemaVersion, fresh.sqlCipherVersion);
      store.bumpFocusTick();
      await syncFlagSecurePreference(prefs.security.flagSecureEnabled).catch(() => undefined);
      return {
        schemaVersion: fresh.schemaVersion,
        securityEventRepo: fresh.platform.securityEventRepo,
      };
    },
  });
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
  containerRef = container;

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
