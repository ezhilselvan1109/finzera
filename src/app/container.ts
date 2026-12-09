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
import { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { SecurityAndSettingsUseCases } from '@features/security/use-cases/SecurityAndSettingsUseCases';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';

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
  readonly rolledBackOnStartup: boolean;
}

export interface LedgerContainer {
  /** Placeholder boundary populated in PHASE-02+ feature phases. */
  readonly initialized: true;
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
    rolledBackOnStartup,
  };
}

export function createLedgerContainer(_infra: DatabaseInfrastructure): LedgerContainer {
  return { initialized: true };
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
  const ledger = createLedgerContainer(infra);
  const platform = createPlatformContainer(infra, overrides);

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
