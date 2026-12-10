import { useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { z } from 'zod';
import { getAppContainer } from '@app/container';
import { parseLocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import { FxRatesManagerModal } from '@features/fx/components/FxRatesManagerModal';
import {
  AppButton,
  AppIcon,
  AppInput,
  CurrencyPickerSheet,
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  SelectDropdown,
  SettingsRow,
  StateBanner,
} from '@shared/components';
import { getCurrencyCatalogItem } from '@shared/constants/currencies';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import {
  LocalDateFormatter,
  MoneyFormatter,
  type CurrencySymbolPlacement,
  type DateFormatOption,
  type DecimalSeparatorOption,
  type NumberGroupingOption,
  type TimeFormatOption,
} from '@shared/utils/uiFormatters';
import {
  useAppTheme,
  type AccentPresetKey,
  type FontScalePreset,
  type LayoutDensity,
  type ThemeMode,
} from '@theme/theme';

import { Pressable } from 'react-native';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

const ACCENT_OPTIONS: readonly { value: AccentPresetKey; label: string }[] = [
  { value: 'violet', label: 'Finzera Violet (Default)' },
  { value: 'indigo', label: 'Deep Indigo' },
  { value: 'royalPurple', label: 'Royal Purple' },
  { value: 'teal', label: 'Clean Teal' },
  { value: 'emerald', label: 'Emerald Green' },
];

const FIRST_DAY_OPTIONS = Array.from({ length: 28 }, (_, i) => ({
  value: String(i + 1),
  label: `Day ${i + 1}`,
}));

const profileFormSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name cannot be empty.')
    .max(40, 'Display name cannot exceed 40 characters.'),
});

