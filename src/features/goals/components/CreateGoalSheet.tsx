import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  toMoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import { AccountSelectorField } from '@features/accounts/components/AccountSelectorField';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { formatMinorUnitsForInput } from '@features/transactions/domain/TransactionPolicy';
import {
  AmountInput,
  AppButton,
  AppInput,
  AppSwitch,
  BottomSheetModal,
  DatePickerField,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import { resolveGoalCurrencyCode, type SavingsGoalRecord } from '../domain/GoalPolicy';

export interface CreateGoalSheetProps {
  readonly visible: boolean;
  readonly accounts: readonly AccountRecord[];
  readonly editGoal?: SavingsGoalRecord | null;
  readonly onSaved: (goal: SavingsGoalRecord) => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

const COLOR_SWATCHES = ['#7C3AED', '#2563EB', '#059669', '#D97706', '#DC2626', '#0891B2'] as const;

type GoalFormValues = {
  readonly name: string;
  readonly targetInput: string;
  readonly linkedAccountId: string;
  readonly hasTargetDate: boolean;
  readonly targetDate: string;
  readonly colorHex: string;
};

const goalFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a goal name.').max(80, 'Max 80 characters.'),
  targetInput: z.string().trim().min(1, 'Enter target amount.'),
  linkedAccountId: z.string(),
  hasTargetDate: z.boolean(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  colorHex: z.string().min(4),
});

export function CreateGoalSheet({
  visible,
  accounts,
  editGoal,
  onSaved,
  onClose,
  testID = 'create-goal-sheet',
}: CreateGoalSheetProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);
  const today = todayLocalDate();

  const eligibleAccounts = useMemo(
    () => accounts.filter((a) => !a.isArchived && a.accountType !== 'CREDIT_CARD'),
    [accounts]
  );

  const {
    values,
    errors,
    submitting,
    submitError,
    setField,
    setSubmitting,
    setSubmitError,
    validateAll,
    resetForm,
  } = useControlledForm<GoalFormValues>(
    {
      name: '',
      targetInput: '',
      linkedAccountId: '',
      hasTargetDate: false,
      targetDate: today,
      colorHex: COLOR_SWATCHES[0],
    },
    goalFormSchema
  );

  useEffect(() => {
    if (!visible) return;
    if (editGoal) {
      resetForm({
        name: editGoal.name,
        targetInput: formatMinorUnitsForInput(editGoal.targetMinor, editGoal.currencyCode),
        linkedAccountId: editGoal.linkedAccountId ?? '',
        hasTargetDate: editGoal.targetDate !== null,
        targetDate: editGoal.targetDate ?? today,
        colorHex: editGoal.colorHex || COLOR_SWATCHES[0],
      });
    } else {
      resetForm({
        name: '',
        targetInput: '',
        linkedAccountId: '',
        hasTargetDate: false,
        targetDate: today,
        colorHex: COLOR_SWATCHES[0],
      });
    }
  }, [editGoal, resetForm, today, visible]);

  const linkedAccount = useMemo(
    () => accounts.find((a) => a.id === values.linkedAccountId) ?? null,
    [accounts, values.linkedAccountId]
  );

  const derivedCurrencyCode = resolveGoalCurrencyCode(
    linkedAccount?.currencyCode,
    regional.reportingCurrencyCode
  );

  const handleSave = async () => {
    if (submitting || !validateAll()) return;
    try {
      setSubmitting(true);
      setSubmitError(null);
      const decimals = getCurrencyMinorUnitsDecimals(derivedCurrencyCode);
      const targetMinor = toMoneyMinorUnits(
        parseMajorAmountToMinorUnits(values.targetInput, decimals, false)
      );
      if (targetMinor <= 0) {
        setSubmitError('Target amount must be greater than zero.');
        setSubmitting(false);
        return;
      }

      const { goalUseCases } = getAppContainer().ledger;
      const payload = {
        name: values.name,
        targetMinor,
        targetDate: values.hasTargetDate ? (values.targetDate as LocalDate) : null,
        linkedAccountId: values.linkedAccountId ? values.linkedAccountId : null,
        iconName: 'target',
        colorHex: values.colorHex,
      };

      const saved = editGoal
        ? await goalUseCases.updateGoal(editGoal.id, payload)
        : await goalUseCases.createGoal(payload);

      onSaved(saved);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save goal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      testID={testID}
      visible={visible}
      title={editGoal ? 'Edit Savings Goal' : 'Create Savings Goal'}
      onClose={onClose}
    >
      <View style={styles.form}>
        {submitError ? (
          <StateBanner kind="error" title="Goal error" description={submitError} />
        ) : null}

        <AppInput
          testID={`${testID}-name-input`}
          label="Goal Name *"
          value={values.name}
          onChangeText={(txt) => setField('name', txt)}
          placeholder="e.g., Emergency Fund, Japan Trip"
          maxLength={80}
          error={errors.name}
        />

        <AmountInput
          testID={`${testID}-target-input`}
          label={`Target Amount (${derivedCurrencyCode}) *`}
          value={values.targetInput}
          onChangeText={(txt) => setField('targetInput', txt)}
          currencyCode={derivedCurrencyCode}
          error={errors.targetInput}
        />

        <AccountSelectorField
          label="Linked Savings Account (Optional)"
          accounts={eligibleAccounts}
          allowedTypes={['BANK', 'WALLET']}
          selectedAccountId={values.linkedAccountId || null}
          onSelectAccount={(acc) => setField('linkedAccountId', acc.id)}
          helperText={`OD-P7-01: ${linkedAccount ? `Derived currency is ${linkedAccount.currencyCode}.` : `Unlinked goals use ${regional.reportingCurrencyCode}.`}`}
        />

        {values.linkedAccountId ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setField('linkedAccountId', '')}
            style={styles.clearLinkBtn}
          >
            <Text style={{ color: tokens.colors.primary, fontSize: 13, fontWeight: '600' }}>
              Clear Linked Account (Use {regional.reportingCurrencyCode})
            </Text>
          </Pressable>
        ) : null}

        <AppSwitch
          label="Set target completion date"
          value={values.hasTargetDate}
          onValueChange={(v) => setField('hasTargetDate', v)}
        />

        {values.hasTargetDate ? (
          <DatePickerField
            label="Target Date"
            value={values.targetDate as LocalDate}
            onChange={(d) => setField('targetDate', d)}
          />
        ) : null}

        <View style={styles.swatchSection}>
          <Text style={{ color: tokens.colors.textSecondary, fontSize: 13, fontWeight: '600' }}>
            Accent Color
          </Text>
          <View style={styles.swatchRow}>
            {COLOR_SWATCHES.map((hex) => {
              const selected = values.colorHex === hex;
              return (
                <Pressable
                  key={hex}
                  testID={`${testID}-swatch-${hex}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Select goal color ${hex}`}
                  onPress={() => setField('colorHex', hex)}
                  style={styles.swatchTouch}
                >
                  <View
                    style={[
                      styles.swatch,
                      {
                        backgroundColor: hex,
                        borderColor: selected ? tokens.colors.textPrimary : 'transparent',
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
          Contributions track earmarked progress without inflating Expense KPIs (BR-FIN-017).
        </Text>

        <AppButton
          testID={`${testID}-submit-btn`}
          title={editGoal ? 'Save Changes' : 'Create Goal'}
          loading={submitting}
          onPress={() => {
            void handleSave();
          }}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  clearLinkBtn: { paddingVertical: 4 },
  swatchSection: { gap: 6 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  swatchTouch: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 2 },
});
