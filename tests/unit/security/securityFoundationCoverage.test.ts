import crypto from 'node:crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import { SecurityError, ValidationError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import { MigrationRunner } from '@database/MigrationRunner';
import { TransactionManager } from '@database/TransactionManager';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import type { SecureKeyStorePort } from '@database/types';
import { APPROVED_KDF_ITERATIONS } from '@infra/crypto/CryptoService';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import {
  ExpoBiometricAuthService,
  type BiometricAuthPort,
  type BiometricCapability,
} from '@infra/security/BiometricAuthService';
import { FlagSecureController } from '@infra/security/FlagSecureService';
import {
  computeLockoutDurationMs,
  constantTimeBytesEqual,
  getRemainingLockoutMs,
  shouldRelockOnForeground,
  validatePinFormat,
} from '@features/security/domain/AppPinPolicy';
import { SecurityEventRepository } from '@features/security/repositories/SecurityEventRepository';
import { SecurityAndSettingsUseCases } from '@features/security/use-cases/SecurityAndSettingsUseCases';
import { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import { NodeSQLiteConnection } from '../../helpers/nodeSqliteConnection';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(),
  isEnrolledAsync: jest.fn(),
  authenticateAsync: jest.fn(),
}));

class MemoryKeyStore implements SecureKeyStorePort {
  readonly data = new Map<string, string>();
  async getItemAsync(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }
  async setItemAsync(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }
  async deleteItemAsync(key: string): Promise<void> {
    this.data.delete(key);
  }
}

function createNodeQuickCryptoProvider(): QuickCryptoProvider {
  return new QuickCryptoProvider({
    randomBytes: (size) => new Uint8Array(crypto.randomBytes(size)),
    pbkdf2: (password, salt, iterations, keylen, digest, cb) =>
      crypto.pbkdf2(password, salt, iterations, keylen, digest, (err, derived) =>
        cb(err, derived ? new Uint8Array(derived) : undefined)
      ),
    createHash: (alg) => crypto.createHash(alg),
    createCipheriv: (alg, key, iv) =>
      crypto.createCipheriv(alg as crypto.CipherGCMTypes, key, iv),
    createDecipheriv: (alg, key, iv) =>
      crypto.createDecipheriv(alg as crypto.CipherGCMTypes, key, iv),
  });
}

