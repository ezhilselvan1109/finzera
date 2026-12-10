import { useEffect, useMemo, useState } from 'react';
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
import { AddContactSheet } from '@features/contacts/components/AddContactSheet';
import type { ContactRecord } from '@features/contacts/domain/ContactPolicy';
import {
  AmountInput,
  AppButton,
  AppInput,
  AppSwitch,
  BottomSheetModal,
  DatePickerField,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import type { DebtDirection, DebtRecord } from '../domain/DebtPolicy';

export interface AddDebtSheetProps {
  readonly visible: boolean;
  readonly contacts: readonly ContactRecord[];
  readonly accounts: readonly AccountRecord[];
  readonly presetDirection?: DebtDirection;
  readonly presetContactId?: string;
  readonly onSaved: (debt: DebtRecord) => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

type DebtFormValues = {
  readonly direction: DebtDirection;
  readonly contactId: string;
  readonly accountId: string;
  readonly amountInput: string;
  readonly debtDate: LocalDate;
  readonly hasDueDate: boolean;
  readonly dueDate: LocalDate;
  readonly note: string;
};

const debtFormSchema = z.object({
  direction: z.enum(['LENDING', 'BORROWING']),
  contactId: z.string().trim().min(1, 'Select a contact.'),
  accountId: z.string().trim().min(1, 'Select an account.'),
  amountInput: z.string().trim().min(1, 'Enter principal amount.'),
  debtDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid debt date.')
    .transform((v) => v as LocalDate),
  hasDueDate: z.boolean(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid due date.')
    .transform((v) => v as LocalDate),
  note: z.string().max(500),
});

const DIRECTION_OPTIONS: readonly { value: DebtDirection; label: string }[] = [
  { value: 'LENDING', label: 'I Lent Money' },
  { value: 'BORROWING', label: 'I Borrowed' },
];

export function AddDebtSheet({
  visible,
  contacts,
  accounts,
  presetDirection = 'LENDING',
  presetContactId,
  onSaved,
  onClose,
  testID,
}: AddDebtSheetProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);
  const today = todayLocalDate();

  const activeContacts = useMemo(() => contacts.filter((c) => !c.isArchived), [contacts]);
  const eligibleAccounts = useMemo(
    () => accounts.filter((a) => !a.isArchived && a.accountType !== 'CREDIT_CARD'),
    [accounts]
  );

  const [extraContacts, setExtraContacts] = useState<ContactRecord[]>([]);
  const [quickContactOpen, setQuickContactOpen] = useState(false);

  const mergedContacts = useMemo(() => {
    const map = new Map<string, ContactRecord>();
    for (const c of activeContacts) map.set(c.id, c);
    for (const c of extraContacts) map.set(c.id, c);
    return Array.from(map.values());
  }, [activeContacts, extraContacts]);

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
  } = useControlledForm<DebtFormValues>(
    {
      direction: presetDirection,
      contactId: presetContactId ?? '',
      accountId: eligibleAccounts[0]?.id ?? '',
      amountInput: '',
      debtDate: today,
      hasDueDate: false,
      dueDate: today,
      note: '',
    },
    debtFormSchema
  );

  useEffect(() => {
    if (!visible) return;
    resetForm({
      direction: presetDirection,
      contactId: presetContactId ?? mergedContacts[0]?.id ?? '',
      accountId: eligibleAccounts[0]?.id ?? '',
      amountInput: '',
      debtDate: today,
      hasDueDate: false,
      dueDate: today,
      note: '',
    });
  }, [eligibleAccounts, mergedContacts, presetContactId, presetDirection, resetForm, today, visible]);

  const selectedAccount = useMemo(
    () => eligibleAccounts.find((a) => a.id === values.accountId) ?? null,
    [eligibleAccounts, values.accountId]
  );
  const currencyCode = selectedAccount?.currencyCode ?? regional.reportingCurrencyCode;

  const handleSave = async () => {
    if (submitting) return;
    if (!validateAll()) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      const decimals = getCurrencyMinorUnitsDecimals(currencyCode);
      const principalMinor = toMoneyMinorUnits(
        parseMajorAmountToMinorUnits(values.amountInput, decimals, false)
      );
      if (principalMinor <= 0) {
        setSubmitError('Principal amount must be greater than zero.');
        return;
      }

      const created = await getAppContainer().ledger.debtUseCases.createDebt({
        contactId: values.contactId,
        direction: values.direction,
        principalMinor,
        accountId: values.accountId,
        debtDate: values.debtDate,
        dueDate: values.hasDueDate ? values.dueDate : null,
        note: values.note.trim() || null,
      });
      onSaved(created);
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save debt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <BottomSheetModal
        testID={testID}
        visible={visible}
        title="Record Debt"
        subtitle={`Principal inherits ${currencyCode} from chosen account`}
        onClose={onClose}
      >
        <View style={styles.formGap}>
          {submitError ? (
            <StateBanner kind="error" title="Could not save debt" description={submitError} />
          ) : null}

          <SegmentedControl
            testID="debt-direction-segment"
            options={DIRECTION_OPTIONS}
            value={values.direction}
            onChange={(d) => setField('direction', d)}
          />

          <View style={styles.contactSection}>
            <View style={styles.contactHeader}>
              <Text style={{ color: tokens.colors.textSecondary, fontSize: 13, fontWeight: '600' }}>
                Contact *
              </Text>
              <Pressable
                testID="debt-quick-add-contact-btn"
                accessibilityRole="button"
                onPress={() => setQuickContactOpen(true)}
              >
                <Text style={{ color: tokens.colors.primary, fontSize: 13, fontWeight: '700' }}>
                  + New Contact
                </Text>
              </Pressable>
            </View>
            <View style={styles.chipWrap}>
              {mergedContacts.map((c) => {
                const selected = c.id === values.contactId;
                return (
                  <Pressable
                    key={c.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setField('contactId', c.id)}
                    style={[
                      styles.chip,
                      {
                        borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                        backgroundColor: selected
                          ? tokens.colors.primarySoft
                          : tokens.colors.surfaceAlt,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? tokens.colors.primary : tokens.colors.textPrimary,
                        fontSize: 13,
                        fontWeight: selected ? '700' : '500',
                      }}
                    >
                      {c.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {errors.contactId ? (
              <Text style={{ color: tokens.colors.error, fontSize: 12 }}>{errors.contactId}</Text>
            ) : null}
          </View>

          <AmountInput
            testID="debt-principal-input"
            label="Principal Amount"
            value={values.amountInput}
            onChangeText={(t) => setField('amountInput', t)}
            currencyCode={currencyCode}
            error={errors.amountInput}
            variant="hero"
          />

          <AccountSelectorField
            testID="debt-account-picker"
            label={values.direction === 'LENDING' ? 'Paid From Account' : 'Deposited Into Account'}
            accounts={accounts}
            allowedTypes={['BANK', 'WALLET']}
            selectedAccountId={values.accountId || null}
            onSelectAccount={(acc) => setField('accountId', acc.id)}
            errorText={errors.accountId}
          />

          <DatePickerField
            label="Debt Date"
            value={values.debtDate}
            dateFormat={regional.dateFormat}
            onChange={(d) => setField('debtDate', d)}
          />

          <AppSwitch
            label="Set Due Date Reminder"
            value={values.hasDueDate}
            onValueChange={(v) => setField('hasDueDate', v)}
          />

          {values.hasDueDate ? (
            <DatePickerField
              label="Due Date"
              value={values.dueDate}
              minDate={values.debtDate}
              dateFormat={regional.dateFormat}
              onChange={(d) => setField('dueDate', d)}
            />
          ) : null}

          <AppInput
            label="Note (Optional)"
            multiline
            maxLength={500}
            value={values.note}
            onChangeText={(t) => setField('note', t)}
          />

          <AppButton
            testID="save-debt-btn"
            title="Save Debt"
            loading={submitting}
            onPress={handleSave}
            fullWidth
          />
        </View>
      </BottomSheetModal>

      <AddContactSheet
        visible={quickContactOpen}
        onSaved={(c) => {
          setExtraContacts((prev) => [...prev, c]);
          setField('contactId', c.id);
        }}
        onClose={() => setQuickContactOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  formGap: { gap: 12, paddingBottom: 16 },
  contactSection: { gap: 8 },
  contactHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
});
