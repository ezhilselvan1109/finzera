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
import { usePrivacyMask } from '@core/session/usePrivacyMask';
import { AccountSelectorField } from '@features/accounts/components/AccountSelectorField';
import {
  formatMinorUnitsPlainInput,
  type AccountRecord,
} from '@features/accounts/domain/AccountPolicy';
import {
  AmountInput,
  AppButton,
  AppInput,
  BottomSheetModal,
  DatePickerField,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type { DebtRecord, DebtRepaymentRecord } from '../domain/DebtPolicy';

export interface RecordRepaymentSheetProps {
  readonly visible: boolean;
  readonly debt: DebtRecord;
  readonly accounts: readonly AccountRecord[];
  readonly editingRepayment?: DebtRepaymentRecord | null;
  readonly onSaved: () => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

type RepaymentFormValues = {
  readonly amountInput: string;
  readonly accountId: string;
  readonly repaymentDate: LocalDate;
  readonly note: string;
};

const repaymentSchema = z.object({
  amountInput: z.string().trim().min(1, 'Enter repayment amount.'),
  accountId: z.string().trim().min(1, 'Select a matching currency account.'),
  repaymentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date.')
    .transform((v) => v as LocalDate),
  note: z.string().max(500),
});

export function RecordRepaymentSheet({
  visible,
  debt,
  accounts,
  editingRepayment,
  onSaved,
  onClose,
  testID,
}: RecordRepaymentSheetProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);
  const { isMasked } = usePrivacyMask();
  const today = todayLocalDate();

  const matchingAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.isArchived &&
          a.accountType !== 'CREDIT_CARD' &&
          a.currencyCode === debt.currencyCode
      ),
    [accounts, debt.currencyCode]
  );

  const maxAllowableMinor = toMoneyMinorUnits(
    debt.remainingMinor + (editingRepayment?.amountMinor ?? 0)
  );
  const decimals = getCurrencyMinorUnitsDecimals(debt.currencyCode);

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
  } = useControlledForm<RepaymentFormValues>(
    {
      amountInput: '',
      accountId: matchingAccounts[0]?.id ?? '',
      repaymentDate: today,
      note: '',
    },
    repaymentSchema
  );

  useEffect(() => {
    if (!visible) return;
    if (editingRepayment) {
      resetForm({
        amountInput: formatMinorUnitsPlainInput(editingRepayment.amountMinor, decimals),
        accountId: editingRepayment.accountId,
        repaymentDate: editingRepayment.repaymentDate,
        note: editingRepayment.note ?? '',
      });
    } else {
      resetForm({
        amountInput: formatMinorUnitsPlainInput(debt.remainingMinor, decimals),
        accountId:
          matchingAccounts.find((a) => a.id === debt.accountId)?.id ??
          matchingAccounts[0]?.id ??
          '',
        repaymentDate: today,
        note: '',
      });
    }
  }, [
    debt.accountId,
    debt.remainingMinor,
    decimals,
    editingRepayment,
    matchingAccounts,
    resetForm,
    today,
    visible,
  ]);

  const handleSave = async () => {
    if (submitting) return;
    if (!validateAll()) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      const amountMinor = toMoneyMinorUnits(
        parseMajorAmountToMinorUnits(values.amountInput, decimals, false)
      );
      if (amountMinor <= 0) {
        setSubmitError('Repayment amount must be greater than zero.');
        return;
      }

      const { debtUseCases } = getAppContainer().ledger;
      if (editingRepayment) {
        await debtUseCases.updateRepayment(editingRepayment.id, {
          amountMinor,
          accountId: values.accountId,
          repaymentDate: values.repaymentDate,
          note: values.note.trim() || null,
        });
      } else {
        await debtUseCases.recordRepayment({
          debtId: debt.id,
          amountMinor,
          accountId: values.accountId,
          repaymentDate: values.repaymentDate,
          note: values.note.trim() || null,
        });
      }
      onSaved();
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Unable to save repayment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      testID={testID}
      visible={visible}
      title={editingRepayment ? 'Edit Repayment' : 'Record Repayment'}
      subtitle={`Up to ${MoneyFormatter.format(maxAllowableMinor, {
        currencyCode: debt.currencyCode,
        grouping: regional.numberGrouping,
        masked: isMasked,
      })}`}
      onClose={onClose}
    >
      <View style={styles.formGap}>
        {submitError ? (
          <StateBanner kind="error" title="Could not save repayment" description={submitError} />
        ) : null}

        <AmountInput
          testID="repayment-amount-input"
          label="Repayment Amount"
          value={values.amountInput}
          onChangeText={(t) => setField('amountInput', t)}
          currencyCode={debt.currencyCode}
          error={errors.amountInput}
          variant="hero"
        />

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            setField('amountInput', formatMinorUnitsPlainInput(maxAllowableMinor, decimals))
          }
          style={[
            styles.quickChip,
            {
              backgroundColor: tokens.colors.primarySoft,
              borderRadius: tokens.radius.pill,
            },
          ]}
        >
          <Text style={{ color: tokens.colors.primary, fontSize: 12, fontWeight: '700' }}>
            Use Full Remaining Amount
          </Text>
        </Pressable>

        <AccountSelectorField
          testID="repayment-account-picker"
          label={
            debt.direction === 'LENDING'
              ? `Received Into (${debt.currencyCode})`
              : `Paid From (${debt.currencyCode})`
          }
          accounts={matchingAccounts}
          allowedTypes={['BANK', 'WALLET']}
          selectedAccountId={values.accountId || null}
          onSelectAccount={(acc) => setField('accountId', acc.id)}
          errorText={errors.accountId}
        />

        <DatePickerField
          label="Repayment Date"
          value={values.repaymentDate}
          minDate={debt.debtDate}
          dateFormat={regional.dateFormat}
          onChange={(d) => setField('repaymentDate', d)}
        />

        <AppInput
          label="Note (Optional)"
          multiline
          maxLength={500}
          value={values.note}
          onChangeText={(t) => setField('note', t)}
        />

        <AppButton
          testID="save-repayment-btn"
          title={editingRepayment ? 'Update Repayment' : 'Confirm Repayment'}
          loading={submitting}
          onPress={handleSave}
          fullWidth
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  formGap: { gap: 12, paddingBottom: 16 },
  quickChip: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6 },
});
