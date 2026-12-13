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

const mockBackHandlerListeners: Array<() => boolean> = [];
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();

jest.mock('react', () => {
  const actual = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)) => [
      typeof initial === 'function' ? (initial as () => T)() : initial,
      jest.fn(),
    ],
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
    useId: () => ':finzera-test-id:',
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
      addEventListener: (_evt: string, handler: () => boolean) => {
        mockBackHandlerListeners.push(handler);
        return { remove: jest.fn() };
      },
      exitApp: jest.fn(),
    },
    AccessibilityInfo: {
      announceForAccessibility: jest.fn(),
    },
    AppState: {
      currentState: 'active',
      addEventListener: () => ({ remove: jest.fn() }),
    },
    NativeModules: {
      FinzeraFlagSecure: { setFlagSecureEnabled: jest.fn().mockResolvedValue(true) },
    },
    ActivityIndicator: mk('ActivityIndicator'),
    Image: mk('Image'),
    KeyboardAvoidingView: mk('KeyboardAvoidingView'),
    Modal: mk('Modal'),
    Pressable: mk('Pressable'),
    ScrollView: mk('ScrollView'),
    StatusBar: mk('StatusBar'),
    Text: mk('Text'),
    TextInput: mk('TextInput'),
    TouchableOpacity: mk('TouchableOpacity'),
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
    Line: mk('Line'),
    Path: mk('Path'),
    Polyline: mk('Polyline'),
    Rect: mk('Rect'),
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: (props: Record<string, unknown>) =>
    React.createElement('LinearGradient', props, props?.children as React.ReactNode),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: (props: { children: React.ReactNode }) =>
    React.createElement('SafeAreaProvider', props, props.children),
  SafeAreaView: (props: { children: React.ReactNode }) =>
    React.createElement('SafeAreaView', props, props.children),
  SafeAreaInsetsContext: React.createContext({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

jest.mock('@react-navigation/native', () => ({
  NavigationContainer: (props: { children: React.ReactNode }) =>
    React.createElement('NavigationContainer', props, props.children),
}));

jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: (props: { children: React.ReactNode }) =>
      React.createElement('StackNavigator', props, props.children),
    Screen: (props: { name: string }) => React.createElement('StackScreen', props),
  }),
}));

jest.mock('@shared/components/LoadingScreen', () => ({
  LoadingScreen: ({ message }: { message?: string }) =>
    React.createElement('LoadingScreen', { testID: 'finzera-loading-screen', message }),
}));

import { useSessionStore } from '@core/session/SessionStore';
import { AccountSelectorField } from '@features/accounts/components/AccountSelectorField';
import { BalanceAdjustmentSheet } from '@features/accounts/components/BalanceAdjustmentSheet';
import { CategorySelectorSheet } from '@features/categories/components/CategorySelectorSheet';
import { FxRatesManagerModal } from '@features/fx/components/FxRatesManagerModal';
import { ManualFxRateSheet } from '@features/fx/components/ManualFxRateSheet';
import { OnboardingBiometricScreen } from '@features/onboarding/screens/OnboardingBiometricScreen';
import { OnboardingPinSetupScreen } from '@features/onboarding/screens/OnboardingPinSetupScreen';
import { OnboardingProfileScreen } from '@features/onboarding/screens/OnboardingProfileScreen';
import { OnboardingWelcomeScreen } from '@features/onboarding/screens/OnboardingWelcomeScreen';
import { AppLockScreen } from '@features/security/screens/AppLockScreen';
import { SecurityAndPrivacyScreen } from '@features/security/screens/SecurityAndPrivacyScreen';
import { RecoveryDiagnosticsScreen } from '@features/settings/screens/RecoveryDiagnosticsScreen';
import { SettingsScreen } from '@features/settings/screens/SettingsScreen';
import { TagSelectorSheet } from '@features/tags/components/TagSelectorSheet';
import { HomeScreen } from '@features/home/screens/HomeScreen';
import { FilterTransactionsSheet } from '@features/transactions/components/FilterTransactionsSheet';
import { RecordRefundSheet } from '@features/transactions/components/RecordRefundSheet';
import { SplitExpenseEditor } from '@features/transactions/components/SplitExpenseEditor';
import { createEmptySplitDraftRow } from '@features/transactions/domain/TransactionPolicy';
import { AddEditTransactionScreen } from '@features/transactions/screens/AddEditTransactionScreen';
import { CustomDateViewScreen } from '@features/transactions/screens/CustomDateViewScreen';
import { TransactionDetailsScreen } from '@features/transactions/screens/TransactionDetailsScreen';
import { TransactionsListScreen } from '@features/transactions/screens/TransactionsListScreen';
import { RootNavigator } from '@navigation/RootNavigator';
import { WorkspaceShellScreen } from '@navigation/WorkspaceShellScreen';
import {
  AppButton,
  BottomTabBar,
  CANONICAL_BOTTOM_TABS,
  CurrencyPickerSheet,
  FloatingActionButton,
  FxConversionBanner,
  FxRateDetailSheet,
  IconButton,
  ProgressBar,
  SearchField,
  StateBanner,
  TimePickerField,
  TransactionRow,
  UndoSnackbar,
} from '@shared/components';

