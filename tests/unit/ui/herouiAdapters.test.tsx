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
  AmountInput,
  AppButton,
  AppInput,
  AppSwitch,
  CurrencyPickerSheet,
  EmptyState,
  FilterChipGroup,
  FloatingActionButton,
  FxConversionBanner,
  FxRateDetailSheet,
  IconButton,
  ListCard,
  LoadingScreen,
  MetricCard,
  ReportChartCard,
  SearchField,
  SectionHeader,
  SegmentedControl,
  SelectDropdown,
  SettingsRow,
  StateBanner,
  StatusPill,
  TimePickerField,
  TransactionRow,
  UndoSnackbar,
  resolveToneColors,
} from '@shared/components';
import { FinzeraDarkTokens, FinzeraLightTokens } from '@theme/theme';
import { buildHeroUIThemeAdapter } from '@theme/herouiAdapter';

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

describe('Phase 04 HeroUI Native Advanced Component Adapters', () => {
  it('polishes AmountInput currency pill with herouiAdapter.accentText and keeps minor-unit rules', () => {
    const onChangeText = jest.fn();
    const tree = AmountInput({
      label: 'Amount',
      value: '12.5',
      onChangeText,
      currencyCode: 'INR',
      testID: 'amt-input',
    });
    const box = tree.props.children[1];
    const pill = box.props.children[0];
    const pillText = pill.props.children;
    const input = box.props.children[1];
    expect(pillText.props.style.color).toBe(buildHeroUIThemeAdapter(FinzeraLightTokens).accentText);
    input.props.onChangeText('123.45');
    expect(onChangeText).toHaveBeenCalledWith('123.45');
    input.props.onChangeText('123.456');
    expect(onChangeText).toHaveBeenCalledTimes(1);
    input.props.onChangeText('12.3.4');
    expect(onChangeText).toHaveBeenCalledTimes(1);
  });

  it('migrates CurrencyPickerSheet option rows to HeroUI ListGroup inside BottomSheetModal', () => {
    const onSelectCurrency = jest.fn();
    const onClose = jest.fn();
    const tree = CurrencyPickerSheet({
      visible: true,
      selectedCurrencyCode: 'INR',
      onSelectCurrency,
      onClose,
      testID: 'ccy-sheet',
    });
    expect(tree.props.visible).toBe(true);
    expect(tree.props.testID).toBe('ccy-sheet');
    const body = tree.props.children;
    const listGroup = body.props.children[1];
    expect(listGroup.type.displayName).toBe('HeroUIListGroup');
    expect(listGroup.props.variant).toBe('transparent');
    const items = listGroup.props.children as React.ReactElement<{
      accessibilityRole: string;
      accessibilityState: { selected: boolean };
      onPress: () => void;
      testID?: string;
    }>[];
    const inrItem = items.find((item) => item.props.testID === 'ccy-sheet-item-INR');
    const usdItem = items.find((item) => item.props.testID === 'ccy-sheet-item-USD');
    expect(inrItem?.props.accessibilityRole).toBe('radio');
    expect(inrItem?.props.accessibilityState).toEqual({ selected: true });
    expect(usdItem?.props.accessibilityState).toEqual({ selected: false });
    usdItem?.props.onPress();
    expect(onSelectCurrency).toHaveBeenCalledWith('USD');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('migrates StateBanner to HeroUI Alert preserving status mapping and a11y semantics', () => {
    const onAction = jest.fn();
    const err = StateBanner({
      kind: 'error',
      title: 'Sync failed',
      description: 'Retry later',
      actionLabel: 'Retry',
      onAction,
      testID: 'err-banner',
    });
    expect(err.type.displayName).toBe('HeroUIAlert');
    expect(err.props.status).toBe('danger');
    expect(err.props.accessibilityRole).toBe('alert');
    expect(err.props.accessibilityLiveRegion).toBe('polite');
    expect(err.props.testID).toBe('err-banner');

    const ok = StateBanner({ kind: 'offline', title: 'Local only' });
    expect(ok.props.status).toBe('success');
    expect(ok.props.accessibilityRole).toBe('text');
    expect(ok.props.accessibilityLiveRegion).toBe('polite');

    const info = StateBanner({ kind: 'info', title: 'FYI' });
    expect(info.props.status).toBe('accent');

    const warn = StateBanner({ kind: 'warning', title: 'Heads up' });
    expect(warn.props.status).toBe('warning');

    const disabled = StateBanner({ kind: 'disabled', title: 'Locked' });
    expect(disabled.props.status).toBe('default');
  });

  it('migrates EmptyState and ReportChartCard containers to HeroUI Card', () => {
    const empty = EmptyState({
      title: 'No entries',
      description: 'Add your first transaction.',
      actionLabel: 'Add',
      onAction: jest.fn(),
      testID: 'empty-card',
    });
    expect(empty.type.displayName).toBe('HeroUICard');
    expect(empty.props.variant).toBe('default');
    expect(empty.props.testID).toBe('empty-card');

    const chart = ReportChartCard({
      title: 'Spending Trend',
      subtitle: 'Last 30 days',
      children: 'chart-body',
      testID: 'chart-card',
    });
    expect(chart.type.displayName).toBe('HeroUICard');
    expect(chart.props.variant).toBe('default');
    expect(chart.props.testID).toBe('chart-card');
  });

  it('migrates FloatingActionButton to HeroUI Button with isIconOnly, scale feedback, and safe-area offset', () => {
    const onPress = jest.fn();
    const fab = FloatingActionButton({
      onPress,
      accessibilityLabel: 'New Entry',
      testID: 'home-fab',
    });
    expect(fab.type.displayName).toBe('HeroUIButton');
    expect(fab.props.isIconOnly).toBe(true);
    expect(fab.props.variant).toBe('primary');
    expect(fab.props.feedbackVariant).toBe('scale');
    expect(fab.props.isDisabled).toBe(false);
    expect(fab.props.accessibilityRole).toBe('button');
    expect(fab.props.accessibilityLabel).toBe('New Entry');
    expect(fab.props.accessibilityState).toEqual({ disabled: false });
    expect(fab.props.style[2].backgroundColor).toBe(
      buildHeroUIThemeAdapter(FinzeraLightTokens).accent
    );
    expect(fab.props.style[2].bottom).toBe(36); // 20 default + 16 mocked safe inset
    fab.props.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);

    const disabledFab = FloatingActionButton({ onPress, disabled: true });
    expect(disabledFab.props.isDisabled).toBe(true);
    expect(disabledFab.props.accessibilityState).toEqual({ disabled: true });
    expect(disabledFab.props.style[2].backgroundColor).toBe(FinzeraLightTokens.colors.disabledBg);
    expect(buildHeroUIThemeAdapter(FinzeraDarkTokens).accent).toBe('#7C3AED');
  });

  it('migrates SectionHeader action control to HeroUI LinkButton with accentText', () => {
    const onAction = jest.fn();
    const header = SectionHeader({
      title: 'Recent Activity',
      subtitle: 'This week',
      actionLabel: 'See all',
      onAction,
      testID: 'recent-hdr',
    });
    const linkBtn = header.props.children[2];
    expect(linkBtn.type.displayName).toBe('HeroUILinkButton');
    expect(linkBtn.props.accessibilityRole).toBe('button');
    expect(linkBtn.props.accessibilityLabel).toBe('See all');
    expect(linkBtn.props.style[1].minHeight).toBe(FinzeraLightTokens.minTouchTargetDp);
    const label = linkBtn.props.children;
    expect(label.type.displayName).toBe('HeroUILinkButtonLabel');
    expect(label.props.style.color).toBe(buildHeroUIThemeAdapter(FinzeraLightTokens).accentText);
    linkBtn.props.onPress();
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 05 HeroUI Native Composition Adapters', () => {
  it('composes UndoSnackbar with Surface and LinkButton without ToastProvider', () => {
    expect(
      UndoSnackbar({
        visible: false,
        message: 'Deleted',
        onUndo: jest.fn(),
        onDismiss: jest.fn(),
      })
    ).toBeNull();

    const onUndo = jest.fn();
    const snack = UndoSnackbar({
      visible: true,
      message: 'Category deleted',
      actionLabel: 'Undo Delete',
      onUndo,
      onDismiss: jest.fn(),
      testID: 'undo-bar',
    });
    expect(snack).not.toBeNull();
    expect(snack!.type.displayName).toBe('HeroUISurface');
    expect(snack!.props.variant).toBe('secondary');
    expect(snack!.props.background).toBeNull();
    expect(snack!.props.accessibilityLiveRegion).toBe('polite');
    expect(snack!.props.testID).toBe('undo-bar');

    const linkBtn = snack!.props.children[1];
    expect(linkBtn.type.displayName).toBe('HeroUILinkButton');
    expect(linkBtn.props.accessibilityRole).toBe('button');
    expect(linkBtn.props.accessibilityLabel).toBe('Undo Delete');
    expect(linkBtn.props.children.type.displayName).toBe('HeroUILinkButtonLabel');
    expect(linkBtn.props.children.props.style.color).toBe(
      buildHeroUIThemeAdapter(FinzeraLightTokens).accentText
    );
    linkBtn.props.onPress();
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('composes FxRateDetailSheet inner card with Surface inside custom BottomSheetModal', () => {
    const onOverrideManual = jest.fn();
    const sheet = FxRateDetailSheet({
      visible: true,
      item: {
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'INR',
        rateDisplayText: '90',
        effectiveDate: '2026-12-31',
        retrievedAtUtc: '2026-12-31T10:00:00.000Z',
        classificationLabel: 'Mid-market',
        sourceLabel: 'Frankfurter',
        freshness: 'FRESH',
        isReadOnlySnapshot: false,
      },
      onClose: jest.fn(),
      onOverrideManual,
      testID: 'fx-sheet',
    });
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.testID).toBe('fx-sheet');
    expect(sheet.props.footer).toBeDefined();
    const body = sheet.props.children;
    const card = body.props.children[1];
    expect(card.type.displayName).toBe('HeroUISurface');
    expect(card.props.variant).toBe('tertiary');
    expect(card.props.background).toBeNull();

    const readOnlySheet = FxRateDetailSheet({
      visible: true,
      item: {
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'INR',
        rateDisplayText: '90',
        effectiveDate: '2026-12-31',
        retrievedAtUtc: null,
        classificationLabel: 'Snapshot',
        sourceLabel: 'Locked',
        freshness: 'FRESH',
        isReadOnlySnapshot: true,
      },
      onClose: jest.fn(),
      onOverrideManual,
    });
    expect(readOnlySheet.props.footer).toBeUndefined();
  });

  it('composes FxConversionBanner frame with Surface preserving freshness & callbacks', () => {
    const onPressRefresh = jest.fn();
    const banner = FxConversionBanner({
      mode: 'CONVERTED',
      title: 'USD to INR active',
      rateSummaryText: '1 USD = 90 INR',
      freshness: 'FRESH',
      onPressRefresh,
      testID: 'fx-banner',
    });
    expect(banner.type.displayName).toBe('HeroUISurface');
    expect(banner.props.variant).toBe('default');
    expect(banner.props.background).toBeNull();
    expect(banner.props.testID).toBe('fx-banner');

    const warnBanner = FxConversionBanner({
      mode: 'UNAVAILABLE',
      title: 'Rate unavailable',
      freshness: 'EXPIRED',
    });
    expect(warnBanner.type.displayName).toBe('HeroUISurface');
    expect(warnBanner.props.style[1].borderColor).toBe(FinzeraLightTokens.colors.warning);
  });

  it('composes TimePickerField grid presets with HeroUI Chip inside custom BottomSheetModal', () => {
    const onChange = jest.fn();
    const tree = TimePickerField({
      label: 'Reminder Time',
      value: '09:30',
      onChange,
      timeFormat: '24h',
      testID: 'time-field',
    });
    expect(tree.props.testID).toBe('time-field');
    const row = tree.props.children[1];
    row.props.children[0].props.onPress();
    expect(onChange).toHaveBeenCalledWith('09:15');

    row.props.children[2].props.onPress();
    expect(onChange).toHaveBeenCalledWith('09:45');

    const sheet = tree.props.children[2];
    const sheetBody = sheet.props.children;
    const hourGrid = sheetBody.props.children[0].props.children[1];
    const hourChips = hourGrid.props.children as {
      type: { displayName?: string };
      props: {
        variant: string;
        color: string;
        background: null;
        accessibilityState: { selected: boolean };
        onPress: () => void;
      };
    }[];
    expect(hourChips.length).toBe(24);
    expect(hourChips[9].type.displayName).toBe('HeroUIChip');
    expect(hourChips[9].props.variant).toBe('soft');
    expect(hourChips[9].props.color).toBe('accent');
    expect(hourChips[9].props.background).toBeNull();
    expect(hourChips[9].props.accessibilityState).toEqual({ selected: true });
    expect(hourChips[10].props.accessibilityState).toEqual({ selected: false });
    hourChips[14].props.onPress();
    expect(onChange).toHaveBeenCalledWith('14:30');

    const minGrid = sheetBody.props.children[1].props.children[1];
    const minChips = minGrid.props.children as {
      type: { displayName?: string };
      props: {
        variant: string;
        accessibilityState: { selected: boolean };
        onPress: () => void;
      };
    }[];
    expect(minChips.length).toBe(12);
    expect(minChips[6].type.displayName).toBe('HeroUIChip');
    expect(minChips[6].props.accessibilityState).toEqual({ selected: true });
  });

  it('composes interactive TransactionRow with PressableFeedback and preserves non-pressable View', () => {
    const onPress = jest.fn();
    const interactive = TransactionRow({
      title: 'Groceries',
      subtitle: 'SBI Savings · Today',
      formattedAmount: '-₹450',
      convertedSubtitle: '≈ -$5',
      txKind: 'EXPENSE',
      onPress,
      testID: 'tx-row',
    });
    expect(interactive.type.displayName).toBe('HeroUIPressableFeedback');
    expect(interactive.props.accessibilityRole).toBe('button');
    expect(interactive.props.accessibilityLabel).toBe('Groceries, -₹450');
    expect(interactive.props.children[0].type.displayName).toBe('HeroUIPressableFeedbackHighlight');
    interactive.props.onPress();
    expect(onPress).toHaveBeenCalledTimes(1);

    const staticRow = TransactionRow({
      title: 'Opening Balance',
      subtitle: 'HDFC · Today',
      formattedAmount: '+₹5,000',
      txKind: 'INCOME',
      testID: 'tx-static',
    });
    expect(staticRow.type.displayName).toBe('View');
  });
});
