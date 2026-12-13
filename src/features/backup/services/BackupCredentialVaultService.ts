import { ValidationError } from '@core/errors/AppError';
import type { SecureKeyStorePort } from '@database/types';
import type { NativeCryptoProvider } from '@infra/crypto/CryptoService';
import { validateBackupPassphrase } from '../domain/BackupManifestPolicy';

const BACKUP_PASSPHRASE_KEY = 'finzera.backup.passphrase.v1';
const BACKUP_RECOVERY_KEY = 'finzera.backup.recovery_key.v1';

const CROCKFORD_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Hardware-keystore backed custody for `.fzbak` backup secrets (`OD-009`).
 * Backup passphrases and recovery keys NEVER enter SQLite `app_settings`.
 * They remain independent from the local App Lock PIN (`wipeLocalDataAndReset`
 * does not clear these backup credentials unless explicitly removed by the user).
 */
export class BackupCredentialVaultService {
  constructor(
    private readonly secureStore: SecureKeyStorePort,
    private readonly crypto: NativeCryptoProvider
  ) {}

  async getConfiguredPassphrase(): Promise<string | null> {
    const val = await this.secureStore.getItemAsync(BACKUP_PASSPHRASE_KEY);
    return val && val.length > 0 ? val : null;
  }

  async getConfiguredRecoveryKey(): Promise<string | null> {
    const val = await this.secureStore.getItemAsync(BACKUP_RECOVERY_KEY);
    return val && val.length > 0 ? val : null;
  }

  async hasBackupCredentialConfigured(): Promise<boolean> {
    const passphrase = await this.getConfiguredPassphrase();
    return passphrase !== null;
  }

  async saveBackupPassphrase(rawPassphrase: string): Promise<{ recoveryKey: string }> {
    const valid = validateBackupPassphrase(rawPassphrase, 'Backup encryption passphrase');
    await this.secureStore.setItemAsync(BACKUP_PASSPHRASE_KEY, valid);

    const existingRecovery = await this.getConfiguredRecoveryKey();
    if (existingRecovery) {
      return { recoveryKey: existingRecovery };
    }
    return { recoveryKey: await this.regenerateRecoveryKey() };
  }

  async regenerateRecoveryKey(): Promise<string> {
    const entropy = await this.crypto.randomBytes(24);
    let raw = '';
    for (let i = 0; i < 24; i++) {
      raw += CROCKFORD_ALPHABET[entropy[i]! % CROCKFORD_ALPHABET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 24)}`;
    await this.secureStore.setItemAsync(BACKUP_RECOVERY_KEY, formatted);
    return formatted;
  }

  async setCustomRecoveryKey(rawKey: string): Promise<string> {
    const trimmed = rawKey.trim();
    if (trimmed.length < 16) {
      throw new ValidationError('Recovery key must be at least 16 characters.');
    }
    await this.secureStore.setItemAsync(BACKUP_RECOVERY_KEY, trimmed);
    return trimmed;
  }

  async clearBackupCredentials(): Promise<void> {
    await this.secureStore.deleteItemAsync(BACKUP_PASSPHRASE_KEY);
    await this.secureStore.deleteItemAsync(BACKUP_RECOVERY_KEY);
  }
}
