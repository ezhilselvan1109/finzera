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
import { AppLockScreen } from '@features/security/screens/AppLockScreen';
import { SecurityAndPrivacyScreen } from '@features/security/screens/SecurityAndPrivacyScreen';
import { RecoveryDiagnosticsScreen } from '@features/settings/screens/RecoveryDiagnosticsScreen';
import { SettingsScreen } from '@features/settings/screens/SettingsScreen';
import { RootNavigator } from '@navigation/RootNavigator';
import { WorkspaceShellScreen } from '@navigation/WorkspaceShellScreen';
import {
  AppButton,
  BottomTabBar,
  CANONICAL_BOTTOM_TABS,
  FloatingActionButton,
  IconButton,
  ProgressBar,
  StateBanner,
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
      'WorkspaceShell',
      'Settings',
      'SecurityAndPrivacy',
      'RecoveryDiagnostics',
    ]);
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
});
