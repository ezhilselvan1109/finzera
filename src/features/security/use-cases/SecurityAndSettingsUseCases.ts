import { z } from 'zod';
import { SecurityError, ValidationError } from '@core/errors/AppError';
import { Logger } from '@core/logging/Logger';
import {
  DEFAULT_USER_PREFERENCES,
  useSessionStore,
  type AppearancePreferences,
  type RegionalPreferences,
  type SecurityPreferences,
  type UserPreferences,
} from '@core/session/SessionStore';
import type { TransactionManager } from '@database/TransactionManager';
import type { SecureKeyStorePort } from '@database/types';
import {
  APPROVED_KDF_ITERATIONS,
  APPROVED_KEY_BYTES,
  APPROVED_SALT_BYTES,
  bytesToHex,
  hexToBytes,
  type NativeCryptoProvider,
} from '@infra/crypto/CryptoService';
import type { BiometricAuthPort, BiometricCapability } from '@infra/security/BiometricAuthService';
import { syncFlagSecurePreference } from '@infra/security/FlagSecureService';
import { generateUuidV4 } from '@shared/utils/uuid';
import {
  computeLockoutDurationMs,
  constantTimeBytesEqual,
  getRemainingLockoutMs,
  shouldRelockOnForeground,
  validatePinFormat,
} from '../domain/AppPinPolicy';
import type { ApplicationSettingsRepository } from '@features/settings/repositories/ApplicationSettingsRepository';
import type { SecurityEventRecord, SecurityEventRepository } from '../repositories/SecurityEventRepository';

export type { SecurityEventRecord };

const PIN_RECORD_KEY = 'finzera.app_pin.hash.v1';
const PIN_LOCKOUT_KEY = 'finzera.app_pin.lockout.v1';

interface StoredPinHashRecord {
  readonly algorithm: 'pbkdf2-sha256';
  readonly iterations: number;
  readonly saltHex: string;
  readonly hashHex: string;
  readonly updatedAtUtc: string;
}

interface StoredLockoutState {
  readonly consecutiveFailures: number;
  readonly lockoutUntilMs: number | null;
}

const storedPinSchema = z.object({
  algorithm: z.literal('pbkdf2-sha256'),
  iterations: z.number().int().min(APPROVED_KDF_ITERATIONS),
  saltHex: z.string().min(32),
  hashHex: z.string().min(64),
  updatedAtUtc: z.string(),
});

const storedLockoutSchema = z.object({
  consecutiveFailures: z.number().int().min(0),
  lockoutUntilMs: z.number().nullable(),
});

