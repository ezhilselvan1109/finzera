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

/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';

let forcedStateOverrides: unknown[] | null = null;
let stateCallIndex = 0;

jest.mock('react', () => {
  const actual = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => {
      const idx = stateCallIndex;
      stateCallIndex += 1;
      if (forcedStateOverrides && idx in forcedStateOverrides) {
        return [forcedStateOverrides[idx] as T, jest.fn()];
      }
      return [
        typeof initial === 'function' ? (initial as () => T)() : initial,
        jest.fn(),
      ];
    },
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useRef: <T,>(initial: T) => ({ current: initial }),
    useCallback: <T extends (...args: any[]) => unknown>(fn: T) => fn,
    useMemo: <T,>(factory: () => T) => factory(),
    useContext: <T,>(context: React.Context<T> & { _currentValue?: T }) =>
      context._currentValue as T,
    useSyncExternalStore: <T,>(_subscribe: () => () => void, getSnapshot: () => T) =>
      getSnapshot(),
    useDebugValue: () => undefined,
    useId: () => ':finzera-privacy-mask-audit:',
  };
});

jest.mock('react-native', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    Platform: { OS: 'android' },
    StyleSheet: {
      create: <T extends Record<string, unknown>>(s: T) => s,
      flatten: (s: unknown) => s,
      absoluteFill: {},
      absoluteFillObject: {},
    },
    Appearance: {
      getColorScheme: () => 'light',
      addChangeListener: () => ({ remove: jest.fn() }),
    },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    Keyboard: {
      metrics: () => undefined,
      addListener: () => ({ remove: jest.fn() }),
      dismiss: jest.fn(),
    },
    BackHandler: {
      addEventListener: () => ({ remove: jest.fn() }),
      exitApp: jest.fn(),
    },
    AppState: {
      currentState: 'active',
      addEventListener: () => ({ remove: jest.fn() }),
    },
    NativeModules: {},
    ActivityIndicator: mk('ActivityIndicator'),
    Image: mk('Image'),
    KeyboardAvoidingView: mk('KeyboardAvoidingView'),
    Modal: mk('Modal'),
    Pressable: mk('Pressable'),
    ScrollView: mk('ScrollView'),
    Text: mk('Text'),
    TextInput: mk('TextInput'),
    View: mk('View'),
  };
});

