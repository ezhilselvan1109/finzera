import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  AmountInput,
  AppButton,
  AppIcon,
  type AppIconName,
  AppInput,
  CurrencyPickerSheet,
  GradientHeader,
  ListCard,
  PageSurface,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import {
  ACCOUNT_COLOR_SWATCHES,
  ACCOUNT_ICON_OPTIONS,
  accountFormSchema,
  formatMinorUnitsPlainInput,
  parseCycleDay,
  type AccountFormValues,
  type AccountType,
} from '../domain/AccountPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'AddEditAccount'>;

export function AddEditAccountScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const defaultCurrency = useSessionStore(
    (s) => s.preferences.regional.defaultAccountCurrencyCode
  );
  const accountId = route.params?.accountId;
  const presetType = route.params?.presetAccountType ?? 'BANK';
  const isEditing = Boolean(accountId);

  const [currencyLocked, setCurrencyLocked] = useState(false);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);

  const {
    values,
    errors,
    submitError,
    submitting,
    setField,
    setSubmitError,
    setSubmitting,
    resetForm,
    validateAll,
  } = useControlledForm<AccountFormValues>(
    {
      accountType: presetType,
      name: '',
      currencyCode: defaultCurrency,
      openingAmountInput: '0',
      creditLimitInput: '',
      statementDayInput: '',
      dueDayInput: '',
      institutionName: '',
      last4Digits: '',
      iconName: ACCOUNT_ICON_OPTIONS[presetType][0],
      colorHex: ACCOUNT_COLOR_SWATCHES[0],
    },
    accountFormSchema
  );

  useEffect(() => {
    if (!accountId) return;
    let active = true;
    (async () => {
      try {
        const res = await getAppContainer().ledger.accountUseCases.getAccountDetails(accountId);
        if (res.account && active) {
          const decimals = getCurrencyMinorUnitsDecimals(res.account.currencyCode);
          setCurrencyLocked(res.currencyLocked);
          resetForm({
            accountType: res.account.accountType,
            name: res.account.name,
            currencyCode: res.account.currencyCode,
            openingAmountInput: formatMinorUnitsPlainInput(
              res.account.openingBalanceMinor,
              decimals
            ),
            creditLimitInput:
              res.account.creditLimitMinor !== null
                ? formatMinorUnitsPlainInput(res.account.creditLimitMinor, decimals)
                : '',
            statementDayInput:
              res.account.statementDay !== null ? String(res.account.statementDay) : '',
            dueDayInput: res.account.dueDay !== null ? String(res.account.dueDay) : '',
            institutionName: res.account.institutionName ?? '',
            last4Digits: res.account.last4Digits ?? '',
            iconName: res.account.iconName,
            colorHex: res.account.colorHex,
          });
        }
      } catch (err) {
        if (active) {
          setSubmitError(err instanceof Error ? err.message : 'Unable to load account.');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [accountId, resetForm, setSubmitError]);

  const handleSave = async () => {
    const valid = validateAll();
    if (!valid) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const decimals = getCurrencyMinorUnitsDecimals(valid.currencyCode);
      const openingMinor = parseMajorAmountToMinorUnits(
        valid.openingAmountInput === '' ? '0' : valid.openingAmountInput,
        decimals,
        false
      );
      const isCard = valid.accountType === 'CREDIT_CARD';
      const creditLimitMinor = isCard
        ? parseMajorAmountToMinorUnits(valid.creditLimitInput, decimals, false)
        : null;
      const statementDay = isCard ? parseCycleDay(valid.statementDayInput, 'Statement day') : null;
      const dueDay = isCard ? parseCycleDay(valid.dueDayInput, 'Due day') : null;

      const useCases = getAppContainer().ledger.accountUseCases;
      if (accountId) {
        await useCases.updateAccount(accountId, {
          accountType: valid.accountType,
          name: valid.name,
          currencyCode: valid.currencyCode,
          openingMinor,
          creditLimitMinor,
          statementDay,
          dueDay,
          institutionName: valid.institutionName || null,
          last4Digits: valid.last4Digits || null,
          iconName: valid.iconName,
          colorHex: valid.colorHex,
        });
      } else {
        await useCases.createAccount({
          accountType: valid.accountType,
          name: valid.name,
          currencyCode: valid.currencyCode,
          openingMinor,
          creditLimitMinor,
          statementDay,
          dueDay,
          institutionName: valid.institutionName || null,
          last4Digits: valid.last4Digits || null,
          iconName: valid.iconName,
          colorHex: valid.colorHex,
        });
      }
      navigation.goBack();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save account.');
    } finally {
      setSubmitting(false);
    }
  };

  const isCard = values.accountType === 'CREDIT_CARD';
  const iconsForType = ACCOUNT_ICON_OPTIONS[values.accountType];

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title={isEditing ? 'Edit Account' : 'Add Account'}
        subtitle={
          isCard
            ? 'Credit card limit, cycle days & opening due'
            : 'Bank account or wallet with integer minor-unit precision'
        }
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface keyboardAware>
        {submitError ? (
          <StateBanner kind="error" title="Could not save account" description={submitError} />
        ) : null}

        <ListCard>
          <View style={styles.formGap}>
            <View style={styles.fieldGap}>
              <Text
                style={{
                  color: tokens.colors.textSecondary,
                  fontSize: tokens.typography.labelMd.fontSize,
                  fontWeight: '600',
                }}
              >
                Account Type *
              </Text>
              <SegmentedControl
                testID="account-type-segmented"
                value={values.accountType}
                disabled={isEditing}
                onChange={(next) => {
                  const nextType = next as AccountType;
                  setField('accountType', nextType);
                  setField('iconName', ACCOUNT_ICON_OPTIONS[nextType][0]);
                }}
                options={[
                  { value: 'BANK', label: 'Bank' },
                  { value: 'WALLET', label: 'Wallet' },
                  { value: 'CREDIT_CARD', label: 'Credit Card' },
                ]}
              />
            </View>

            <AppInput
              testID="account-name-input"
              label="Account Name *"
              value={values.name}
              onChangeText={(t) => setField('name', t)}
              placeholder={isCard ? 'e.g. HDFC Regalia' : 'e.g. SBI Savings or Cash Wallet'}
              error={errors.name}
              maxLength={50}
            />

            <AmountInput
              testID="account-opening-input"
              label={isCard ? 'Opening Outstanding *' : 'Opening Balance *'}
              value={values.openingAmountInput}
              onChangeText={(t) => setField('openingAmountInput', t)}
              currencyCode={values.currencyCode}
              onPressCurrency={currencyLocked ? undefined : () => setCurrencySheetOpen(true)}
              error={errors.openingAmountInput}
            />

            {currencyLocked ? (
              <StateBanner
                kind="info"
                title="Currency locked"
                description={`Currency (${values.currencyCode}) is locked because historical transactions exist on this account.`}
              />
            ) : null}

            {isCard ? (
              <>
                <AmountInput
                  testID="account-credit-limit-input"
                  label="Credit Limit *"
                  value={values.creditLimitInput}
                  onChangeText={(t) => setField('creditLimitInput', t)}
                  currencyCode={values.currencyCode}
                  error={errors.creditLimitInput}
                />

                <View style={styles.rowPair}>
                  <View style={styles.flex}>
                    <AppInput
                      testID="account-statement-day-input"
                      label="Statement Day (1–31)"
                      value={values.statementDayInput}
                      onChangeText={(t) => setField('statementDayInput', t.replace(/[^0-9]/g, ''))}
                      keyboardType="number-pad"
                      placeholder="e.g. 15"
                      maxLength={2}
                      error={errors.statementDayInput}
                    />
                  </View>
                  <View style={styles.flex}>
                    <AppInput
                      testID="account-due-day-input"
                      label="Due Day (1–31)"
                      value={values.dueDayInput}
                      onChangeText={(t) => setField('dueDayInput', t.replace(/[^0-9]/g, ''))}
                      keyboardType="number-pad"
                      placeholder="e.g. 5"
                      maxLength={2}
                      error={errors.dueDayInput}
                    />
                  </View>
                </View>
              </>
            ) : null}

            <AppInput
              testID="account-institution-input"
              label="Institution (Optional)"
              value={values.institutionName}
              onChangeText={(t) => setField('institutionName', t)}
              placeholder="e.g. State Bank of India"
              error={errors.institutionName}
              maxLength={60}
            />

            <AppInput
              testID="account-last4-input"
              label="Last 4 Digits (Optional)"
              value={values.last4Digits}
              onChangeText={(t) => setField('last4Digits', t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="4 digits only"
              maxLength={4}
              error={errors.last4Digits}
              helperText="Never enter full account or card numbers."
            />
          </View>
        </ListCard>

        <ListCard>
          <View style={styles.formGap}>
            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingMd.fontSize,
                fontWeight: '700',
              }}
            >
              Icon & Color
            </Text>

            <View style={styles.grid}>
              {iconsForType.map((icon) => {
                const selected = values.iconName === icon;
                return (
                  <Pressable
                    key={icon}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setField('iconName', icon)}
                    style={[
                      styles.iconCell,
                      {
                        minWidth: tokens.minTouchTargetDp,
                        minHeight: tokens.minTouchTargetDp,
                        borderRadius: tokens.radius.md,
                        borderColor: selected ? values.colorHex : tokens.colors.border,
                        backgroundColor: selected ? `${values.colorHex}20` : tokens.colors.surfaceAlt,
                      },
                    ]}
                  >
                    <AppIcon
                      name={icon as AppIconName}
                      size={20}
                      color={selected ? values.colorHex : tokens.colors.textSecondary}
                    />
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.grid}>
              {ACCOUNT_COLOR_SWATCHES.map((hex) => {
                const selected = values.colorHex.toUpperCase() === hex.toUpperCase();
                return (
                  <Pressable
                    key={hex}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setField('colorHex', hex)}
                    style={[
                      styles.colorCell,
                      {
                        minWidth: tokens.minTouchTargetDp,
                        minHeight: tokens.minTouchTargetDp,
                        borderRadius: tokens.radius.pill,
                        backgroundColor: hex,
                        borderWidth: selected ? 3 : 0,
                        borderColor: tokens.colors.textPrimary,
                      },
                    ]}
                  >
                    {selected ? <AppIcon name="check" size={18} color="#FFFFFF" /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ListCard>

        <AppButton
          testID="account-save-button"
          title={isEditing ? 'Save Changes' : 'Create Account'}
          loading={submitting}
          onPress={handleSave}
        />
      </PageSurface>

      <CurrencyPickerSheet
        testID="account-currency-picker"
        visible={currencySheetOpen}
        selectedCurrencyCode={values.currencyCode}
        onSelectCurrency={(code) => setField('currencyCode', code)}
        onClose={() => setCurrencySheetOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  formGap: { gap: 14 },
  fieldGap: { gap: 8 },
  rowPair: { flexDirection: 'row', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  iconCell: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  colorCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