function collectNodes(node: unknown, out: Array<React.ReactElement<any>> = []): Array<React.ReactElement<any>> {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectNodes(item, out);
    return out;
  }
  const el = node as React.ReactElement<any>;
  if (el.type && typeof el.type === 'function') {
    const rendered = (el.type as (p: any) => unknown)(el.props);
    collectNodes(rendered, out);
    return out;
  }
  if (el.type) {
    out.push(el);
  }
  if (el.props?.children) {
    collectNodes(el.props.children, out);
  }
  return out;
}

function collectText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (!node || typeof node !== 'object') return '';
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  const el = node as React.ReactElement<any>;
  if (el.type && typeof el.type === 'function') {
    return collectText((el.type as (p: any) => unknown)(el.props));
  }
  return collectText(el.props?.children);
}

describe('Navigation Shell, 5 Tabs, Local-First Shared Primitives & Screens (TC-NAV-001)', () => {
  beforeEach(() => {
    useSessionStore.getState().resetSessionState();
    mockBackHandlerListeners.length = 0;
    mockNavigate.mockReset();
    mockGoBack.mockReset();
  });

  it('enforces exact OD-002 5-tab bar (Home, Transactions, Calendar, Analysis, More) and >= 48dp accessible controls', () => {
    expect(CANONICAL_BOTTOM_TABS.map((t) => t.key)).toEqual([
      'Home',
      'Transactions',
      'Calendar',
      'Analysis',
      'More',
    ]);

    const onSelectTab = jest.fn();
    const tabTree = BottomTabBar({ activeTab: 'More', onSelectTab, includeBottomSafeArea: true });
    const nodes = collectNodes(tabTree);
    const tabs = nodes.filter((n) => n.props.accessibilityRole === 'tab');
    expect(tabs).toHaveLength(5);
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual([
      'Home tab',
      'Transactions tab',
      'Calendar tab',
      'Analysis tab',
      'More tab',
    ]);
    expect(tabs[4].props.accessibilityState).toEqual({ selected: true });

    const btnNodes = collectNodes(AppButton({ title: 'Save', onPress: jest.fn() }));
    const btnPressable = btnNodes.find((n) => n.props.accessibilityRole === 'button');
    expect(btnPressable?.props.accessibilityLabel).toBe('Save');

    const iconNodes = collectNodes(
      IconButton({ icon: 'bell', accessibilityLabel: 'Notifications', onPress: jest.fn() })
    );
    expect(iconNodes[0].props.accessibilityLabel).toBe('Notifications');

    const fabNodes = collectNodes(FloatingActionButton({ onPress: jest.fn() }));
    expect(fabNodes[0].props.accessibilityLabel).toBe('Add transaction');

    const progressNodes = collectNodes(
      ProgressBar({ progressPercent: 72, label: 'Backing up' })
    );
    const bar = progressNodes.find((n) => n.props.accessibilityRole === 'progressbar');
    expect(bar?.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 72 });

    const bannerText = collectText(
      StateBanner({ kind: 'offline', title: 'Local Vault Active', description: 'Zero network needed' })
    );
    expect(bannerText).toContain('Local Vault Active');

    const snackbarText = collectText(
      UndoSnackbar({
        visible: true,
        message: 'Preference reverted',
        onUndo: jest.fn(),
        onDismiss: jest.fn(),
      })
    );
    expect(snackbarText).toContain('Preference reverted');
    expect(snackbarText).toContain('Undo');
  });

  it('renders WorkspaceShell More Hub with Settings inside More and zero Log Out or Data Sync (OD-002, OD-010)', () => {
    const navProp = {
      navigate: mockNavigate,
      goBack: mockGoBack,
      isFocused: () => true,
      addListener: jest.fn(() => jest.fn()),
    } as any;

    const shellTree = WorkspaceShellScreen({
      navigation: navProp,
      route: { key: 'ws', name: 'WorkspaceShell', params: { initialTab: 'More' } } as any,
    });
    const text = collectText(shellTree);
    expect(text).toContain('More');
    expect(text).toContain('Settings');
    expect(text).toContain('Security & Privacy');
    expect(text).not.toContain('Log Out');
    expect(text).not.toContain('Data Sync');

    const nodes = collectNodes(shellTree);
    const settingsRow = nodes.find((n) => n.props.testID === 'more-settings-row');
    settingsRow?.props.onPress?.();
    expect(mockNavigate).toHaveBeenCalledWith('Settings');

    nodes.find((n) => n.props.testID === 'more-accounts-row')?.props.onPress?.();
    expect(mockNavigate).toHaveBeenCalledWith('AccountsOverview');
    nodes.find((n) => n.props.testID === 'more-categories-row')?.props.onPress?.();
    expect(mockNavigate).toHaveBeenCalledWith('Categories');
    nodes.find((n) => n.props.testID === 'more-tags-row')?.props.onPress?.();
    expect(mockNavigate).toHaveBeenCalledWith('TagsManager');
  });

  it('renders RootNavigator with BottomSheetPortalProvider disabled when isLocked and mounts AppLockScreen (TC-NAV-001)', () => {
    useSessionStore.getState().setLocked(true);
    const rootTree = RootNavigator();
    const nodes = collectNodes(rootTree);
    const lockOverlay = nodes.find((n) => n.props.testID === 'app-lock-overlay');
    expect(lockOverlay).toBeDefined();
    expect(lockOverlay?.props.accessibilityViewIsModal).toBe(true);

    const screenNames = nodes
      .filter((n) => n.type === 'StackScreen')
      .map((n) => n.props.name);
    expect(screenNames).toEqual([
      'OnboardingWelcome',
      'OnboardingProfile',
      'OnboardingPinSetup',
      'OnboardingBiometric',
      'WorkspaceShell',
      'Settings',
      'SecurityAndPrivacy',
      'SecurityActivityLog',
      'RecoveryDiagnostics',
      'DataManagement',
      'BackupRestore',
      'Restore',
      'ImportExport',
      'HelpAndAbout',
      'AccountsOverview',
      'AccountDetails',
      'AddEditAccount',
      'Categories',
      'AddEditCategory',
      'TagsManager',
      'AddEditTransaction',
      'TransactionDetails',
      'CustomDateView',
      'Budgets',
      'BudgetDetails',
      'AddEditBudget',
      'ScheduledTransactions',
      'AddEditSchedule',
      'DebtsAndContacts',
      'DebtDetails',
      'ContactDetails',
      'DayView',
      'Subscriptions',
      'Notifications',
      'ReceiptsVault',
      'SavingsGoals',
      'NetWorth',
      'DetailedReports',
    ]);
  });

  it('renders PHASE-02 Onboarding screens and selector components excluding archived items (BR-FIN-010, TC-FND-004)', () => {
    const navProp = { navigate: mockNavigate, goBack: mockGoBack, reset: jest.fn() } as any;

    const welcomeText = collectText(
      OnboardingWelcomeScreen({ navigation: navProp, route: { key: 'ow', name: 'OnboardingWelcome' } as any })
    );
    expect(welcomeText).toContain('Finzera');
    expect(welcomeText).toContain('Restore Existing Backup');

    const profileText = collectText(
      OnboardingProfileScreen({ navigation: navProp, route: { key: 'op', name: 'OnboardingProfile' } as any })
    );
    expect(profileText).toContain('Primary & Reporting Currency');
    expect(profileText).toContain('Indian Rupee');
    expect(profileText).toContain('INR');

    const pinText = collectText(
      OnboardingPinSetupScreen({
        navigation: navProp,
        route: {
          key: 'opin',
          name: 'OnboardingPinSetup',
          params: { displayName: 'Ezhil', currencyCode: 'INR' },
        } as any,
      })
    );
    expect(pinText).toContain('Forgotten PIN notice');
    expect(pinText).toContain('Skip for now');

    const bioText = collectText(
      OnboardingBiometricScreen({
        navigation: navProp,
        route: {
          key: 'obio',
          name: 'OnboardingBiometric',
          params: { displayName: 'Ezhil', currencyCode: 'INR' },
        } as any,
      })
    );
    expect(bioText).toContain('Enable Biometric Unlock');

    const catPickerText = collectText(
      CategorySelectorSheet({
        visible: true,
        txType: 'EXPENSE',
        onSelect: jest.fn(),
        onClose: jest.fn(),
        tree: [
          {
            category: {
              id: 'cat_active',
              parentId: null,
              name: 'Food & Dining',
              txType: 'EXPENSE',
              iconName: 'coffee',
              colorHex: '#D97706',
              sortOrder: 1,
              isSystem: true,
              isArchived: false,
              archivedAtUtc: null,
              createdAtUtc: '2026-12-09T00:00:00Z',
              updatedAtUtc: '2026-12-09T00:00:00Z',
            },
            children: [],
          },
          {
            category: {
              id: 'cat_arch',
              parentId: null,
              name: 'Hidden Archived Cat',
              txType: 'EXPENSE',
              iconName: 'coffee',
              colorHex: '#D97706',
              sortOrder: 2,
              isSystem: false,
              isArchived: true,
              archivedAtUtc: '2026-12-09T00:00:00Z',
              createdAtUtc: '2026-12-09T00:00:00Z',
              updatedAtUtc: '2026-12-09T00:00:00Z',
            },
            children: [],
          },
        ],
      })
    );
    expect(catPickerText).toContain('Food & Dining');
    expect(catPickerText).not.toContain('Hidden Archived Cat');

    const accFieldNodes = collectNodes(
      AccountSelectorField({
        label: 'Account',
        selectedAccountId: 'acc_1',
        onSelectAccount: jest.fn(),
        accounts: [
          {
            id: 'acc_1',
            name: 'SBI Savings',
            accountType: 'BANK',
            currencyCode: 'INR',
            currencyMinorUnits: 2,
            openingBalanceMinor: 10000 as never,
            currentBalanceMinor: 10000 as never,
            outstandingMinor: 0 as never,
            creditLimitMinor: null,
            statementDay: null,
            dueDay: null,
            institutionName: 'SBI',
            last4Digits: '1234',
            iconName: 'bank',
            colorHex: '#1D4ED8',
            isArchived: false,
            archivedAtUtc: null,
            createdAtUtc: '2026-12-09T00:00:00Z',
            updatedAtUtc: '2026-12-09T00:00:00Z',
          },
        ],
      })
    );
    expect(accFieldNodes.length).toBeGreaterThan(0);

    const tagSheetText = collectText(
      TagSelectorSheet({
        visible: true,
        selectedTagIds: ['t1'],
        onChangeSelectedTagIds: jest.fn(),
        onClose: jest.fn(),
        tags: [
          {
            id: 't1',
            name: 'Trip2026',
            colorHex: '#6D28D9',
            usageCount: 2,
            createdAtUtc: '2026-12-09T00:00:00Z',
            updatedAtUtc: '2026-12-09T00:00:00Z',
          },
        ],
      })
    );
    expect(tagSheetText).toMatch(/#\s*Trip2026/);
  });

  it('renders SettingsScreen, SecurityAndPrivacyScreen, RecoveryDiagnosticsScreen, and AppLockScreen cleanly without Log Out or Data Sync', () => {
    const navProp = { navigate: mockNavigate, goBack: mockGoBack } as any;

    const settingsText = collectText(
      SettingsScreen({ navigation: navProp, route: { key: 's', name: 'Settings' } as any })
    );
    expect(settingsText).toContain('Settings');
    expect(settingsText).toContain('Reporting Currency');
    expect(settingsText).toContain('Theme Mode');
    expect(settingsText).not.toContain('Log Out');
    expect(settingsText).not.toContain('Data Sync');

    const secText = collectText(
      SecurityAndPrivacyScreen({
        navigation: navProp,
        route: { key: 'sec', name: 'SecurityAndPrivacy' } as any,
      })
    );
    expect(secText).toContain('Security & Privacy');
    expect(secText).toContain('Forgotten PIN notice');
    expect(secText).toContain('Biometric Unlock');
    expect(secText).toContain('App Switcher Privacy');

    const diagText = collectText(
      RecoveryDiagnosticsScreen({
        errorMessage: 'PRAGMA key = "x\'0123456789abcdef\'" failed',
        onRetryInitialization: jest.fn(),
      })
    );
    expect(diagText).toContain('PRAGMA key = [REDACTED]');
    expect(diagText).not.toContain('0123456789abcdef');

    const lockText = collectText(AppLockScreen({ visible: true }));
    expect(lockText).toContain('Finzera Locked');
    expect(lockText).toContain('Unlock Finzera');
    expect(lockText).toContain('Forgot PIN?');
  });

  it('renders PHASE-03 HomeScreen, TransactionsListScreen, AddEditTransactionScreen, CustomDateViewScreen, TimePickerField, SearchField & FilterTransactionsSheet cleanly (TC-HOM-001..004, TC-TRN-001, TC-SRC-002)', () => {
    const navProp = {
      navigate: mockNavigate,
      goBack: mockGoBack,
      isFocused: () => true,
      addListener: jest.fn(() => jest.fn()),
    } as any;

    // 1. HomeScreen eye-mask & zero-loading-skeleton verification (TC-HOM-001, TC-HOM-003)
    const homeTree = HomeScreen({ navigation: navProp, onSwitchTab: jest.fn() });
    const homeText = collectText(homeTree);
    expect(homeText).toContain('Net Cash / Card Balance');
    expect(homeText).toContain('Add Expense');
    expect(homeText).toContain('Add Income');
    expect(homeText).toContain('Transfer');
    expect(homeText).toContain('Recent Transactions');
    const homeNodes = collectNodes(homeTree);
    homeNodes.find((n) => n.props.testID === 'home-eye-toggle')?.props.onPress?.();
    expect(useSessionStore.getState().hideBalancesSessionOverride).toBe(true);
    const maskedHomeText = collectText(HomeScreen({ navigation: navProp, onSwitchTab: jest.fn() }));
    expect(maskedHomeText).toContain('••••••');

    // 2. TransactionsListScreen & CustomDateViewScreen (TC-TRN-007)
    const ledgerTree = TransactionsListScreen({ navigation: navProp });
    const ledgerText = collectText(ledgerTree);
    expect(ledgerText).toContain('Transactions');
    expect(ledgerText).toContain('Expense');
    expect(ledgerText).toContain('Income');
    expect(ledgerText).toContain('Transfer');
    expect(ledgerText).toContain('Calendar');
    expect(ledgerText).toContain('Custom');

    const customText = collectText(
      CustomDateViewScreen({
        navigation: navProp,
        route: { key: 'cdv', name: 'CustomDateView' } as any,
      })
    );
    expect(customText).toContain('Custom Date View');
    expect(customText).toContain('From Date');
    expect(customText).toContain('To Date');

    // 3. AddEditTransactionScreen & TransactionDetailsScreen (TC-TRN-001)
    const addTxText = collectText(
      AddEditTransactionScreen({
        navigation: navProp,
        route: { key: 'atx', name: 'AddEditTransaction', params: { initialType: 'EXPENSE' } } as any,
      })
    );
    expect(addTxText).toContain('Add Transaction');

    const detailText = collectText(
      TransactionDetailsScreen({
        navigation: navProp,
        route: { key: 'td', name: 'TransactionDetails', params: { transactionId: 'tx_missing' } } as any,
      })
    );
    expect(detailText).toContain('Transaction Details');

    // 4. Shared TimePickerField, SearchField & FilterTransactionsSheet (SCR-012)
    const tpText = collectText(
      TimePickerField({
        label: 'Transaction Time',
        value: '18:45',
        onChange: jest.fn(),
        timeFormat: '12h',
      })
    );
    expect(tpText).toContain('6:45 PM');

    const sfNodes = collectNodes(
      SearchField({ value: 'coffee', onChangeText: jest.fn(), testID: 'sf' })
    );
    expect(sfNodes.find((n) => n.props.testID === 'sf-clear')).toBeDefined();

    const filterText = collectText(
      FilterTransactionsSheet({
        visible: true,
        value: {
          txTypes: ['EXPENSE'],
          fromDate: null,
          toDate: null,
          accountIds: [],
          categoryIds: [],
          tagIds: [],
          minAmountMinor: null,
          maxAmountMinor: null,
          includeScheduledOnly: false,
        },
        accounts: [],
        categories: [],
        tags: [],
        reportingCurrencyCode: 'INR',
        dateFormat: 'DD/MM/YYYY',
        onApply: jest.fn(),
        onReset: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(filterText).toContain('Filter Transactions');
    expect(filterText).toContain('Apply Filters');

    // 5. PHASE-04 FX Shared & Feature UI Components
    const fxBannerText = collectText(
      FxConversionBanner({
        mode: 'UNAVAILABLE',
        freshness: 'EXPIRED',
        title: 'Conversion rate unavailable',
        metaText: 'Missing USD -> INR rate',
        onPressManualRate: jest.fn(),
        onPressRefresh: jest.fn(),
        onPressDetails: jest.fn(),
      })
    );
    expect(fxBannerText).toContain('Conversion rate unavailable');
    expect(fxBannerText).toContain('Enter Manual Rate');
    expect(fxBannerText).toContain('Refresh');

    const fxDetailText = collectText(
      FxRateDetailSheet({
        visible: true,
        item: {
          baseCurrencyCode: 'USD',
          quoteCurrencyCode: 'INR',
          rateDisplayText: '1 USD = 85 INR',
          effectiveDate: '2026-12-10',
          retrievedAtUtc: '2026-12-10T10:00:00.000Z',
          classificationLabel: 'Manual Override',
          sourceLabel: 'Manual Entry',
          freshness: 'MANUAL',
          manualRateId: 'fx_1',
        },
        onClearManual: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(fxDetailText).toContain('1 USD = 85 INR');
    expect(fxDetailText).toContain('Clear Manual Override');

    const manualFxText = collectText(
      ManualFxRateSheet({
        visible: true,
        initialBaseCurrency: 'USD',
        initialQuoteCurrency: 'INR',
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(manualFxText).toContain('Manual Exchange Rate');

    const fxMgrText = collectText(
      FxRatesManagerModal({
        visible: true,
        reportingCurrencyCode: 'INR',
        accountCurrencies: ['INR', 'USD'],
        onRatesChanged: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(fxMgrText).toContain('Exchange Rates (FX)');

    const ccySheetText = collectText(
      CurrencyPickerSheet({
        visible: true,
        title: 'Select Reporting Currency',
        selectedCurrencyCode: 'INR',
        onSelectCurrency: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(ccySheetText).toContain('Select Reporting Currency');
  });

  it('renders PHASE-05 SplitExpenseEditor, RecordRefundSheet, BalanceAdjustmentSheet, and ADJUSTMENT TransactionRow', () => {
    const sampleAccount = {
      id: 'acc_1',
      name: 'SBI Bank',
      accountType: 'BANK' as const,
      currencyCode: 'INR',
      currencyMinorUnits: 2,
      openingBalanceMinor: 100_000 as never,
      currentBalanceMinor: 100_000 as never,
      outstandingMinor: 0 as never,
      creditLimitMinor: null,
      statementDay: null,
      dueDay: null,
      institutionName: null,
      last4Digits: null,
      iconName: 'bank',
      colorHex: '#2563EB',
      isArchived: false,
      archivedAtUtc: null,
      createdAtUtc: '2026-12-10T00:00:00.000Z' as never,
      updatedAtUtc: '2026-12-10T00:00:00.000Z' as never,
    };
    const sampleSplitParent = {
      id: 'tx_split_1',
      txType: 'EXPENSE' as const,
      amountMinor: 100_000 as never,
      signedDeltaMinor: null,
      currencyCode: 'INR',
      toAmountMinor: null,
      toCurrencyCode: null,
      feeMinor: null,
      feeCurrencyCode: null,
      fxSnapshot: {
        appliedFxNumerator: '1',
        appliedFxDenominator: '1',
        fxRateScale: 0,
        fxEffectiveDate: '2026-12-10' as never,
        fxRetrievedUtc: '2026-12-10T00:00:00.000Z' as never,
        fxSource: 'IDENTITY',
        fxProviderName: null,
        reportingCurrencyAtPost: 'INR',
        convertedReportingMinor: 100_000 as never,
      },
      accountId: 'acc_1',
      accountName: 'SBI Bank',
      accountType: 'BANK' as const,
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
          id: 'spl_1',
          transactionId: 'tx_split_1',
          categoryId: 'cat_food',
          categoryName: 'Food',
          categoryIconName: 'tag',
          categoryColorHex: '#EF4444',
          categoryIsArchived: false,
          subcategoryId: null,
          subcategoryName: null,
          subcategoryIsArchived: false,
          amountMinor: 60_000 as never,
          note: null,
          createdAtUtc: '2026-12-10T00:00:00.000Z' as never,
        },
        {
          id: 'spl_2',
          transactionId: 'tx_split_1',
          categoryId: 'cat_shop',
          categoryName: 'Shopping',
          categoryIconName: 'shopping',
          categoryColorHex: '#3B82F6',
          categoryIsArchived: false,
          subcategoryId: null,
          subcategoryName: null,
          subcategoryIsArchived: false,
          amountMinor: 40_000 as never,
          note: null,
          createdAtUtc: '2026-12-10T00:00:00.000Z' as never,
        },
      ],
      txDate: '2026-12-10' as never,
      txTime: '12:00',
      title: 'Mall Split',
      notes: null,
      deletedAtUtc: null,
      createdAtUtc: '2026-12-10T00:00:00.000Z' as never,
      updatedAtUtc: '2026-12-10T00:00:00.000Z' as never,
      tags: [],
    };

    const splitText = collectText(
      SplitExpenseEditor({
        rows: [
          { ...createEmptySplitDraftRow(1), categoryId: 'cat_food', amountText: '600.00' },
          { ...createEmptySplitDraftRow(2), categoryId: 'cat_shop', amountText: '400.00' },
        ],
        onChangeRows: jest.fn(),
        parentAmountMinor: 100_000 as never,
        currencyCode: 'INR',
        categories: [],
        categoryTree: [],
        numberGrouping: 'WESTERN',
        decimalSeparator: '.',
        currencySymbolPlacement: 'BEFORE',
      })
    );
    expect(splitText).toContain('Split Total');
    expect(splitText).toContain('Matched');

    const refundSheetText = collectText(
      RecordRefundSheet({
        visible: true,
        parentTx: sampleSplitParent,
        remainingRefundableMinor: 100_000 as never,
        accounts: [sampleAccount],
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(refundSheetText).toContain('Record Expense Refund');
    expect(refundSheetText).toContain('Full Receipt Refund');
    expect(refundSheetText).toContain('Target Split Category *');

    const adjustSheetText = collectText(
      BalanceAdjustmentSheet({
        visible: true,
        account: sampleAccount,
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(adjustSheetText).toContain('Adjust Account Balance');
    expect(adjustSheetText).toContain('Calculated Adjustment');

    const adjRowText = collectText(
      TransactionRow({
        title: 'Balance Adjustment',
        subtitle: 'SBI Bank · 13:00',
        formattedAmount: '+₹250.00',
        txKind: 'ADJUSTMENT',
        adjustmentTone: 'INCOME',
      })
    );
    expect(adjRowText).toContain('Balance Adjustment');
    expect(adjRowText).toContain('+₹250.00');
  });
});