describe('Security Foundation: PIN, Lockout, Biometrics, FLAG_SECURE & Local Erase (TC-SEC-001..005)', () => {
  beforeEach(() => {
    useSessionStore.getState().resetSessionState();
    jest.clearAllMocks();
  });

  it('enforces AppPinPolicy pure domain rules cleanly', () => {
    expect(validatePinFormat(' 1234 ')).toBe('1234');
    expect(validatePinFormat('098765')).toBe('098765');
    expect(() => validatePinFormat('123')).toThrow(ValidationError);
    expect(() => validatePinFormat('1234567')).toThrow(ValidationError);
    expect(() => validatePinFormat('12ab')).toThrow(ValidationError);

    expect(constantTimeBytesEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeBytesEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeBytesEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false);

    expect(computeLockoutDurationMs(1)).toBe(0);
    expect(computeLockoutDurationMs(4)).toBe(0);
    expect(computeLockoutDurationMs(5)).toBe(30_000);
    expect(computeLockoutDurationMs(6)).toBe(60_000);
    expect(computeLockoutDurationMs(7)).toBe(120_000);
    expect(computeLockoutDurationMs(8)).toBe(300_000);
    expect(computeLockoutDurationMs(15)).toBe(300_000);

    expect(getRemainingLockoutMs(10_000, 10_000)).toBe(0);
    expect(getRemainingLockoutMs(15_000, 10_000)).toBe(5_000);

    expect(
      shouldRelockOnForeground({
        isPinConfigured: false,
        autoLockSeconds: 0,
        lastBackgroundAtMs: 1_000,
        nowMs: 5_000,
      })
    ).toBe(false);
    expect(
      shouldRelockOnForeground({
        isPinConfigured: true,
        autoLockSeconds: 0,
        lastBackgroundAtMs: 1_000,
        nowMs: 1_001,
      })
    ).toBe(true);
    expect(
      shouldRelockOnForeground({
        isPinConfigured: true,
        autoLockSeconds: 30,
        lastBackgroundAtMs: 1_000,
        nowMs: 25_000,
      })
    ).toBe(false);
    expect(
      shouldRelockOnForeground({
        isPinConfigured: true,
        autoLockSeconds: 30,
        lastBackgroundAtMs: 1_000,
        nowMs: 31_000,
      })
    ).toBe(true);
  });

  it('stores 600k PBKDF2 PIN in SecureStore, enforces persistent lockout across restarts, and audits events (TC-SEC-001, TC-SEC-002)', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      await new MigrationRunner(db, txManager, DATABASE_MIGRATIONS).runPendingMigrations();

      const keyStore = new MemoryKeyStore();
      const quickCrypto = createNodeQuickCryptoProvider();
      const settingsRepo = new ApplicationSettingsRepository(db, txManager);
      const eventRepo = new SecurityEventRepository(db, txManager);
      let currentTimeMs = 1_700_000_000_000;
      const fakeBio: BiometricAuthPort = {
        getCapability: async (): Promise<BiometricCapability> => ({
          hasHardware: true,
          isEnrolled: true,
          available: true,
        }),
        authenticate: async () => ({ success: true }),
      };

      const useCases = new SecurityAndSettingsUseCases(
        keyStore,
        quickCrypto,
        fakeBio,
        settingsRepo,
        eventRepo,
        txManager,
        () => currentTimeMs
      );

      // FORBIDDEN_SECRET_PATTERNS rejects PIN/token storage in SQLite app_settings
      await expect(settingsRepo.setSettingJson('app_pin_hash', 'leak')).rejects.toThrow(SecurityError);
      await expect(settingsRepo.setSettingJson('oauth_token', 'leak')).rejects.toThrow(SecurityError);

      await useCases.setupOrChangePin('2580');
      expect(await useCases.isAppLockEnabled()).toBe(true);
      const storedRaw = keyStore.data.get('finzera.app_pin.hash.v1');
      expect(storedRaw).toBeDefined();
      const parsed = JSON.parse(storedRaw!) as { iterations: number; saltHex: string; hashHex: string };
      expect(parsed.iterations).toBe(APPROVED_KDF_ITERATIONS);
      expect(parsed.saltHex).toHaveLength(32);
      expect(parsed.hashHex).toHaveLength(64);

      // 4 incorrect attempts: no lockout yet
      for (let i = 1; i <= 4; i++) {
        const res = await useCases.verifyPin('9999');
        expect(res.valid).toBe(false);
        expect(res.consecutiveFailures).toBe(i);
        expect(res.remainingLockoutMs).toBe(0);
      }

      // 5th failure triggers 30s persistent lockout
      const fifth = await useCases.verifyPin('9999');
      expect(fifth.valid).toBe(false);
      expect(fifth.consecutiveFailures).toBe(5);
      expect(fifth.remainingLockoutMs).toBe(30_000);

      // Simulated app restart (new instance reading SecureStore) remains locked out even for valid PIN
      const restartedUseCases = new SecurityAndSettingsUseCases(
        keyStore,
        quickCrypto,
        fakeBio,
        settingsRepo,
        eventRepo,
        txManager,
        () => currentTimeMs + 10_000
      );
      const blockedValid = await restartedUseCases.verifyPin('2580');
      expect(blockedValid.valid).toBe(false);
      expect(blockedValid.remainingLockoutMs).toBe(20_000);

      // Advance past cooldown -> valid PIN succeeds and unlocks session
      currentTimeMs += 31_000;
      useSessionStore.getState().setLocked(true);
      const unlocked = await restartedUseCases.verifyPin('2580');
      expect(unlocked.valid).toBe(true);
      expect(unlocked.consecutiveFailures).toBe(0);
      expect(useSessionStore.getState().isLocked).toBe(false);

      // Changing PIN requires current PIN; wrong current PIN fails
      await expect(restartedUseCases.setupOrChangePin('1357', '0000')).rejects.toThrow(SecurityError);
      await restartedUseCases.setupOrChangePin('1357', '2580');
      expect((await restartedUseCases.verifyPin('1357')).valid).toBe(true);

      const events = await restartedUseCases.listRecentSecurityEvents(20);
      expect(events.map((e) => e.eventType)).toEqual(
        expect.arrayContaining(['PIN_ENABLED', 'UNLOCK_FAILED', 'LOCKOUT_TRIGGERED', 'PIN_CHANGED'])
      );
    } finally {
      await db.closeAsync();
    }
  }, 15_000);

  it('handles foreground auto-lock, biometric unlock/fallback, disableAppLock, and OD-009 local erase (TC-SEC-003, TC-SEC-004)', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const txManager = new TransactionManager(db);
      await new MigrationRunner(db, txManager, DATABASE_MIGRATIONS).runPendingMigrations();

      const keyStore = new MemoryKeyStore();
      const quickCrypto = createNodeQuickCryptoProvider();
      const settingsRepo = new ApplicationSettingsRepository(db, txManager);
      const eventRepo = new SecurityEventRepository(db, txManager);
      let nowMs = 1_700_000_000_000;
      let bioSuccess = true;
      const bioEnrolled = true;

      const bioPort: BiometricAuthPort = {
        getCapability: async () => ({
          hasHardware: true,
          isEnrolled: bioEnrolled,
          available: bioEnrolled,
        }),
        authenticate: async () =>
          bioSuccess
            ? { success: true }
            : { success: false, reason: 'User cancelled biometric prompt.' },
      };

      const useCases = new SecurityAndSettingsUseCases(
        keyStore,
        quickCrypto,
        bioPort,
        settingsRepo,
        eventRepo,
        txManager,
        () => nowMs
      );

      // Cannot enable biometric without PIN first (OD-009)
      await expect(useCases.updateSecurityPreferences({ biometricEnabled: true })).rejects.toThrow(
        ValidationError
      );

      await useCases.setupOrChangePin('4321');
      await useCases.updateSecurityPreferences({ biometricEnabled: true, autoLockSeconds: 60 });

      // Foreground resume within 60s stays unlocked; >=60s locks
      useSessionStore.getState().setLastBackgroundAtMs(nowMs);
      nowMs += 30_000;
      expect(await useCases.handleForegroundResume()).toBe(false);
      expect(useSessionStore.getState().isLocked).toBe(false);

      useSessionStore.getState().setLastBackgroundAtMs(nowMs);
      nowMs += 60_000;
      expect(await useCases.handleForegroundResume()).toBe(true);
      expect(useSessionStore.getState().isLocked).toBe(true);

      // Biometric cancel stays locked cleanly
      bioSuccess = false;
      const bioCancel = await useCases.attemptBiometricUnlock();
      expect(bioCancel.unlocked).toBe(false);
      expect(useSessionStore.getState().isLocked).toBe(true);

      // Biometric success unlocks
      bioSuccess = true;
      const bioOk = await useCases.attemptBiometricUnlock();
      expect(bioOk.unlocked).toBe(true);
      expect(useSessionStore.getState().isLocked).toBe(false);

      // Wrong current PIN fails disableAppLock; valid PIN disables App Lock & biometric cleanly
      await expect(useCases.disableAppLock('0000')).rejects.toThrow(SecurityError);
      await useCases.disableAppLock('4321');
      expect(await useCases.isAppLockEnabled()).toBe(false);
      expect((await useCases.loadPreferences()).security.biometricEnabled).toBe(false);

      // Re-setup PIN then verify Erase requires exact DELETE confirmation and wipes PIN + preferences cleanly
      await useCases.setupOrChangePin('4321');
      await expect(useCases.eraseLocalDataAndReset('WRONG')).rejects.toThrow(ValidationError);
      await useCases.eraseLocalDataAndReset('DELETE');
      expect(await useCases.isAppLockEnabled()).toBe(false);
      expect(useSessionStore.getState().isLocked).toBe(false);
    } finally {
      await db.closeAsync();
    }
  }, 15_000);

  it('configures ExpoBiometricAuthService with disableDeviceFallback:true and coordinates FLAG_SECURE safely (TC-SEC-004, TC-SEC-005)', async () => {
    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValue(true);
    (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValue(true);
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValue({ success: true });

    const bio = new ExpoBiometricAuthService();
    const res = await bio.authenticate('Unlock Finzera');
    expect(res.success).toBe(true);
    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        disableDeviceFallback: true,
        cancelLabel: 'Use App PIN',
      })
    );

    const calls: boolean[] = [];
    const flagCtrl = new FlagSecureController(() => ({
      setFlagSecureEnabled: async (enabled: boolean) => {
        calls.push(enabled);
        return enabled;
      },
    }));

    // Starts with preference=true
    await flagCtrl.syncPreference(false);
    expect(flagCtrl.isEffectiveSecureEnabled).toBe(false);

    // Forced screen override (e.g. AppLockScreen) turns FLAG_SECURE ON even when preference=false
    await flagCtrl.setScreenProtected('app-lock', true);
    expect(flagCtrl.isEffectiveSecureEnabled).toBe(true);

    // Clearing forced screen restores preference=false
    await flagCtrl.setScreenProtected('app-lock', false);
    expect(flagCtrl.isEffectiveSecureEnabled).toBe(false);
    expect(calls).toEqual([false, true, false]);
  });
});
