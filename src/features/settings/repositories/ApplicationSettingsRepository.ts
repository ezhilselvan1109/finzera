import { z } from 'zod';
import { normalizeCurrencyCode } from '@core/domain/MoneyMinorUnits';
import { SecurityError, ValidationError } from '@core/errors/AppError';
import {
  DEFAULT_USER_PREFERENCES,
  type AppearancePreferences,
  type RegionalPreferences,
  type SecurityPreferences,
  type UserPreferences,
} from '@core/session/SessionStore';
import { BaseRepository } from '@database/repositories/BaseRepository';
import type { SQLiteConnection } from '@database/types';

const APPEARANCE_PREFS_KEY = 'appearance_preferences_v1';
const REGIONAL_PREFS_KEY = 'regional_preferences_v1';
const SECURITY_PREFS_KEY = 'security_preferences_v1';
const ONBOARDING_COMPLETED_KEY = 'onboarding_completed';
const FX_REFRESH_METADATA_KEY = 'fx_refresh_metadata_v1';
const BACKUP_SCHEDULE_PREFS_KEY = 'backup_schedule_prefs_v1';
const LAST_LOCAL_MUTATION_UTC_KEY = 'last_local_mutation_utc_v1';

export type BackupScheduleFrequency = 'OFF' | 'DAILY' | 'WEEKLY';

export interface BackupSchedulePreferences {
  readonly autoBackupEnabled: boolean;
  readonly frequency: BackupScheduleFrequency;
  readonly wifiOnly: boolean;
  readonly includeAttachments: boolean;
  readonly preferredWindowLabel: string;
}

export const DEFAULT_BACKUP_SCHEDULE_PREFERENCES: BackupSchedulePreferences = {
  autoBackupEnabled: false,
  frequency: 'OFF',
  wifiOnly: true,
  includeAttachments: true,
  preferredWindowLabel: 'Preferred Window (Best-Effort)',
};

const backupSchedulePrefsSchema = z.object({
  autoBackupEnabled: z.boolean().default(false),
  frequency: z.enum(['OFF', 'DAILY', 'WEEKLY']).default('OFF'),
  wifiOnly: z.boolean().default(true),
  includeAttachments: z.boolean().default(true),
  preferredWindowLabel: z.string().min(1).default('Preferred Window (Best-Effort)'),
});

export type FxRefreshStatus = 'NEVER' | 'SUCCESS' | 'FAILED' | 'OFFLINE';

export interface FxRefreshMetadata {
  readonly status: FxRefreshStatus;
  readonly lastAttemptUtc: string | null;
  readonly lastSuccessUtc: string | null;
  readonly providerId: string | null;
  readonly providerName: string | null;
  readonly lastErrorMessage: string | null;
}

export const DEFAULT_FX_REFRESH_METADATA: FxRefreshMetadata = {
  status: 'NEVER',
  lastAttemptUtc: null,
  lastSuccessUtc: null,
  providerId: null,
  providerName: null,
  lastErrorMessage: null,
};

const fxRefreshMetadataSchema = z.object({
  status: z.enum(['NEVER', 'SUCCESS', 'FAILED', 'OFFLINE']).default('NEVER'),
  lastAttemptUtc: z.string().nullable().default(null),
  lastSuccessUtc: z.string().nullable().default(null),
  providerId: z.string().nullable().default(null),
  providerName: z.string().nullable().default(null),
  lastErrorMessage: z.string().nullable().default(null),
});

const FORBIDDEN_SECRET_PATTERNS = [
  'pin',
  'hash',
  'token',
  'oauth',
  'secret',
  'password',
  'passphrase',
  'recovery',
  'dbkey',
  'cipher',
] as const;

const appearancePrefsSchema = z.object({
  themeMode: z.enum(['light', 'dark', 'system']).default('system'),
  accentPreset: z.enum(['violet', 'indigo', 'royalPurple', 'teal', 'emerald']).default('violet'),
  layoutDensity: z.enum(['comfortable', 'compact']).default('comfortable'),
  fontScale: z.enum(['small', 'default', 'large']).default('default'),
});

const regionalPrefsSchema = z.object({
  displayName: z.string().trim().min(1).max(40).default('Finzera Vault'),
  reportingCurrencyCode: z
    .string()
    .trim()
    .transform((v) => normalizeCurrencyCode(v))
    .default('INR'),
  defaultAccountCurrencyCode: z
    .string()
    .trim()
    .transform((v) => normalizeCurrencyCode(v))
    .default('INR'),
  language: z.enum(['en']).default('en'),
  dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).default('DD/MM/YYYY'),
  timeFormat: z.enum(['12h', '24h']).default('12h'),
  numberGrouping: z.enum(['INDIAN', 'WESTERN']).default('INDIAN'),
  decimalSeparator: z.enum(['.', ',']).default('.'),
  currencySymbolPlacement: z.enum(['BEFORE', 'AFTER']).default('BEFORE'),
  weekStartsOn: z.enum(['MON', 'SUN']).default('MON'),
  firstDayOfMonth: z.number().int().min(1).max(28).default(1),
  defaultTxView: z.enum(['DAY', 'CALENDAR', 'CUSTOM']).default('DAY'),
  defaultAnalysisPeriod: z.enum(['WEEK', 'MONTH', 'YEAR']).default('MONTH'),
  defaultTxDate: z.enum(['TODAY', 'LAST_USED']).default('TODAY'),
});

