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
    useId: () => ':finzera-debts-ui-test:',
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
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { AddContactSheet } from '@features/contacts/components/AddContactSheet';
import { ContactDetailsScreen } from '@features/contacts/screens/ContactDetailsScreen';
import { AddDebtSheet } from '@features/debts/components/AddDebtSheet';
import { RecordRepaymentSheet } from '@features/debts/components/RecordRepaymentSheet';
import { DebtDetailsScreen } from '@features/debts/screens/DebtDetailsScreen';
import { DebtsAndContactsScreen } from '@features/debts/screens/DebtsAndContactsScreen';

function collectText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (React.isValidElement(node)) {
    const el = node as React.ReactElement<any>;
    if (typeof el.type === 'function') {
      try {
        return collectText((el.type as (props: any) => React.ReactNode)(el.props));
      } catch {
        return '';
      }
    }
    return collectText(el.props?.children);
  }
  return '';
}

const navStub = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  addListener: () => jest.fn(),
} as any;

describe('TSK-0901..0903 UI: Contacts & Debts Screens & Sheets (SCR-026, SCR-027, SCR-028)', () => {
  it('renders DebtsAndContactsScreen, DebtDetailsScreen, ContactDetailsScreen, and Sheets cleanly', () => {
    const mainText = collectText(
      DebtsAndContactsScreen({
        navigation: navStub,
        route: { key: 'dc', name: 'DebtsAndContacts', params: undefined } as any,
      })
    );
    expect(mainText).toContain('Debts & Contacts');
    expect(mainText).toContain('Lending');
    expect(mainText).toContain('Borrowing');
    expect(mainText).toContain('Contacts');

    const debtDetailsText = collectText(
      DebtDetailsScreen({
        navigation: navStub,
        route: { key: 'dd', name: 'DebtDetails', params: { debtId: 'dbt_1' } } as any,
      })
    );
    expect(debtDetailsText).toContain('Debt Details');

    const contactDetailsText = collectText(
      ContactDetailsScreen({
        navigation: navStub,
        route: { key: 'cd', name: 'ContactDetails', params: { contactId: 'ctc_1' } } as any,
      })
    );
    expect(contactDetailsText).toContain('Contact Details');

    const contactSheetText = collectText(
      AddContactSheet({
        visible: true,
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(contactSheetText).toContain('New Contact');
    expect(contactSheetText).toContain('Full Name');

    const sampleAccount: AccountRecord = {
      id: 'acc_1',
      accountType: 'BANK',
      name: 'SBI',
      currencyCode: 'INR',
      currencyMinorUnits: 2,
      openingBalanceMinor: toMoneyMinorUnits(100_000),
      currentBalanceMinor: toMoneyMinorUnits(100_000),
      creditLimitMinor: null,
      outstandingMinor: toMoneyMinorUnits(0),
      statementDay: null,
      dueDay: null,
      institutionName: null,
      last4Digits: null,
      iconName: 'bank',
      colorHex: '#2563EB',
      isArchived: false,
      archivedAtUtc: null,
      createdAtUtc: '2026-04-01T00:00:00.000Z',
      updatedAtUtc: '2026-04-01T00:00:00.000Z',
    };

    const debtSheetText = collectText(
      AddDebtSheet({
        visible: true,
        contacts: [],
        accounts: [sampleAccount],
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(debtSheetText).toContain('Record Debt');
    expect(debtSheetText).toContain('I Lent Money');
    expect(debtSheetText).toContain('I Borrowed');

    const repaySheetText = collectText(
      RecordRepaymentSheet({
        visible: true,
        debt: {
          id: 'dbt_1',
          contactId: 'ctc_1',
          contactName: 'Priya',
          contactIsArchived: false,
          direction: 'LENDING',
          principalMinor: toMoneyMinorUnits(50_000),
          remainingMinor: toMoneyMinorUnits(30_000),
          currencyCode: 'INR',
          accountId: 'acc_1',
          accountName: 'SBI',
          accountType: 'BANK',
          accountIsArchived: false,
          principalTxId: 'tx_1',
          debtDate: '2026-04-01' as LocalDate,
          dueDate: null,
          status: 'PARTIALLY_REPAID',
          note: null,
          deletedAtUtc: null,
          createdAtUtc: '2026-04-01T00:00:00.000Z' as UtcIsoTimestamp,
          updatedAtUtc: '2026-04-01T00:00:00.000Z' as UtcIsoTimestamp,
        },
        accounts: [sampleAccount],
        onSaved: jest.fn(),
        onClose: jest.fn(),
      })
    );
    expect(repaySheetText).toContain('Record Repayment');
    expect(repaySheetText).toContain('Use Full Remaining Amount');
  });
});
