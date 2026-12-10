import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { getCurrencyCatalogItem } from '@shared/constants/currencies';
import {
  AppButton,
  AppIcon,
  AppInput,
  BottomSheetModal,
  CurrencyPickerSheet,
  DatePickerField,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import { manualFxRateFormSchema } from '../domain/FxConversionPolicy';

interface ManualFxFormValues extends Record<string, unknown> {
  baseCurrencyCode: string;
  quoteCurrencyCode: string;
  rateText: string;
  effectiveDate: LocalDate;
}

export interface ManualFxRateSheetProps {
  readonly visible: boolean;
  readonly initialBaseCurrency?: string;
  readonly initialQuoteCurrency?: string;
  readonly initialRateText?: string;
  readonly initialEffectiveDate?: LocalDate;
  readonly onSaved: () => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

export function ManualFxRateSheet({
  visible,
  initialBaseCurrency = 'USD',
  initialQuoteCurrency = 'INR',
  initialRateText = '',
  initialEffectiveDate,
  onSaved,
  onClose,
  testID,
}: ManualFxRateSheetProps) {
  const { tokens } = useAppTheme();
  const [pickingFor, setPickingFor] = useState<'BASE' | 'QUOTE' | null>(null);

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
  } = useControlledForm<ManualFxFormValues>(
    {
      baseCurrencyCode: initialBaseCurrency,
      quoteCurrencyCode: initialQuoteCurrency,
      rateText: initialRateText,
      effectiveDate: initialEffectiveDate ?? todayLocalDate(),
    },
    manualFxRateFormSchema
  );

  const resetFormRef = useRef(resetForm);
  resetFormRef.current = resetForm;

  useEffect(() => {
    if (visible) {
      resetFormRef.current({
        baseCurrencyCode: initialBaseCurrency,
        quoteCurrencyCode: initialQuoteCurrency,
        rateText: initialRateText,
        effectiveDate: initialEffectiveDate ?? todayLocalDate(),
      });
    }
  }, [visible, initialBaseCurrency, initialQuoteCurrency, initialRateText, initialEffectiveDate]);

  const handleSave = async () => {
    const valid = validateAll();
    if (!valid) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await getAppContainer().ledger.fxUseCases.saveManualRate({
        baseCurrencyCode: valid.baseCurrencyCode,
        quoteCurrencyCode: valid.quoteCurrencyCode,
        rateText: valid.rateText,
        effectiveDate: valid.effectiveDate,
      });
      onSaved();
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save manual FX rate.');
    } finally {
      setSubmitting(false);
    }
  };

  const baseInfo = getCurrencyCatalogItem(values.baseCurrencyCode);
  const quoteInfo = getCurrencyCatalogItem(values.quoteCurrencyCode);

  return (
    <>
      <BottomSheetModal
        visible={visible}
        title="Manual Exchange Rate"
        subtitle="Manual rates override provider rates and never expire (Contracts 2A & 3A)"
        onClose={onClose}
        testID={testID ?? 'manual-fx-rate-sheet'}
        footer={
          <AppButton
            testID="manual-fx-save-btn"
            title={submitting ? 'Saving...' : 'Save Manual Rate'}
            loading={submitting}
            disabled={submitting}
            onPress={() => {
              handleSave().catch(() => undefined);
            }}
          />
        }
      >
        <View style={styles.body}>
          {submitError ? (
            <StateBanner kind="error" title="Cannot save rate" description={submitError} />
          ) : null}

          <View style={styles.pairRow}>
            <View style={styles.half}>
              <Text style={[styles.label, { color: tokens.colors.textSecondary }]}>Base (1 unit)</Text>
              <Pressable
                testID="manual-fx-base-btn"
                accessibilityRole="button"
                onPress={() => setPickingFor('BASE')}
                style={[
                  styles.pickerBtn,
                  {
                    borderColor: errors.baseCurrencyCode ? tokens.colors.error : tokens.colors.border,
                    backgroundColor: tokens.colors.inputBackground,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700' }}>
                  {values.baseCurrencyCode} {baseInfo ? `(${baseInfo.symbol})` : ''}
                </Text>
                <AppIcon name="chevronDown" size={16} color={tokens.colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.half}>
              <Text style={[styles.label, { color: tokens.colors.textSecondary }]}>Target Quote</Text>
              <Pressable
                testID="manual-fx-quote-btn"
                accessibilityRole="button"
                onPress={() => setPickingFor('QUOTE')}
                style={[
                  styles.pickerBtn,
                  {
                    borderColor: errors.quoteCurrencyCode ? tokens.colors.error : tokens.colors.border,
                    backgroundColor: tokens.colors.inputBackground,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700' }}>
                  {values.quoteCurrencyCode} {quoteInfo ? `(${quoteInfo.symbol})` : ''}
                </Text>
                <AppIcon name="chevronDown" size={16} color={tokens.colors.textMuted} />
              </Pressable>
            </View>
          </View>

          {errors.quoteCurrencyCode ? (
            <Text style={{ color: tokens.colors.error, fontSize: tokens.typography.captionSm.fontSize }}>
              {errors.quoteCurrencyCode}
            </Text>
          ) : null}

          <AppInput
            testID="manual-fx-rate-input"
            label={`Exchange Rate (1 ${values.baseCurrencyCode} = ? ${values.quoteCurrencyCode})`}
            value={values.rateText}
            onChangeText={(text) => setField('rateText', text)}
            placeholder="e.g. 84.50"
            keyboardType="decimal-pad"
            returnKeyType="done"
            error={errors.rateText}
            helperText="Up to 12 decimal places. Saved as exact fixed-point integer ratio."
          />

          <DatePickerField
            testID="manual-fx-date-picker"
            label="Effective Date *"
            value={values.effectiveDate}
            onChange={(d) => setField('effectiveDate', d)}
          />
          {errors.effectiveDate ? (
            <Text style={{ color: tokens.colors.error, fontSize: 12 }}>{errors.effectiveDate}</Text>
          ) : null}
        </View>
      </BottomSheetModal>

      <CurrencyPickerSheet
        visible={pickingFor !== null}
        title={pickingFor === 'BASE' ? 'Select Base Currency' : 'Select Target Currency'}
        selectedCurrencyCode={
          pickingFor === 'BASE' ? values.baseCurrencyCode : values.quoteCurrencyCode
        }
        onSelectCurrency={(code) => {
          if (pickingFor === 'BASE') {
            setField('baseCurrencyCode', code);
          } else {
            setField('quoteCurrencyCode', code);
          }
        }}
        onClose={() => setPickingFor(null)}
        testID="manual-fx-currency-picker"
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  pairRow: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  pickerBtn: {
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