function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export class SecurityAndSettingsUseCases {
  constructor(
    private readonly secureStore: SecureKeyStorePort,
    private readonly crypto: NativeCryptoProvider,
    private readonly biometric: BiometricAuthPort,
    private readonly settingsRepo: ApplicationSettingsRepository,
    private readonly securityEventRepo: SecurityEventRepository,
    private readonly txManager: TransactionManager,
    private readonly nowMs: () => number = () => Date.now()
  ) {}

  async isAppLockEnabled(): Promise<boolean> {
    const raw = await this.secureStore.getItemAsync(PIN_RECORD_KEY);
    return raw !== null && raw.length > 0;
  }

  async getLockoutState(): Promise<{ consecutiveFailures: number; remainingLockoutMs: number }> {
    const state = await this.readLockoutState();
    return {
      consecutiveFailures: state.consecutiveFailures,
      remainingLockoutMs: getRemainingLockoutMs(state.lockoutUntilMs, this.nowMs()),
    };
  }

  async setupOrChangePin(newPinRaw: string, currentPinRaw?: string): Promise<void> {
    const newPin = validatePinFormat(newPinRaw);
    const hasExisting = await this.isAppLockEnabled();
    if (hasExisting) {
      if (!currentPinRaw) {
        throw new ValidationError('Current PIN is required to change your App Lock PIN.');
      }
      const verified = await this.verifyPin(currentPinRaw, { unlockSession: false });
      if (!verified.valid) {
        throw new SecurityError(verified.error ?? 'Current PIN verification failed.');
      }
    }

    const salt = await this.crypto.randomBytes(APPROVED_SALT_BYTES);
    const hash = await this.crypto.pbkdf2HmacSha256(
      utf8Bytes(newPin),
      salt,
      APPROVED_KDF_ITERATIONS,
      APPROVED_KEY_BYTES
    );

    const record: StoredPinHashRecord = {
      algorithm: 'pbkdf2-sha256',
      iterations: APPROVED_KDF_ITERATIONS,
      saltHex: bytesToHex(salt),
      hashHex: bytesToHex(hash),
      updatedAtUtc: new Date(this.nowMs()).toISOString(),
    };

    await this.secureStore.setItemAsync(PIN_RECORD_KEY, JSON.stringify(record));
    await this.clearLockoutState();
    useSessionStore.getState().setPinConfigured(true);

    const eventId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      eventId,
      hasExisting ? 'PIN_CHANGED' : 'PIN_ENABLED',
      'PBKDF2-HMAC-SHA256 600k iterations stored in SecureStore.'
    );
    Logger.info('Security', 'App Lock PIN updated cleanly in hardware secure storage.');
  }

  async disableAppLock(currentPinRaw: string): Promise<void> {
    const verified = await this.verifyPin(currentPinRaw, { unlockSession: false });
    if (!verified.valid) {
      throw new SecurityError(verified.error ?? 'Current PIN verification failed.');
    }

    await this.secureStore.deleteItemAsync(PIN_RECORD_KEY);
    await this.clearLockoutState();

    const prefs = await this.settingsRepo.loadPreferences();
    if (prefs.security.biometricEnabled) {
      const nextSec = await this.settingsRepo.saveSecurityPreferences({
        biometricEnabled: false,
      });
      useSessionStore.getState().setPreferences({
        ...prefs,
        security: nextSec,
      });
    }

    const store = useSessionStore.getState();
    store.setPinConfigured(false);
    store.setLocked(false);

    const eventId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(eventId, 'PIN_DISABLED', 'App Lock disabled after PIN verification.');
    Logger.info('Security', 'App Lock disabled by user.');
  }

  async verifyPin(
    candidateRaw: string,
    options: { unlockSession?: boolean } = {}
  ): Promise<{ valid: boolean; remainingLockoutMs: number; consecutiveFailures: number; error?: string }> {
    const now = this.nowMs();
    const lockout = await this.readLockoutState();
    const remaining = getRemainingLockoutMs(lockout.lockoutUntilMs, now);
    if (remaining > 0) {
      const secs = Math.ceil(remaining / 1000);
      return {
        valid: false,
        remainingLockoutMs: remaining,
        consecutiveFailures: lockout.consecutiveFailures,
        error: `Too many failed PIN attempts. Try again in ${secs}s.`,
      };
    }

    let candidate: string;
    try {
      candidate = validatePinFormat(candidateRaw);
    } catch (err) {
      return {
        valid: false,
        remainingLockoutMs: 0,
        consecutiveFailures: lockout.consecutiveFailures,
        error: err instanceof Error ? err.message : 'Invalid PIN format.',
      };
    }

    const stored = await this.readPinRecord();
    if (!stored) {
      throw new SecurityError('App Lock PIN is not configured.');
    }

    const salt = hexToBytes(stored.saltHex);
    const expectedHash = hexToBytes(stored.hashHex);
    const derived = await this.crypto.pbkdf2HmacSha256(
      utf8Bytes(candidate),
      salt,
      stored.iterations,
      expectedHash.length
    );

    if (constantTimeBytesEqual(derived, expectedHash)) {
      await this.clearLockoutState();
      if (options.unlockSession !== false) {
        useSessionStore.getState().setLocked(false);
      }
      return { valid: true, remainingLockoutMs: 0, consecutiveFailures: 0 };
    }

    const nextFailures = lockout.consecutiveFailures + 1;
    const durationMs = computeLockoutDurationMs(nextFailures);
    const nextUntil = durationMs > 0 ? now + durationMs : null;
    await this.writeLockoutState({ consecutiveFailures: nextFailures, lockoutUntilMs: nextUntil });

    try {
      const eventId = generateUuidV4(await this.crypto.randomBytes(16));
      await this.securityEventRepo.appendEvent(
        eventId,
        durationMs > 0 ? 'LOCKOUT_TRIGGERED' : 'UNLOCK_FAILED',
        durationMs > 0
          ? `Lockout activated for ${Math.round(durationMs / 1000)}s after ${nextFailures} failed attempts.`
          : `Failed PIN attempt ${nextFailures}.`
      );
    } catch {
      // Never lose lockout persistence if event log fails.
    }

    const msg =
      durationMs > 0
        ? `Too many attempts. Try again in ${Math.round(durationMs / 1000)}s.`
        : `Incorrect PIN (${nextFailures}/5 attempts).`;
    return {
      valid: false,
      remainingLockoutMs: durationMs,
      consecutiveFailures: nextFailures,
      error: msg,
    };
  }

  async getBiometricCapability(): Promise<BiometricCapability> {
    return this.biometric.getCapability();
  }

  async attemptBiometricUnlock(): Promise<{ unlocked: boolean; reason?: string }> {
    const pinConfigured = await this.isAppLockEnabled();
    const prefs = await this.settingsRepo.loadPreferences();
    if (!pinConfigured || !prefs.security.biometricEnabled) {
      return { unlocked: false, reason: 'Biometric unlock is not enabled.' };
    }

    const { remainingLockoutMs } = await this.getLockoutState();
    if (remainingLockoutMs > 0) {
      return {
        unlocked: false,
        reason: `Locked out for ${Math.ceil(remainingLockoutMs / 1000)}s. Wait before unlocking.`,
      };
    }

    const auth = await this.biometric.authenticate('Unlock Finzera');
    if (auth.success) {
      await this.clearLockoutState();
      useSessionStore.getState().setLocked(false);
      return { unlocked: true };
    }
    return { unlocked: false, reason: auth.reason };
  }

  async handleForegroundResume(): Promise<boolean> {
    const isPinConfigured = await this.isAppLockEnabled();
    const prefs = await this.settingsRepo.loadPreferences();
    const store = useSessionStore.getState();

    const relock = shouldRelockOnForeground({
      isPinConfigured,
      autoLockSeconds: prefs.security.autoLockSeconds,
      lastBackgroundAtMs: store.lastBackgroundAtMs,
      nowMs: this.nowMs(),
    });
    store.setLastBackgroundAtMs(null);
    if (relock) {
      store.setLocked(true);
    }
    return relock;
  }

  async loadPreferences(): Promise<UserPreferences> {
    return this.settingsRepo.loadPreferences();
  }

  async updateAppearancePreferences(
    partial: Partial<AppearancePreferences>
  ): Promise<AppearancePreferences> {
    const updated = await this.settingsRepo.saveAppearancePreferences(partial);
    const current = useSessionStore.getState().preferences;
    useSessionStore.getState().setPreferences({
      ...current,
      appearance: updated,
    });
    return updated;
  }

  async updateRegionalPreferences(
    partial: Partial<RegionalPreferences>
  ): Promise<RegionalPreferences> {
    const updated = await this.settingsRepo.saveRegionalPreferences(partial);
    const current = useSessionStore.getState().preferences;
    useSessionStore.getState().setPreferences({
      ...current,
      regional: updated,
    });
    return updated;
  }

  async updateSecurityPreferences(
    partial: Partial<SecurityPreferences>
  ): Promise<SecurityPreferences> {
    if (partial.biometricEnabled) {
      const hasPin = await this.isAppLockEnabled();
      if (!hasPin) {
        throw new ValidationError('Set up an App Lock PIN before enabling Biometric Unlock (OD-009).');
      }
      const cap = await this.biometric.getCapability();
      if (!cap.available) {
        throw new ValidationError('No enrolled biometric credentials found on this Android device.');
      }
    }

    const currentPrefs = await this.settingsRepo.loadPreferences();
    const updated = await this.settingsRepo.saveSecurityPreferences(partial);

    if (partial.flagSecureEnabled !== undefined) {
      await syncFlagSecurePreference(updated.flagSecureEnabled);
    }

    if (partial.biometricEnabled !== undefined && partial.biometricEnabled !== currentPrefs.security.biometricEnabled) {
      const eventId = generateUuidV4(await this.crypto.randomBytes(16));
      await this.securityEventRepo.appendEvent(
        eventId,
        partial.biometricEnabled ? 'BIOMETRIC_ENABLED' : 'BIOMETRIC_DISABLED',
        partial.biometricEnabled ? 'Android BiometricPrompt enabled.' : 'Android BiometricPrompt disabled.'
      );
    }

    const store = useSessionStore.getState();
    store.setPreferences({
      ...store.preferences,
      security: updated,
    });
    if (partial.hideBalances !== undefined) {
      store.setHideBalancesSessionOverride(null);
    }
    return updated;
  }

  /**
   * Guided Local Erase & Reset (`OD-009` Option A):
   * Wipes local financial data and PIN verifier from SQLite/SecureStore.
   * Any `.fzbak` backup passphrase remains independent and untouched outside App PIN custody.
   */
  async eraseLocalDataAndReset(confirmationText: string): Promise<void> {
    if (confirmationText.trim().toUpperCase() !== 'DELETE') {
      throw new ValidationError('Type DELETE to confirm erasing local financial data.');
    }

    await this.txManager.runInTransaction(async (conn) => {
      await conn.execAsync(`
        DELETE FROM debt_repayments;
        DELETE FROM debts;
        DELETE FROM goal_contributions;
        DELETE FROM savings_goals;
        DELETE FROM subscriptions;
        DELETE FROM attachments;
        DELETE FROM transaction_tags;
        DELETE FROM transaction_splits;
        DELETE FROM transactions;
        DELETE FROM scheduled_transactions;
        DELETE FROM budget_categories;
        DELETE FROM budgets;
        DELETE FROM tags;
        DELETE FROM contacts;
        DELETE FROM categories;
        DELETE FROM accounts;
        DELETE FROM notifications;
        DELETE FROM backup_history;
        DELETE FROM security_events;
        DELETE FROM app_settings;
      `);
      const now = new Date(this.nowMs()).toISOString();
      await conn.runAsync(
        `INSERT INTO app_settings (key, value_json, updated_at_utc) VALUES (?, ?, ?);`,
        ['onboarding_completed', JSON.stringify(0), now]
      );
      await conn.runAsync(
        `INSERT INTO app_settings (key, value_json, updated_at_utc) VALUES (?, ?, ?);`,
        ['schema_initialized', JSON.stringify(1), now]
      );
    });

    await this.secureStore.deleteItemAsync(PIN_RECORD_KEY);
    await this.clearLockoutState();
    await syncFlagSecurePreference(DEFAULT_USER_PREFERENCES.security.flagSecureEnabled);

    const store = useSessionStore.getState();
    store.setPreferences(DEFAULT_USER_PREFERENCES);
    store.setPinConfigured(false);
    store.setLocked(false);
    store.setOnboardingCompleted(false);
    store.setHideBalancesSessionOverride(null);
    store.bumpFocusTick();

    const eventId = generateUuidV4(await this.crypto.randomBytes(16));
    await this.securityEventRepo.appendEvent(
      eventId,
      'LOCAL_WIPE_RESET',
      'Local workspace erased via Forgot-PIN / Reset flow (OD-009).'
    );
    Logger.warn('Security', 'Local financial workspace wiped via OD-009 local reset.');
  }

  async listRecentSecurityEvents(limit = 30): Promise<SecurityEventRecord[]> {
    return this.securityEventRepo.listRecent(limit);
  }

  private async readPinRecord(): Promise<StoredPinHashRecord | null> {
    const raw = await this.secureStore.getItemAsync(PIN_RECORD_KEY);
    if (!raw) return null;
    const parsed = storedPinSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      throw new SecurityError('Corrupted App Lock PIN metadata in hardware secure storage.');
    }
    return parsed.data;
  }

  private async readLockoutState(): Promise<StoredLockoutState> {
    const raw = await this.secureStore.getItemAsync(PIN_LOCKOUT_KEY);
    if (!raw) {
      return { consecutiveFailures: 0, lockoutUntilMs: null };
    }
    try {
      const parsed = storedLockoutSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        return { consecutiveFailures: 0, lockoutUntilMs: null };
      }
      return parsed.data;
    } catch {
      return { consecutiveFailures: 0, lockoutUntilMs: null };
    }
  }

  private async writeLockoutState(state: StoredLockoutState): Promise<void> {
    await this.secureStore.setItemAsync(PIN_LOCKOUT_KEY, JSON.stringify(state));
  }

  private async clearLockoutState(): Promise<void> {
    await this.secureStore.deleteItemAsync(PIN_LOCKOUT_KEY);
  }
}
