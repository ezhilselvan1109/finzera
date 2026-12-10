jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn().mockResolvedValue(false),
  isEnrolledAsync: jest.fn().mockResolvedValue(false),
  authenticateAsync: jest.fn().mockResolvedValue({ success: false }),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: {},
}));

import crypto from 'node:crypto';
import { initializeAppContainer, resetAppContainerForTests } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { SQLiteConnection } from '@database/types';
import type { NativeCryptoProvider } from '@infra/crypto/CryptoService';
import { InMemorySecureStore, createNodeSqliteConnection } from '../../helpers/nodeSqliteConnection';

const testCryptoProvider: NativeCryptoProvider = {
  providerName: 'node-test-crypto',
  async randomBytes(len: number): Promise<Uint8Array> {
    return new Uint8Array(crypto.randomBytes(len));
  },
  async pbkdf2HmacSha256(password, salt, iterations, keyLen): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      crypto.pbkdf2(password, salt, iterations, keyLen, 'sha256', (err, derived) => {
        if (err) reject(err);
        else resolve(new Uint8Array(derived));
      });
    });
  },
  async sha256(data): Promise<Uint8Array> {
    return new Uint8Array(crypto.createHash('sha256').update(data).digest());
  },
  async aes256GcmEncrypt(): Promise<never> {
    throw new Error('Unused in onboarding test');
  },
  async aes256GcmDecrypt(): Promise<never> {
    throw new Error('Unused in onboarding test');
  },
};

describe('Offline Onboarding Completion, Category Seed & Atomic Rollback (TC-FND-004)', () => {
  let conn: SQLiteConnection;

  beforeEach(async () => {
    resetAppContainerForTests();
    useSessionStore.getState().resetSessionState();
    conn = await createNodeSqliteConnection();
  });

  afterEach(async () => {
    await conn.closeAsync();
    resetAppContainerForTests();
  });

  it('completes onboarding offline with INR & skipped PIN, seeds default categories atomically, and preserves state on restart (TC-FND-004)', async () => {
    const keyStore = new InMemorySecureStore();
    const container = await initializeAppContainer({
      connectionOverride: conn,
      keyStore,
      crypto: testCryptoProvider,
      documentDirectoryUri: '',
      cacheDirectoryUri: '',
    });

    expect(await container.settingsRepo.isOnboardingCompleted()).toBe(false);

    const result = await container.ledger.completeOnboardingUseCase.completeOnboarding({
      displayName: 'Ezhil',
      reportingCurrencyCode: 'INR',
    });

    expect(result.onboardingCompleted).toBe(true);
    expect(result.reportingCurrencyCode).toBe('INR');
    expect(result.categoriesInserted).toBeGreaterThan(15);

    expect(await container.settingsRepo.isOnboardingCompleted()).toBe(true);
    expect(useSessionStore.getState().onboardingCompleted).toBe(true);
    expect(useSessionStore.getState().preferences.regional.reportingCurrencyCode).toBe('INR');
    expect(useSessionStore.getState().preferences.regional.displayName).toBe('Ezhil');
    expect(await container.securityUseCases.isAppLockEnabled()).toBe(false);

    // Calling again (e.g., interrupted resume) inserts 0 duplicate categories.
    const secondRun = await container.ledger.completeOnboardingUseCase.completeOnboarding({
      displayName: 'Ezhil',
      reportingCurrencyCode: 'INR',
    });
    expect(secondRun.categoriesInserted).toBe(0);
  });

  it('rolls back seeded categories and preferences atomically if setting onboarding flag fails', async () => {
    const container = await initializeAppContainer({
      connectionOverride: conn,
      keyStore: new InMemorySecureStore(),
      crypto: testCryptoProvider,
      documentDirectoryUri: '',
      cacheDirectoryUri: '',
    });

    const spy = jest
      .spyOn(container.settingsRepo, 'setOnboardingCompletedInConnection')
      .mockRejectedValueOnce(new Error('Simulated disk write failure'));

    await expect(
      container.ledger.completeOnboardingUseCase.completeOnboarding({
        displayName: 'TestUser',
        reportingCurrencyCode: 'USD',
      })
    ).rejects.toThrow('Simulated disk write failure');

    spy.mockRestore();

    expect(await container.settingsRepo.isOnboardingCompleted()).toBe(false);
    expect(await container.ledger.categoryRepo.listAll()).toHaveLength(0);
  });
});