const securityPrefsSchema = z.object({
  biometricEnabled: z.boolean().default(false),
  autoLockSeconds: z.number().int().min(0).max(3600).default(0),
  flagSecureEnabled: z.boolean().default(true),
  hideBalances: z.boolean().default(false),
});

export class ApplicationSettingsRepository extends BaseRepository {
  private assertSafeSettingKey(key: string): void {
    const lower = key.trim().toLowerCase();
    for (const forbidden of FORBIDDEN_SECRET_PATTERNS) {
      if (lower.includes(forbidden)) {
        throw new SecurityError(
          `Setting key "${key}" is prohibited from SQLite app_settings; store secrets strictly in OS SecureStore.`
        );
      }
    }
  }

  async getSettingJson(key: string, conn?: SQLiteConnection): Promise<string | null> {
    this.assertSafeSettingKey(key);
    const runner = conn ?? this.db;
    const row = await runner.getFirstAsync<{ value_json: string }>(
      `SELECT value_json FROM app_settings WHERE key = ?;`,
      [key]
    );
    return row ? row.value_json : null;
  }

  async setSettingJsonInConnection(
    conn: SQLiteConnection,
    key: string,
    value: unknown
  ): Promise<void> {
    this.assertSafeSettingKey(key);
    const serialized = JSON.stringify(value);
    const now = this.utcNow();
    await conn.runAsync(
      `INSERT INTO app_settings (key, value_json, updated_at_utc)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_at_utc = excluded.updated_at_utc;`,
      [key, serialized, now]
    );
  }

  async setSettingJson(key: string, value: unknown): Promise<void> {
    this.assertSafeSettingKey(key);
    await this.txManager.runInTransaction(async (conn) => {
      await this.setSettingJsonInConnection(conn, key, value);
    });
  }