export function SettingsScreen({ navigation }: Props) {
  const {
    mode,
    accentPreset,
    density,
    fontScale,
    tokens,
    applyAppearancePreferences,
  } = useAppTheme();

  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [saveError, setSaveError] = useState<string | null>(null);
  const [pickingCurrencyFor, setPickingCurrencyFor] = useState<'REPORTING' | 'DEFAULT_ACCOUNT' | null>(null);
  const [fxModalOpen, setFxModalOpen] = useState(false);

  const profileForm = useControlledForm(
    { displayName: regional.displayName },
    profileFormSchema
  );

  const handleSaveDisplayName = async () => {
    const validated = profileForm.validateAll();
    if (!validated) return;
    profileForm.setSubmitting(true);
    setSaveError(null);
    try {
      await getAppContainer().securityUseCases.updateRegionalPreferences({
        displayName: validated.displayName,
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save display name.');
    } finally {
      profileForm.setSubmitting(false);
    }
  };

  const updateAppearance = async (patch: {
    themeMode?: ThemeMode;
    accentPreset?: AccentPresetKey;
    layoutDensity?: LayoutDensity;
    fontScale?: FontScalePreset;
  }) => {
    setSaveError(null);
    applyAppearancePreferences({
      themeMode: patch.themeMode,
      accentPreset: patch.accentPreset,
      density: patch.layoutDensity,
      fontScale: patch.fontScale,
    });
    try {
      await getAppContainer().securityUseCases.updateAppearancePreferences(patch);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save appearance preference.');
    }
  };

  const updateRegional = async (patch: Record<string, unknown>) => {
    setSaveError(null);
    try {
      await getAppContainer().securityUseCases.updateRegionalPreferences(patch);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save regional preference.');
    }
  };

  const sampleAmount = MoneyFormatter.format(toMoneyMinorUnits(12345678), {
    currencyCode: regional.reportingCurrencyCode,
    grouping: regional.numberGrouping,
    decimalSeparator: regional.decimalSeparator,
    symbolPlacement: regional.currencySymbolPlacement,
    masked: isMasked,
  });

  const sampleDate = `${LocalDateFormatter.formatDate(
    parseLocalDate('2026-12-09'),
    regional.dateFormat
  )} · ${LocalDateFormatter.formatTime('18:45:00', regional.timeFormat)}`;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.colors.background }}>
      <GradientHeader
        title="Settings"
        subtitle="Appearance, currency & regional formatting"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface keyboardAware safeBottom>
        {saveError ? <StateBanner kind="error" title={saveError} /> : null}

        <SectionHeader title="Local Profile" subtitle="Stored locally on this device only (OD-010)" />
        <ListCard>
          <View style={{ gap: tokens.spacing.sm }}>
            <AppInput
              testID="settings-display-name-input"
              label="Display Name"
              value={profileForm.values.displayName}
              onChangeText={(t) => profileForm.setField('displayName', t)}
              maxLength={40}
              error={profileForm.errors.displayName}
              required
            />
            <AppButton
              testID="settings-save-name-btn"
              title="Save Display Name"
              variant="secondary"
              loading={profileForm.submitting}
              onPress={() => {
                handleSaveDisplayName().catch(() => undefined);
              }}
            />
          </View>
        </ListCard>

        <SectionHeader title="Appearance" />
        <ListCard>
          <View style={{ gap: tokens.spacing.mdCompact }}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Theme Mode
              </Text>
              <SegmentedControl<ThemeMode>
                testID="settings-theme-mode"
                value={mode}
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                  { value: 'system', label: 'System' },
                ]}
                onChange={(next) => {
                  updateAppearance({ themeMode: next }).catch(() => undefined);
                }}
              />
            </View>

            <SelectDropdown<AccentPresetKey>
              testID="settings-accent-select"
              label="Accent Color"
              value={accentPreset}
              options={ACCENT_OPTIONS}
              onSelect={(next) => {
                updateAppearance({ accentPreset: next }).catch(() => undefined);
              }}
            />

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Layout Density
              </Text>
              <SegmentedControl<LayoutDensity>
                testID="settings-density-control"
                value={density}
                options={[
                  { value: 'comfortable', label: 'Comfortable' },
                  { value: 'compact', label: 'Compact' },
                ]}
                onChange={(next) => {
                  updateAppearance({ layoutDensity: next }).catch(() => undefined);
                }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Font Size
              </Text>
              <SegmentedControl<FontScalePreset>
                testID="settings-font-scale"
                value={fontScale}
                options={[
                  { value: 'small', label: 'Small' },
                  { value: 'default', label: 'Default' },
                  { value: 'large', label: 'Large' },
                ]}
                onChange={(next) => {
                  updateAppearance({ fontScale: next }).catch(() => undefined);
                }}
              />
            </View>
          </View>
        </ListCard>

        <SectionHeader title="Currency & Regional Formats" />
        <ListCard>
          <View style={{ gap: tokens.spacing.mdCompact }}>
            <KeyValueRow label="Format Preview" value={`${sampleAmount} · ${sampleDate}`} numeric />

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Reporting Currency (OD-011)
              </Text>
              <Pressable
                testID="settings-reporting-currency"
                accessibilityRole="button"
                accessibilityLabel="Select reporting currency"
                onPress={() => setPickingCurrencyFor('REPORTING')}
                style={{
                  minHeight: tokens.minTouchTargetDp,
                  borderWidth: 1,
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radius.md,
                  backgroundColor: tokens.colors.inputBackground,
                  paddingHorizontal: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ color: tokens.colors.textPrimary, fontWeight: '600' }}>
                  {regional.reportingCurrencyCode}{' '}
                  {(() => {
                    const item = getCurrencyCatalogItem(regional.reportingCurrencyCode);
                    return item ? `(${item.symbol}) — ${item.name} (${item.minorUnits} dec)` : '';
                  })()}
                </Text>
                <AppIcon name="chevronDown" size={18} color={tokens.colors.textMuted} />
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Default Account Currency
              </Text>
              <Pressable
                testID="settings-default-account-currency"
                accessibilityRole="button"
                accessibilityLabel="Select default account currency"
                onPress={() => setPickingCurrencyFor('DEFAULT_ACCOUNT')}
                style={{
                  minHeight: tokens.minTouchTargetDp,
                  borderWidth: 1,
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radius.md,
                  backgroundColor: tokens.colors.inputBackground,
                  paddingHorizontal: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ color: tokens.colors.textPrimary, fontWeight: '600' }}>
                  {regional.defaultAccountCurrencyCode}{' '}
                  {(() => {
                    const item = getCurrencyCatalogItem(regional.defaultAccountCurrencyCode);
                    return item ? `(${item.symbol}) — ${item.name} (${item.minorUnits} dec)` : '';
                  })()}
                </Text>
                <AppIcon name="chevronDown" size={18} color={tokens.colors.textMuted} />
              </Pressable>
            </View>

            <SettingsRow
              icon="globe"
              title="Exchange Rates & Manual Overrides"
              subtitle="View cached rates, enter manual rate, or refresh online (OD-016)"
              testID="settings-fx-manage-row"
              onPress={() => setFxModalOpen(true)}
            />

            <SelectDropdown<DateFormatOption>
              testID="settings-date-format"
              label="Date Format"
              value={regional.dateFormat}
              options={[
                { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (09/12/2026)' },
                { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/09/2026)' },
                { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2026-12-09)' },
              ]}
              onSelect={(v) => {
                updateRegional({ dateFormat: v }).catch(() => undefined);
              }}
            />

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Time Format
              </Text>
              <SegmentedControl<TimeFormatOption>
                testID="settings-time-format"
                value={regional.timeFormat}
                options={[
                  { value: '12h', label: '12-Hour' },
                  { value: '24h', label: '24-Hour' },
                ]}
                onChange={(v) => {
                  updateRegional({ timeFormat: v }).catch(() => undefined);
                }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Number Grouping
              </Text>
              <SegmentedControl<NumberGroupingOption>
                testID="settings-number-grouping"
                value={regional.numberGrouping}
                options={[
                  { value: 'INDIAN', label: '1,23,456' },
                  { value: 'WESTERN', label: '123,456' },
                ]}
                onChange={(v) => {
                  updateRegional({ numberGrouping: v }).catch(() => undefined);
                }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Decimal Separator
              </Text>
              <SegmentedControl<DecimalSeparatorOption>
                value={regional.decimalSeparator}
                options={[
                  { value: '.', label: 'Dot (10.50)' },
                  { value: ',', label: 'Comma (10,50)' },
                ]}
                onChange={(v) => {
                  updateRegional({ decimalSeparator: v }).catch(() => undefined);
                }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Currency Symbol Placement
              </Text>
              <SegmentedControl<CurrencySymbolPlacement>
                value={regional.currencySymbolPlacement}
                options={[
                  { value: 'BEFORE', label: 'Before (₹100)' },
                  { value: 'AFTER', label: 'After (100 ₹)' },
                ]}
                onChange={(v) => {
                  updateRegional({ currencySymbolPlacement: v }).catch(() => undefined);
                }}
              />
            </View>
          </View>
        </ListCard>

        <SectionHeader title="General Defaults" />
        <ListCard>
          <View style={{ gap: tokens.spacing.mdCompact }}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: tokens.typography.labelMd.fontSize, fontWeight: '600' }}>
                Week Starts On
              </Text>
              <SegmentedControl<'MON' | 'SUN'>
                testID="settings-week-start"
                value={regional.weekStartsOn}
                options={[
                  { value: 'MON', label: 'Monday' },
                  { value: 'SUN', label: 'Sunday' },
                ]}
                onChange={(v) => {
                  updateRegional({ weekStartsOn: v }).catch(() => undefined);
                }}
              />
            </View>

            <SelectDropdown
              label="First Day of Month"
              value={String(regional.firstDayOfMonth)}
              options={FIRST_DAY_OPTIONS}
              onSelect={(v) => {
                updateRegional({ firstDayOfMonth: Number(v) }).catch(() => undefined);
              }}
            />

            <SelectDropdown<'DAY' | 'CALENDAR' | 'CUSTOM'>
              label="Default Transaction View"
              value={regional.defaultTxView}
              options={[
                { value: 'DAY', label: 'Day Timeline' },
                { value: 'CALENDAR', label: 'Calendar' },
                { value: 'CUSTOM', label: 'Custom Range' },
              ]}
              onSelect={(v) => {
                updateRegional({ defaultTxView: v }).catch(() => undefined);
              }}
            />

            <SelectDropdown<'WEEK' | 'MONTH' | 'YEAR'>
              label="Default Analysis Period"
              value={regional.defaultAnalysisPeriod}
              options={[
                { value: 'WEEK', label: 'Weekly' },
                { value: 'MONTH', label: 'Monthly' },
                { value: 'YEAR', label: 'Yearly' },
              ]}
              onSelect={(v) => {
                updateRegional({ defaultAnalysisPeriod: v }).catch(() => undefined);
              }}
            />
          </View>
        </ListCard>

        <SectionHeader title="Shortcuts" />
        <SettingsRow
          icon="shield"
          title="Security & Privacy"
          subtitle="App PIN, Biometric Unlock, Hide Balances, FLAG_SECURE"
          testID="settings-shortcut-security"
          onPress={() => navigation.navigate('SecurityAndPrivacy')}
        />
      </PageSurface>

      <CurrencyPickerSheet
        visible={pickingCurrencyFor !== null}
        title={
          pickingCurrencyFor === 'REPORTING'
            ? 'Select Reporting Currency'
            : 'Select Default Account Currency'
        }
        selectedCurrencyCode={
          pickingCurrencyFor === 'REPORTING'
            ? regional.reportingCurrencyCode
            : regional.defaultAccountCurrencyCode
        }
        onSelectCurrency={(code) => {
          if (pickingCurrencyFor === 'REPORTING') {
            updateRegional({ reportingCurrencyCode: code }).catch(() => undefined);
          } else {
            updateRegional({ defaultAccountCurrencyCode: code }).catch(() => undefined);
          }
        }}
        onClose={() => setPickingCurrencyFor(null)}
        testID="settings-currency-picker-sheet"
      />

      <FxRatesManagerModal
        visible={fxModalOpen}
        reportingCurrencyCode={regional.reportingCurrencyCode}
        accountCurrencies={[]}
        onRatesChanged={() => undefined}
        onClose={() => setFxModalOpen(false)}
      />
    </View>
  );
}
