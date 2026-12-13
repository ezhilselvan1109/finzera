import { create } from 'zustand';
import type { WeekStartDay } from '@core/domain/LocalDate';
import type {
  CurrencySymbolPlacement,
  DateFormatOption,
  DecimalSeparatorOption,
  NumberGroupingOption,
  TimeFormatOption,
} from '@shared/utils/uiFormatters';
import type { AccentPresetKey, FontScalePreset, LayoutDensity, ThemeMode } from '@theme/tokens';

export type DatabaseStatus = 'UNINITIALIZED' | 'INITIALIZING' | 'READY' | 'ERROR';
export type TransactionViewMode = 'DAY' | 'CALENDAR' | 'CUSTOM';
export type AnalysisPeriodDefault = 'WEEK' | 'MONTH' | 'YEAR';
export type TransactionDateDefault = 'TODAY' | 'LAST_USED';

export interface RegionalPreferences {
  readonly displayName: string;
  readonly reportingCurrencyCode: string;
  readonly defaultAccountCurrencyCode: string;
  readonly language: string;
  readonly dateFormat: DateFormatOption;
  readonly timeFormat: TimeFormatOption;
  readonly numberGrouping: NumberGroupingOption;
  readonly decimalSeparator: DecimalSeparatorOption;
  readonly currencySymbolPlacement: CurrencySymbolPlacement;
  readonly weekStartsOn: WeekStartDay;
  readonly firstDayOfMonth: number;
  readonly defaultTxView: TransactionViewMode;
  readonly defaultAnalysisPeriod: AnalysisPeriodDefault;
  readonly defaultTxDate: TransactionDateDefault;
}

export interface AppearancePreferences {
  readonly themeMode: ThemeMode;
  readonly accentPreset: AccentPresetKey;
  readonly layoutDensity: LayoutDensity;
  readonly fontScale: FontScalePreset;
}

export interface SecurityPreferences {
  readonly biometricEnabled: boolean;
  readonly autoLockSeconds: number;
  readonly flagSecureEnabled: boolean;
  readonly hideBalances: boolean;
}

export interface UserPreferences {
  readonly appearance: AppearancePreferences;
  readonly regional: RegionalPreferences;
  readonly security: SecurityPreferences;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  appearance: {
    themeMode: 'system',
    accentPreset: 'violet',
    layoutDensity: 'comfortable',
    fontScale: 'default',
  },
  regional: {
    displayName: 'Finzera Vault',
    reportingCurrencyCode: 'INR',
    defaultAccountCurrencyCode: 'INR',
    language: 'en',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    numberGrouping: 'INDIAN',
    decimalSeparator: '.',
    currencySymbolPlacement: 'BEFORE',
    weekStartsOn: 'MON',
    firstDayOfMonth: 1,
    defaultTxView: 'DAY',
    defaultAnalysisPeriod: 'MONTH',
    defaultTxDate: 'TODAY',
  },
  security: {
    biometricEnabled: false,
    autoLockSeconds: 0,
    flagSecureEnabled: true,
    hideBalances: false,
  },
};

export interface PendingUndoDelete {
  readonly txId: string;
  readonly message: string;
}

export interface SessionState {
  dbStatus: DatabaseStatus;
  dbSchemaVersion: number | null;
  sqlCipherVersion: string | null;
  lastError: string | null;
  onboardingCompleted: boolean;
  isLocked: boolean;
  isPinConfigured: boolean;
  lastBackgroundAtMs: number | null;
  hideBalancesSessionOverride: boolean | null;
  focusTick: number;
  pendingUndoDelete: PendingUndoDelete | null;
  preferences: UserPreferences;
  setDatabaseInitializing: () => void;
  setDatabaseReady: (schemaVersion: number, sqlCipherVersion: string | null) => void;
  setDatabaseError: (errorMessage: string) => void;
  setOnboardingCompleted: (completed: boolean) => void;
  setLocked: (locked: boolean) => void;
  setPinConfigured: (configured: boolean) => void;
  setLastBackgroundAtMs: (timestampMs: number | null) => void;
  setPreferences: (prefs: UserPreferences) => void;
  setHideBalancesSessionOverride: (override: boolean | null) => void;
  setPendingUndoDelete: (item: PendingUndoDelete | null) => void;
  bumpFocusTick: () => void;
  resetSessionState: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  dbStatus: 'UNINITIALIZED',
  dbSchemaVersion: null,
  sqlCipherVersion: null,
  lastError: null,
  onboardingCompleted: false,
  isLocked: false,
  isPinConfigured: false,
  lastBackgroundAtMs: null,
  hideBalancesSessionOverride: null,
  focusTick: 0,
  pendingUndoDelete: null,
  preferences: DEFAULT_USER_PREFERENCES,

  setDatabaseInitializing: () =>
    set({
      dbStatus: 'INITIALIZING',
      lastError: null,
    }),

  setDatabaseReady: (schemaVersion, sqlCipherVersion) =>
    set({
      dbStatus: 'READY',
      dbSchemaVersion: schemaVersion,
      sqlCipherVersion,
      lastError: null,
    }),

  setDatabaseError: (errorMessage) =>
    set({
      dbStatus: 'ERROR',
      lastError: errorMessage,
    }),

  setOnboardingCompleted: (completed) => set({ onboardingCompleted: completed }),

  setLocked: (locked) =>
    set((state) => ({
      isLocked: locked,
      // Security: re-locking the app immediately revokes any temporary in-session unhide override.
      hideBalancesSessionOverride: locked ? null : state.hideBalancesSessionOverride,
    })),

  setPinConfigured: (configured) => set({ isPinConfigured: configured }),

  setLastBackgroundAtMs: (timestampMs) => set({ lastBackgroundAtMs: timestampMs }),

  setPreferences: (preferences) => set({ preferences }),

  setHideBalancesSessionOverride: (override) => set({ hideBalancesSessionOverride: override }),

  setPendingUndoDelete: (pendingUndoDelete) => set({ pendingUndoDelete }),

  bumpFocusTick: () => set((s) => ({ focusTick: s.focusTick + 1 })),

  resetSessionState: () =>
    set({
      dbStatus: 'UNINITIALIZED',
      dbSchemaVersion: null,
      sqlCipherVersion: null,
      lastError: null,
      onboardingCompleted: false,
      isLocked: false,
      isPinConfigured: false,
      lastBackgroundAtMs: null,
      hideBalancesSessionOverride: null,
      focusTick: 0,
      pendingUndoDelete: null,
      preferences: DEFAULT_USER_PREFERENCES,
    }),
}));