jest.mock('react-native-svg', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props?.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    __esModule: true,
    default: mk('Svg'),
    Svg: mk('Svg'),
    Circle: mk('Circle'),
    G: mk('G'),
    Line: mk('Line'),
    Path: mk('Path'),
    Rect: mk('Rect'),
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: (props: Record<string, unknown>) =>
    React.createElement('LinearGradient', props, props?.children as React.ReactNode),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: React.createContext({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

import type { LocalDate, UtcIsoTimestamp } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { DEFAULT_USER_PREFERENCES, useSessionStore } from '@core/session/SessionStore';
import { MASKED_AMOUNT_PLACEHOLDER, usePrivacyMask } from '@core/session/usePrivacyMask';
import { AccountSelectorField } from '@features/accounts/components/AccountSelectorField';
import { BalanceAdjustmentSheet } from '@features/accounts/components/BalanceAdjustmentSheet';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { RecordRepaymentSheet } from '@features/debts/components/RecordRepaymentSheet';
import type { DebtRecord } from '@features/debts/domain/DebtPolicy';
import { NotificationUseCases } from '@features/notifications/use-cases/NotificationUseCases';
import { RecordRefundSheet } from '@features/transactions/components/RecordRefundSheet';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';

function collectText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<any>;
    const ownPropsStrings: string[] = [];
    for (const key of ['title', 'subtitle', 'label', 'value', 'description', 'accessibilityLabel'] as const) {
      if (typeof el.props?.[key] === 'string') {
        ownPropsStrings.push(el.props[key]);
      }
    }
    const inner =
      typeof el.type === 'function'
        ? (() => {
            try {
              return collectText((el.type as (props: any) => React.ReactNode)(el.props));
            } catch {
              return '';
            }
          })()
        : collectText(el.props?.children);
    return [...ownPropsStrings, inner].filter(Boolean).join(' ');
  }
  return '';
}

const sampleAccount: AccountRecord = {
  id: 'acc-1',
  name: 'Primary Vault',
  accountType: 'BANK',
  currencyCode: 'INR',
  currencyMinorUnits: 2,
  openingBalanceMinor: toMoneyMinorUnits(250000),
  currentBalanceMinor: toMoneyMinorUnits(987654),
  outstandingMinor: toMoneyMinorUnits(0),
  creditLimitMinor: null,
  statementDay: null,
  dueDay: null,
  institutionName: 'FinBank',
  last4Digits: '4421',
  iconName: 'bank',
  colorHex: '#6D28D9',
  isArchived: false,
  archivedAtUtc: null,
  createdAtUtc: '2026-12-01T00:00:00.000Z',
  updatedAtUtc: '2026-12-01T00:00:00.000Z',
};

const sampleDebt: DebtRecord = {
  id: 'debt-1',
  contactId: 'c-1',
  contactName: 'Riya',
  contactIsArchived: false,
  direction: 'LENDING',
  principalMinor: toMoneyMinorUnits(500000),
  remainingMinor: toMoneyMinorUnits(400000),
  currencyCode: 'INR',
  accountId: 'acc-1',
  accountName: 'Primary Vault',
  accountType: 'BANK',
  accountIsArchived: false,
  principalTxId: 'tx-p-1',
  debtDate: '2026-12-01' as LocalDate,
  dueDate: '2026-12-20' as LocalDate,
  status: 'OPEN',
  note: null,
  deletedAtUtc: null,
  createdAtUtc: '2026-12-01T00:00:00.000Z' as UtcIsoTimestamp,
  updatedAtUtc: '2026-12-01T00:00:00.000Z' as UtcIsoTimestamp,
};

const sampleParentTx: TransactionRecord = {
  id: 'tx-1',
  txType: 'EXPENSE',
  amountMinor: toMoneyMinorUnits(123400),
  signedDeltaMinor: toMoneyMinorUnits(-123400),
  currencyCode: 'INR',
  toAmountMinor: null,
  toCurrencyCode: null,
  feeMinor: null,
  feeCurrencyCode: null,
  fxSnapshot: {
    appliedFxNumerator: '1',
    appliedFxDenominator: '1',
    fxRateScale: 6,
    fxEffectiveDate: null,
    fxRetrievedUtc: null,
    fxSource: 'IDENTITY',
    fxProviderName: null,
    reportingCurrencyAtPost: 'INR',
    convertedReportingMinor: toMoneyMinorUnits(123400),
  },
  accountId: 'acc-1',
  accountName: 'Primary Vault',
  accountType: 'BANK',
  accountIsArchived: false,
  toAccountId: null,
  toAccountName: null,
  toAccountType: null,
  toAccountIsArchived: false,
  categoryId: null,
  categoryName: null,
  categoryIconName: null,
  categoryColorHex: null,
  categoryIsArchived: false,
  subcategoryId: null,
  subcategoryName: null,
  subcategoryIsArchived: false,
  parentTransactionId: null,
  scheduledTransactionId: null,
  occurrenceDate: null,
  contactId: null,
  debtId: null,
  isSplit: true,
  splits: [
    {
      id: 'sp-1',
      transactionId: 'tx-1',
      categoryId: 'cat-1',
      categoryName: 'Groceries',
      categoryIconName: 'cart',
      categoryColorHex: '#16A34A',
      categoryIsArchived: false,
      subcategoryId: null,
      subcategoryName: null,
      subcategoryIsArchived: false,
      amountMinor: toMoneyMinorUnits(73400),
      note: null,
      createdAtUtc: '2026-12-05T08:30:00.000Z' as UtcIsoTimestamp,
    },
    {
      id: 'sp-2',
      transactionId: 'tx-1',
      categoryId: 'cat-2',
      categoryName: 'Home',
      categoryIconName: 'home',
      categoryColorHex: '#0284C7',
      categoryIsArchived: false,
      subcategoryId: null,
      subcategoryName: null,
      subcategoryIsArchived: false,
      amountMinor: toMoneyMinorUnits(50000),
      note: null,
      createdAtUtc: '2026-12-05T08:30:00.000Z' as UtcIsoTimestamp,
    },
  ],
  txDate: '2026-12-05' as LocalDate,
  txTime: '14:00',
  title: 'Supermarket Split Receipt',
  notes: null,
  deletedAtUtc: null,
  createdAtUtc: '2026-12-05T08:30:00.000Z' as UtcIsoTimestamp,
  updatedAtUtc: '2026-12-05T08:30:00.000Z' as UtcIsoTimestamp,
  tags: [],
};

describe('WS-04 Hide Balances Privacy Masking Audit', () => {
  beforeEach(() => {
    useSessionStore.getState().resetSessionState();
    forcedStateOverrides = null;
    stateCallIndex = 0;
  });

  it('clears temporary in-session unhide override immediately when the app locks', () => {
    const store = useSessionStore.getState();
    store.setPreferences({
      ...DEFAULT_USER_PREFERENCES,
      security: { ...DEFAULT_USER_PREFERENCES.security, hideBalances: true },
    });

    expect(usePrivacyMask().isMasked).toBe(true);

    // Temporarily reveal during active foreground session
    useSessionStore.getState().setHideBalancesSessionOverride(false);
    expect(usePrivacyMask().isMasked).toBe(false);

    // Re-locking must revoke the temporary reveal
    useSessionStore.getState().setLocked(true);
    expect(useSessionStore.getState().hideBalancesSessionOverride).toBeNull();
    expect(usePrivacyMask().isMasked).toBe(true);
  });

  it('masks monetary balances across AccountSelectorField, BalanceAdjustmentSheet, RecordRepaymentSheet, and RecordRefundSheet', () => {
    useSessionStore.getState().setPreferences({
      ...DEFAULT_USER_PREFERENCES,
      security: { ...DEFAULT_USER_PREFERENCES.security, hideBalances: true },
    });

    // Open AccountSelectorField modal (`useState(false)` -> true)
    forcedStateOverrides = [true];
    stateCallIndex = 0;
    const accountPickerText = collectText(
      AccountSelectorField({
        label: 'Account',
        accounts: [sampleAccount],
        selectedAccountId: 'acc-1',
        onSelectAccount: jest.fn(),
      })
    );
    forcedStateOverrides = null;
    expect(accountPickerText).toContain(MASKED_AMOUNT_PLACEHOLDER);
    expect(accountPickerText).not.toContain('9,876.54');

    stateCallIndex = 0;
    const adjText = collectText(
      BalanceAdjustmentSheet({
        visible: true,
        account: sampleAccount,
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(adjText).toContain(MASKED_AMOUNT_PLACEHOLDER);
    expect(adjText).not.toContain('9,876.54');

    stateCallIndex = 0;
    const repayText = collectText(
      RecordRepaymentSheet({
        visible: true,
        debt: sampleDebt,
        accounts: [sampleAccount],
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(repayText).toContain(`Up to ${MASKED_AMOUNT_PLACEHOLDER}`);
    expect(repayText).not.toContain('4,000.00');

    stateCallIndex = 0;
    const refundText = collectText(
      RecordRefundSheet({
        visible: true,
        parentTx: sampleParentTx,
        remainingRefundableMinor: toMoneyMinorUnits(90000),
        accounts: [sampleAccount],
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(refundText).toContain(`Remaining refundable: ${MASKED_AMOUNT_PLACEHOLDER}`);
    expect(refundText).not.toContain('900.00');
    expect(refundText).not.toContain('1,234.00');
    expect(refundText).not.toContain('734.00');
    expect(refundText).not.toContain('500.00');

    // Now disable hideBalances and verify figures display normally
    useSessionStore.getState().setPreferences({
      ...DEFAULT_USER_PREFERENCES,
      security: { ...DEFAULT_USER_PREFERENCES.security, hideBalances: false },
    });
    stateCallIndex = 0;
    const unmaskedAdjText = collectText(
      BalanceAdjustmentSheet({
        visible: true,
        account: sampleAccount,
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(unmaskedAdjText).toContain('9,876.54');
  });

  it('keeps OS lockscreen notification triggers masked whenever persisted hideBalances is enabled even if temporarily unhidden in-app', async () => {
    useSessionStore.getState().setPreferences({
      ...DEFAULT_USER_PREFERENCES,
      security: { ...DEFAULT_USER_PREFERENCES.security, hideBalances: true },
    });
    // Temporarily reveal inside active session
    useSessionStore.getState().setHideBalancesSessionOverride(false);

    const scheduledAlerts: Array<{ title: string; body: string }> = [];
    const mockUseCases = new NotificationUseCases(
      { runInTransaction: async (fn: any) => fn({}) } as any,
      { listAll: async () => [], insertDeduplicated: async () => false } as any,
      {
        getSettingJson: async () => null,
        loadPreferences: async () => ({
          ...DEFAULT_USER_PREFERENCES,
          security: { ...DEFAULT_USER_PREFERENCES.security, hideBalances: true },
        }),
      } as any,
      { listAll: async () => [] } as any,
      { listAll: async () => [] } as any,
      { listDebts: async () => [sampleDebt] } as any,
      { listAll: async () => [] } as any,
      {
        getPermissionStatusAsync: async () => 'granted',
        cancelAllScheduledAsync: async () => undefined,
        ensureChannelAsync: async () => undefined,
        scheduleDateNotificationAsync: async (req: { title: string; body: string }) => {
          scheduledAlerts.push({ title: req.title, body: req.body });
          return 'id-1';
        },
        scheduleDailyNotificationAsync: async () => 'daily-1',
      } as any
    );

    const report = await mockUseCases.rescheduleOsTriggersOnly({
      referenceDate: '2026-12-10' as LocalDate,
      nowMs: new Date('2026-12-10T08:00:00Z').getTime(),
      permissionOverride: 'granted',
    });

    expect(report.osScheduledCount).toBeGreaterThan(0);
    for (const alert of scheduledAlerts) {
      expect(alert.body).not.toContain('4,000');
      expect(alert.body).not.toContain('4000');
    }
  });
});