  async isOnboardingCompleted(): Promise<boolean> {
    const raw = await this.getSettingJson(ONBOARDING_COMPLETED_KEY);
    if (!raw) return false;
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed === 1 || parsed === true;
    } catch {
      return false;
    }
  }

  async setOnboardingCompletedInConnection(
    conn: SQLiteConnection,
    completed: boolean
  ): Promise<void> {
    await this.setSettingJsonInConnection(conn, ONBOARDING_COMPLETED_KEY, completed ? 1 : 0);
  }

  async setOnboardingCompleted(completed: boolean): Promise<void> {
    await this.setSettingJson(ONBOARDING_COMPLETED_KEY, completed ? 1 : 0);
  }

  async loadPreferencesInConnection(conn: SQLiteConnection): Promise<UserPreferences> {
    return this.loadPreferences(conn);
  }

  async loadPreferences(conn?: SQLiteConnection): Promise<UserPreferences> {
    let appearance = DEFAULT_USER_PREFERENCES.appearance;
    const rawAppearance = await this.getSettingJson(APPEARANCE_PREFS_KEY, conn);
    if (rawAppearance) {
      try {
        const parsed = appearancePrefsSchema.safeParse(JSON.parse(rawAppearance));
        if (parsed.success) {
          appearance = parsed.data;
        }
      } catch {
        appearance = DEFAULT_USER_PREFERENCES.appearance;
      }
    }

    let regional = DEFAULT_USER_PREFERENCES.regional;
    const rawRegional = await this.getSettingJson(REGIONAL_PREFS_KEY, conn);
    if (rawRegional) {
      try {
        const parsed = regionalPrefsSchema.safeParse(JSON.parse(rawRegional));
        if (parsed.success) {
          regional = parsed.data;
        }
      } catch {
        regional = DEFAULT_USER_PREFERENCES.regional;
      }
    }

    let security = DEFAULT_USER_PREFERENCES.security;
    const rawSecurity = await this.getSettingJson(SECURITY_PREFS_KEY, conn);
    if (rawSecurity) {
      try {
        const parsed = securityPrefsSchema.safeParse(JSON.parse(rawSecurity));
        if (parsed.success) {
          security = parsed.data;
        }
      } catch {
        security = DEFAULT_USER_PREFERENCES.security;
      }
    }

    return { appearance, regional, security };
  }

  async saveAppearancePreferences(next: Partial<AppearancePreferences>): Promise<AppearancePreferences> {
    const current = (await this.loadPreferences()).appearance;
    const merged = { ...current, ...next };
    const validated = appearancePrefsSchema.safeParse(merged);
    if (!validated.success) {
      throw new ValidationError(validated.error.issues[0]?.message ?? 'Invalid appearance preferences.');
    }
    await this.setSettingJson(APPEARANCE_PREFS_KEY, validated.data);
    return validated.data;
  }

  async saveRegionalPreferencesInConnection(
    conn: SQLiteConnection,
    next: Partial<RegionalPreferences>
  ): Promise<RegionalPreferences> {
    const row = await conn.getFirstAsync<{ value_json: string }>(
      `SELECT value_json FROM app_settings WHERE key = ?;`,
      [REGIONAL_PREFS_KEY]
    );
    let current = DEFAULT_USER_PREFERENCES.regional;
    if (row?.value_json) {
      try {
        const parsed = regionalPrefsSchema.safeParse(JSON.parse(row.value_json));
        if (parsed.success) {
          current = parsed.data;
        }
      } catch {
        current = DEFAULT_USER_PREFERENCES.regional;
      }
    }
    const merged = { ...current, ...next };
    const validated = regionalPrefsSchema.safeParse(merged);
    if (!validated.success) {
      throw new ValidationError(validated.error.issues[0]?.message ?? 'Invalid regional preferences.');
    }
    await this.setSettingJsonInConnection(conn, REGIONAL_PREFS_KEY, validated.data);
    return validated.data;
  }

  async saveRegionalPreferences(next: Partial<RegionalPreferences>): Promise<RegionalPreferences> {
    const current = (await this.loadPreferences()).regional;
    const merged = { ...current, ...next };
    const validated = regionalPrefsSchema.safeParse(merged);
    if (!validated.success) {
      throw new ValidationError(validated.error.issues[0]?.message ?? 'Invalid regional preferences.');
    }
    await this.setSettingJson(REGIONAL_PREFS_KEY, validated.data);
    return validated.data;
  }

  async saveSecurityPreferences(next: Partial<SecurityPreferences>): Promise<SecurityPreferences> {
    const current = (await this.loadPreferences()).security;
    const merged = { ...current, ...next };
    const validated = securityPrefsSchema.safeParse(merged);
    if (!validated.success) {
      throw new ValidationError(validated.error.issues[0]?.message ?? 'Invalid security preferences.');
    }
    await this.setSettingJson(SECURITY_PREFS_KEY, validated.data);
    return validated.data;
  }

  async loadFxRefreshMetadata(): Promise<FxRefreshMetadata> {
    const raw = await this.getSettingJson(FX_REFRESH_METADATA_KEY);
    if (!raw) {
      return DEFAULT_FX_REFRESH_METADATA;
    }
    try {
      const parsed = fxRefreshMetadataSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : DEFAULT_FX_REFRESH_METADATA;
    } catch {
      return DEFAULT_FX_REFRESH_METADATA;
    }
  }

  async saveFxRefreshMetadataInConnection(
    conn: SQLiteConnection,
    metadata: FxRefreshMetadata
  ): Promise<FxRefreshMetadata> {
    const validated = fxRefreshMetadataSchema.safeParse(metadata);
    if (!validated.success) {
      throw new ValidationError(
        validated.error.issues[0]?.message ?? 'Invalid FX refresh metadata.'
      );
    }
    await this.setSettingJsonInConnection(conn, FX_REFRESH_METADATA_KEY, validated.data);
    return validated.data;
  }

  async saveFxRefreshMetadata(metadata: FxRefreshMetadata): Promise<FxRefreshMetadata> {
    const validated = fxRefreshMetadataSchema.safeParse(metadata);
    if (!validated.success) {
      throw new ValidationError(
        validated.error.issues[0]?.message ?? 'Invalid FX refresh metadata.'
      );
    }
    await this.setSettingJson(FX_REFRESH_METADATA_KEY, validated.data);
    return validated.data;
  }

  async loadBackupSchedulePreferences(): Promise<BackupSchedulePreferences> {
    const raw = await this.getSettingJson(BACKUP_SCHEDULE_PREFS_KEY);
    if (!raw) {
      return DEFAULT_BACKUP_SCHEDULE_PREFERENCES;
    }
    try {
      const parsed = backupSchedulePrefsSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : DEFAULT_BACKUP_SCHEDULE_PREFERENCES;
    } catch {
      return DEFAULT_BACKUP_SCHEDULE_PREFERENCES;
    }
  }

  async saveBackupSchedulePreferences(
    next: Partial<BackupSchedulePreferences>
  ): Promise<BackupSchedulePreferences> {
    const current = await this.loadBackupSchedulePreferences();
    const merged = { ...current, ...next };
    const validated = backupSchedulePrefsSchema.safeParse(merged);
    if (!validated.success) {
      throw new ValidationError(
        validated.error.issues[0]?.message ?? 'Invalid backup schedule preferences.'
      );
    }
    await this.setSettingJson(BACKUP_SCHEDULE_PREFS_KEY, validated.data);
    return validated.data;
  }

  async getLastLocalMutationUtc(): Promise<string | null> {
    const raw = await this.getSettingJson(LAST_LOCAL_MUTATION_UTC_KEY);
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === 'string' && parsed.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  }

  async setLastLocalMutationUtc(isoUtc: string): Promise<void> {
    await this.setSettingJson(LAST_LOCAL_MUTATION_UTC_KEY, isoUtc);
  }
}
