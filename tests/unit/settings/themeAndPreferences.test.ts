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
  Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove: jest.fn() }) },
}));

import crypto from 'node:crypto';
import { initializeAppContainer, resetAppContainerForTests } from '@app/container';
import { parseLocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { SecurityError } from '@core/errors/AppError';
import { useSessionStore } from '@core/session/SessionStore';
import { DATABASE_MIGRATIONS } from '@database/migrations';
import type { SecureKeyStorePort } from '@database/types';
import { QuickCryptoProvider } from '@infra/crypto/QuickCryptoProvider';
import type { FileSystemPort } from '@infra/storage/FileSystemPort';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import {
  FinzeraDarkTokens,
  FinzeraLightTokens,
  getThemeTokens,
  resolveThemeMode,
} from '@theme/theme';
import { NodeSQLiteConnection } from '../../helpers/nodeSqliteConnection';

class MemoryKeyStore implements SecureKeyStorePort {
  private readonly map = new Map<string, string>();
  async getItemAsync(k: string): Promise<string | null> {
    return this.map.get(k) ?? null;
  }
  async setItemAsync(k: string, v: string): Promise<void> {
    this.map.set(k, v);
  }
  async deleteItemAsync(k: string): Promise<void> {
    this.map.delete(k);
  }
}

class MemoryFs implements FileSystemPort {
  private readonly files = new Map<string, string>();
  async exists(path: string): Promise<boolean> {
    return this.files.has(path);
  }
  async readText(path: string): Promise<string> {
    return this.files.get(path) ?? '';
  }
  async writeTextAtomic(path: string, contents: string): Promise<void> {
    this.files.set(path, contents);
  }
  async copyFile(fromPath: string, toPath: string): Promise<void> {
    this.files.set(toPath, this.files.get(fromPath) ?? '');
  }
  async deleteFileIfExists(path: string): Promise<void> {
    this.files.delete(path);
  }
  async ensureDirectory(): Promise<void> {
    return undefined;
  }
}

function createNodeCrypto(): QuickCryptoProvider {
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

describe('AppContainer, Theme Tokens, Persistence & Regional Formatters (TC-FND-001, TC-SET-001, TC-SET-002, TC-FIN-013)', () => {
  afterEach(() => {
    resetAppContainerForTests();
    useSessionStore.getState().resetSessionState();
  });

  it('boots modular AppContainer cleanly in Jest and persists appearance & regional preferences (TC-FND-001, TC-SET-001)', async () => {
    const db = new NodeSQLiteConnection(':memory:');
    try {
      const container = await initializeAppContainer({
        connectionOverride: db,
        sqlCipherVersionOverride: '4.6.1 test',
        keyStore: new MemoryKeyStore(),
        fs: new MemoryFs(),
        crypto: createNodeCrypto(),
        documentDirectoryUri: 'file:///finzera-test-doc',
        cacheDirectoryUri: 'file:///finzera-test-cache',
        biometricService: {
          getCapability: async () => ({ hasHardware: false, isEnrolled: false, available: false }),
          authenticate: async () => ({ success: false }),
        },
      });

      expect(container.schemaVersion).toBe(DATABASE_MIGRATIONS.length);
      expect(container.sqlCipherVersion).toBe('4.6.1 test');
      expect(container.ledger.categoryUseCases).toBeDefined();

      await container.securityUseCases.updateAppearancePreferences({
        themeMode: 'dark',
        accentPreset: 'indigo',
        layoutDensity: 'compact',
        fontScale: 'large',
      });

      await container.securityUseCases.updateRegionalPreferences({
        displayName: 'Ezhil Personal',
        reportingCurrencyCode: 'USD',
        dateFormat: 'YYYY-MM-DD',
        timeFormat: '24h',
        numberGrouping: 'WESTERN',
      });

      // Simulate reload using same DB connection
      const loaded = await container.securityUseCases.loadPreferences();
      expect(loaded.appearance).toEqual({
        themeMode: 'dark',
        accentPreset: 'indigo',
        layoutDensity: 'compact',
        fontScale: 'large',
      });
      expect(loaded.regional.displayName).toBe('Ezhil Personal');
      expect(loaded.regional.reportingCurrencyCode).toBe('USD');
      expect(loaded.regional.dateFormat).toBe('YYYY-MM-DD');
      expect(loaded.regional.timeFormat).toBe('24h');
      expect(loaded.regional.numberGrouping).toBe('WESTERN');

      // Guard against secrets stored inside SQLite app_settings
      await expect(container.settingsRepo.setSettingJson('dbKeyBackup', 'abc')).rejects.toThrow(
        SecurityError
      );
    } finally {
      await db.closeAsync();
    }
  });

  it('enforces OD-003 Violet/Purple primary accent tokens in both Light and Dark themes & System resolution (TC-SET-001)', () => {
    expect(FinzeraLightTokens.colors.primary).toBe('#6D28D9');
    expect(FinzeraDarkTokens.colors.primary).toBe('#8B5CF6');
    expect(FinzeraDarkTokens.colors.primary).not.toBe('#3B82F6');

    expect(resolveThemeMode('system', 'dark')).toBe('dark');
    expect(resolveThemeMode('system', 'light')).toBe('light');
    expect(resolveThemeMode('dark', 'light')).toBe('dark');
    expect(resolveThemeMode('light', 'dark')).toBe('light');

    const compactTokens = getThemeTokens('dark', 'violet', 'compact', 'large');
    expect(compactTokens.spacing.md).toBe(12);
    expect(compactTokens.typography.bodyMd.fontSize).toBe(Math.round(14 * 1.15));
  });

  it('formats money and local dates accurately across regional preferences without mutating integer amounts (TC-SET-002, TC-FIN-013)', () => {
    const minorInr = toMoneyMinorUnits(12345678); // 123,456.78
    expect(
      MoneyFormatter.format(minorInr, {
        currencyCode: 'INR',
        grouping: 'INDIAN',
        decimalSeparator: '.',
        symbolPlacement: 'BEFORE',
      })
    ).toBe('₹1,23,456.78');

    expect(
      MoneyFormatter.format(minorInr, {
        currencyCode: 'EUR',
        grouping: 'WESTERN',
        decimalSeparator: ',',
        symbolPlacement: 'AFTER',
      })
    ).toBe('123.456,78 €');

    expect(MoneyFormatter.format(toMoneyMinorUnits(1500), { currencyCode: 'JPY', grouping: 'WESTERN' })).toBe(
      '¥1,500'
    );
    expect(MoneyFormatter.format(toMoneyMinorUnits(-12345), { currencyCode: 'KWD', grouping: 'WESTERN' })).toBe(
      '-KD 12.345'
    );
    expect(MoneyFormatter.format(minorInr, { masked: true })).toBe('••••••');
    // Underlying minor integer stays invariant
    expect(Number(minorInr)).toBe(12345678);

    const d = parseLocalDate('2026-12-09');
    expect(LocalDateFormatter.formatDate(d, 'DD/MM/YYYY')).toBe('09/12/2026');
    expect(LocalDateFormatter.formatDate(d, 'MM/DD/YYYY')).toBe('12/09/2026');
    expect(LocalDateFormatter.formatDate(d, 'YYYY-MM-DD')).toBe('2026-12-09');

    expect(LocalDateFormatter.formatTime('00:05:00', '12h')).toBe('12:05 AM');
    expect(LocalDateFormatter.formatTime('18:45:00', '12h')).toBe('6:45 PM');
    expect(LocalDateFormatter.formatTime('18:45:00', '24h')).toBe('18:45');
  });
});
