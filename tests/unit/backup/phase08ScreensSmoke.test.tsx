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
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-print', () => ({
  printToFileAsync: jest.fn(async () => ({ uri: 'file:///cache/mock.pdf' })),
}));

import React from 'react';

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
    useCallback: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
    useMemo: <T,>(factory: () => T) => factory(),
    useContext: <T,>(context: React.Context<T> & { _currentValue?: T }) =>
      context._currentValue as T,
    useSyncExternalStore: <T,>(_sub: () => () => void, getSnapshot: () => T) => getSnapshot(),
    useDebugValue: () => undefined,
    useId: () => ':phase08-test:',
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
    Keyboard: { metrics: () => undefined, addListener: () => ({ remove: jest.fn() }), dismiss: jest.fn() },
    BackHandler: { addEventListener: () => ({ remove: jest.fn() }), exitApp: jest.fn() },
    AccessibilityInfo: { announceForAccessibility: jest.fn() },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: jest.fn() }) },
    NativeModules: {},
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
    Rect: mk('Rect'),
    Path: mk('Path'),
    Line: mk('Line'),
    Polyline: mk('Polyline'),
    G: mk('G'),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const insets = { top: 24, right: 0, bottom: 16, left: 0 };
  return {
    SafeAreaInsetsContext: ReactActual.createContext(insets),
    useSafeAreaInsets: () => insets,
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: (props: Record<string, unknown>) =>
    React.createElement('LinearGradient', props, props?.children as React.ReactNode),
}));

jest.mock('@app/container', () => ({
  getAppContainer: () => ({
    schemaVersion: 3,
    sqlCipherVersion: '4.7.0',
    securityUseCases: {
      listRecentSecurityEvents: jest.fn().mockResolvedValue([]),
    },
    ledger: {
      accountUseCases: {
        listAccounts: jest.fn().mockResolvedValue([]),
      },
      guidedImportUseCase: {
        listImportHistory: jest.fn().mockResolvedValue([]),
      },
    },
    platform: {
      diagnosticsUseCase: {
        runDiagnostics: jest.fn().mockResolvedValue({ overallHealthy: true }),
      },
      backupUseCases: {
        getBackupOverview: jest.fn().mockResolvedValue({
          hasPassphrase: false,
          recoveryKey: null,
          schedule: {
            autoBackupEnabled: false,
            frequency: 'OFF',
            wifiOnly: true,
            includeAttachments: true,
            preferredWindowLabel: 'Preferred Window (Best-Effort)',
          },
          driveStatus: { connected: false, connectedAtUtc: null, playServicesAvailable: true },
          history: [],
        }),
      },
    },
  }),
}));

import { ThemeProvider } from '@theme/theme';
import { DataManagementScreen } from '@features/backup/screens/DataManagementScreen';
import { BackupRestoreScreen } from '@features/backup/screens/BackupRestoreScreen';
import { RestoreScreen } from '@features/backup/screens/RestoreScreen';
import { ImportExportScreen } from '@features/backup/screens/ImportExportScreen';
import { SecurityActivityLogScreen } from '@features/security/screens/SecurityActivityLogScreen';
import { HelpAndAboutScreen } from '@features/settings/screens/HelpAndAboutScreen';
import { RecoveryDiagnosticsScreen } from '@features/settings/screens/RecoveryDiagnosticsScreen';

function renderTree(node: React.ReactElement): React.ReactNode {
  if (!node || typeof node !== 'object') return node;
  if (typeof node.type === 'function') {
    const rendered = (node.type as (p: Record<string, unknown>) => React.ReactElement)(
      node.props as Record<string, unknown>
    );
    return renderTree(rendered);
  }
  const props = node.props as { children?: React.ReactNode };
  if (props?.children) {
    React.Children.forEach(props.children, (child) => {
      if (React.isValidElement(child)) {
        renderTree(child);
      }
    });
  }
  return node;
}

describe('PHASE-08 UI Screens Render Smoke (SCR-037..SCR-045)', () => {
  const nav = {
    navigate: jest.fn(),
    goBack: jest.fn(),
    reset: jest.fn(),
  } as never;

  it('renders DataManagementScreen, BackupRestoreScreen, RestoreScreen, ImportExportScreen, HelpAndAboutScreen, SecurityActivityLogScreen, and RecoveryDiagnosticsScreen cleanly without throwing', () => {
    const wrap = (el: React.ReactElement) =>
      renderTree(React.createElement(ThemeProvider, { initialMode: 'light', children: el }));

    expect(() =>
      wrap(React.createElement(DataManagementScreen, { navigation: nav, route: { params: undefined } as never }))
    ).not.toThrow();

    expect(() =>
      wrap(React.createElement(BackupRestoreScreen, { navigation: nav, route: { params: {} } as never }))
    ).not.toThrow();

    expect(() =>
      wrap(React.createElement(RestoreScreen, { navigation: nav, route: { params: {} } as never }))
    ).not.toThrow();

    expect(() =>
      wrap(React.createElement(ImportExportScreen, { navigation: nav, route: { params: {} } as never }))
    ).not.toThrow();

    expect(() =>
      wrap(React.createElement(HelpAndAboutScreen, { navigation: nav, route: { params: undefined } as never }))
    ).not.toThrow();

    expect(() =>
      wrap(React.createElement(SecurityActivityLogScreen, { navigation: nav, route: { params: undefined } as never }))
    ).not.toThrow();

    expect(() =>
      wrap(
        React.createElement(RecoveryDiagnosticsScreen, {
          onBack: jest.fn(),
          onLaunchRestore: jest.fn(),
          onOpenSecurityLog: jest.fn(),
        })
      )
    ).not.toThrow();
  });
});
