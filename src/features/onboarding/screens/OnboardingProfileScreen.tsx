import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  AppInput,
  EmptyState,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
} from '@shared/components';
import { SUPPORTED_CURRENCIES } from '@shared/constants/currencies';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import {
  onboardingProfileSchema,
  type OnboardingProfileValues,
} from '../domain/OnboardingPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'OnboardingProfile'>;

export function OnboardingProfileScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const [currencyQuery, setCurrencyQuery] = useState('');

  const { values, errors, setField, validateAll } =
    useControlledForm<OnboardingProfileValues>(
      {
        displayName: '',
        currencyCode: 'INR',
      },
      onboardingProfileSchema
    );

  const filteredCurrencies = useMemo(() => {
    const q = currencyQuery.trim().toLowerCase();
    if (!q) return SUPPORTED_CURRENCIES;
    return SUPPORTED_CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [currencyQuery]);

  const handleContinue = () => {
    const valid = validateAll();
    if (!valid) return;
    navigation.navigate('OnboardingPinSetup', {
      displayName: valid.displayName,
      currencyCode: valid.currencyCode,
    });
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Set Up Finzera"
        subtitle="Local profile & primary reporting currency (OD-010, OD-011)"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface
        keyboardAware
        safeBottom
        stickyFooter={
          <AppButton
            testID="onboarding-profile-continue-btn"
            title="Continue"
            disabled={!values.currencyCode}
            onPress={handleContinue}
          />
        }
      >
        <ListCard>
          <AppInput
            testID="onboarding-display-name-input"
            label="Your Name (Optional)"
            value={values.displayName}
            onChangeText={(text) => setField('displayName', text)}
            placeholder="e.g. Ezhil (stored locally only)"
            maxLength={40}
            error={errors.displayName}
            helperText="Stored only inside this device's encrypted SQLite vault."
          />
        </ListCard>

        <SectionHeader
          title="Primary & Reporting Currency"
          subtitle="You can hold accounts in other currencies anytime (OD-011)"
        />

        <AppInput
          testID="onboarding-currency-search-input"
          label="Search Currency"
          value={currencyQuery}
          onChangeText={setCurrencyQuery}
          placeholder="Search INR, USD, EUR, JPY..."
          leftAdornment={<AppIcon name="search" size={18} color={tokens.colors.textMuted} />}
        />

        {errors.currencyCode ? (
          <Text style={{ color: tokens.colors.error, fontSize: tokens.typography.captionSm.fontSize }}>
            {errors.currencyCode}
          </Text>
        ) : null}

        {filteredCurrencies.length === 0 ? (
          <EmptyState
            icon="search"
            title="No matching currency"
            description="Try searching by ISO code (e.g. INR, USD, EUR) or currency name."
          />
        ) : (
          <View style={styles.list}>
            {filteredCurrencies.map((item) => {
              const selected = item.code === values.currencyCode;
              return (
                <Pressable
                  key={item.code}
                  testID={`onboarding-currency-${item.code}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.code} ${item.name}`}
                  onPress={() => setField('currencyCode', item.code)}
                  style={[
                    styles.row,
                    {
                      minHeight: tokens.minTouchTargetDp,
                      borderRadius: tokens.radius.md,
                      borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                      backgroundColor: selected ? tokens.colors.primarySoft : tokens.colors.surface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.symbolBadge,
                      {
                        backgroundColor: selected ? tokens.colors.primary : tokens.colors.surfaceAlt,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? tokens.colors.primaryText : tokens.colors.textPrimary,
                        fontSize: tokens.typography.labelMd.fontSize,
                        fontWeight: '700',
                      }}
                    >
                      {item.symbol}
                    </Text>
                  </View>

                  <View style={styles.flex}>
                    <Text
                      style={{
                        color: tokens.colors.textPrimary,
                        fontSize: tokens.typography.bodyLg.fontSize,
                        fontWeight: selected ? '700' : '600',
                      }}
                    >
                      {item.code} — {item.name}
                    </Text>
                    <Text
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.typography.captionSm.fontSize,
                      }}
                    >
                      {item.minorUnits} decimal {item.minorUnits === 1 ? 'place' : 'places'}
                    </Text>
                  </View>

                  {selected ? <AppIcon name="check" size={18} color={tokens.colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: 8, paddingBottom: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 12,
  },
  symbolBadge: {
    minWidth: 42,
    height: 36,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
