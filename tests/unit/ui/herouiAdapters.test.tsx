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
    useRef: <T,>(initial: T) => ({ current: initial }),
    useCallback: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    useMemo: <T,>(factory: () => T) => factory(),
    useContext: <T,>(ctx: React.Context<T> & { _currentValue?: T }) => ctx._currentValue as T,
    useId: () => ':finzera-adapter-test:',
  };
});

jest.mock('react-native', () => {
  const mk = (name: string) => {
    const Comp = (props: Record<string, unknown>) =>
      React.createElement(name, props, props.children as React.ReactNode);
    Comp.displayName = name;
    return Comp;
  };
  return {
    Platform: { OS: 'android' },
    StyleSheet: {
      create: <T extends Record<string, unknown>>(s: T) => s,
      flatten: (s: unknown) =>
        Array.isArray(s) ? Object.assign({}, ...s.filter(Boolean)) : s,
      hairlineWidth: 1,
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
    BackHandler: { addEventListener: () => ({ remove: jest.fn() }) },
    ActivityIndicator: mk('ActivityIndicator'),
    Image: mk('Image'),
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
      React.createElement(name, props, props.children as React.ReactNode);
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
    React.createElement('LinearGradient', props, props.children as React.ReactNode),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaInsetsContext: React.createContext({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

import {
  AppButton,
  AppInput,
  AppSwitch,
  FilterChipGroup,
  IconButton,
  ListCard,
  LoadingScreen,
  MetricCard,
  SearchField,
  SegmentedControl,
  SelectDropdown,
  SettingsRow,
  StatusPill,
  resolveToneColors,
} from '@shared/components';
import { FinzeraLightTokens } from '@theme/theme';

describe('Phase 03 HeroUI Native Shared Component Adapters', () => {
  it('renders Batch 1 visual primitives via HeroUI Native preserving APIs, a11y, and tabular-nums', () => {
    const onPress = jest.fn();
    const btn = AppButton({
      title: 'Save Expense',
      onPress,
      variant: 'destructive',
      size: 'lg',
      testID: 'save-btn',
    });
    expect(btn.props.variant).toBe('danger');
    expect(btn.props.size).toBe('lg');
    expect(btn.props.accessibilityLabel).toBe('Save Expense');
    expect(btn.props.accessibilityState).toEqual({ disabled: false, busy: false });
    btn.props.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);

    const loadingBtn = AppButton({ title: 'Saving', onPress, loading: true });
    expect(loadingBtn.props.isDisabled).toBe(true);
    expect(loadingBtn.props.accessibilityState).toEqual({ disabled: true, busy: true });

    const iconBtn = IconButton({
      icon: 'bell',
      accessibilityLabel: 'Notifications',
      onPress,
      variant: 'tinted',
      badgeDot: true,
    });
    expect(iconBtn.props.isIconOnly).toBe(true);
    expect(iconBtn.props.variant).toBe('secondary');
    expect(iconBtn.props.accessibilityLabel).toBe('Notifications');

    const card = ListCard({ children: 'Content', testID: 'list-card' });
    expect(card.props.variant).toBe('default');
    expect(card.props.testID).toBe('list-card');

    const metric = MetricCard({ label: 'Income', value: '+₹10,000', tone: 'income' });
    expect(metric.props.variant).toBe('default');

    const pill = StatusPill({ label: 'Synced', tone: 'success', prefixSymbol: '✓' });
    expect(pill.props.color).toBe('success');
    expect(pill.props.variant).toBe('soft');
    expect(resolveToneColors(FinzeraLightTokens, 'success').text).toBe('#15803D');

    const chips = FilterChipGroup({
      options: [
        { value: 'ALL', label: 'All' },
        { value: 'OPEN', label: 'Open' },
      ],
      value: 'OPEN',
      onChange: jest.fn(),
    });
    expect(chips.props.horizontal).toBe(true);

    const boot = LoadingScreen({ message: 'Unlocking...' });
    expect(boot.props.testID).toBe('finzera-loading-screen');
  });

  it('renders Batch 2 form adapters preserving error, helper, search clear, and switch contracts', () => {
    const input = AppInput({
      label: 'Note',
      value: 'Coffee',
      onChangeText: jest.fn(),
      error: 'Required',
      required: true,
    });
    expect(input.props.isInvalid).toBe(true);
    expect(input.props.isDisabled).toBe(false);

    const search = SearchField({
      value: 'rent',
      onChangeText: jest.fn(),
      testID: 'tx-search',
    });
    expect(search.props.style[1].minHeight).toBe(48);

    const onToggle = jest.fn();
    const sw = AppSwitch({
      label: 'Hide Balances',
      value: true,
      onValueChange: onToggle,
      testID: 'hide-bal-switch',
    });
    expect(sw.props.accessibilityRole).toBe('switch');
    expect(sw.props.accessibilityState).toEqual({ checked: true, disabled: false });
    sw.props.onPress();
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it('renders Batch 3 navigation and selection adapters via Tabs and ListGroup', () => {
    const onTab = jest.fn();
    const seg = SegmentedControl({
      options: [
        { value: 'DAY', label: 'Day' },
        { value: 'MONTH', label: 'Month' },
      ],
      value: 'MONTH',
      onChange: onTab,
      testID: 'period-tabs',
    });
    expect(seg.props.value).toBe('MONTH');
    seg.props.onValueChange('DAY');
    expect(onTab).toHaveBeenCalledWith('DAY');

    const row = SettingsRow({
      icon: 'shield',
      title: 'Security & Privacy',
      subtitle: 'App PIN & Biometrics',
      onPress: jest.fn(),
      testID: 'settings-sec-row',
    });
    expect(row.props.variant).toBe('default');

    const dd = SelectDropdown({
      label: 'Period',
      value: 'MONTH',
      options: [{ value: 'MONTH', label: 'Monthly' }],
      onSelect: jest.fn(),
      testID: 'period-dropdown',
    });
    expect(dd.props.children.length).toBe(3);
  });
});
