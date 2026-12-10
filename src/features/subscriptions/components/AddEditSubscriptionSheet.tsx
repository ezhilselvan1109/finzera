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
import {
  formatMinorUnitsPlainInput,
  type AccountRecord,
} from '@features/accounts/domain/AccountPolicy';
import { CategorySelectorSheet } from '@features/categories/components/CategorySelectorSheet';
import type { CategoryRecord, CategoryTreeNode } from '@features/categories/domain/CategoryPolicy';
import type { ScheduleExecutionMode } from '@features/scheduled/domain/RecurrencePolicy';
import {
  AmountInput,
  AppButton,
  AppInput,
  BottomSheetModal,
  DatePickerField,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import type {
  SubscriptionBillingCycle,
  SubscriptionRecord,
} from '../domain/SubscriptionPolicy';

export interface AddEditSubscriptionSheetProps {
  readonly visible: boolean;
  readonly existingSubscription?: SubscriptionRecord | null;
  readonly accounts: readonly AccountRecord[];
  readonly expenseTree: readonly CategoryTreeNode[];
  readonly allCategoriesMap: ReadonlyMap<string, CategoryRecord>;
  readonly onSaved: () => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

type SubscriptionFormValues = {
  readonly serviceName: string;
  readonly amountInput: string;
  readonly billingCycle: SubscriptionBillingCycle;
  readonly accountId: string;
  readonly categoryId: string;
  readonly nextBillingDate: LocalDate;
  readonly executionMode: ScheduleExecutionMode;
  readonly reminderDaysInput: string;
  readonly notes: string;
};

const subscriptionFormSchema = z.object({
  serviceName: z
    .string()
    .trim()
    .min(1, 'Enter service name.')
    .max(80, 'Service name must be 80 characters or fewer.'),
  amountInput: z.string().trim().min(1, 'Enter billing amount.'),
  billingCycle: z.enum(['WEEKLY', 'MONTHLY', 'YEARLY']),
  accountId: z.string().trim().min(1, 'Select an account.'),
  categoryId: z.string().trim().min(1, 'Select an Expense category.'),
  nextBillingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid billing date.')
    .transform((v) => v as LocalDate),
  executionMode: z.enum(['AUTO_POST', 'REMINDER_ONLY']),
  reminderDaysInput: z.string(),
  notes: z.string().max(500),
});

const CYCLE_OPTIONS: readonly { value: SubscriptionBillingCycle; label: string }[] = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly' },
];

const MODE_OPTIONS: readonly { value: ScheduleExecutionMode; label: string }[] = [
  { value: 'REMINDER_ONLY', label: 'Reminder Alert' },
  { value: 'AUTO_POST', label: 'Auto-Post Expense' },
];

export function AddEditSubscriptionSheet({
  visible,
  existingSubscription,
  accounts,
  expenseTree,
  allCategoriesMap,
  onSaved,
  onClose,
  testID,
}: AddEditSubscriptionSheetProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);
  const today = todayLocalDate();
  const isEditing = Boolean(existingSubscription);
  const [catSheetOpen, setCatSheetOpen] = useState(false);

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);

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
  } = useControlledForm<SubscriptionFormValues>(
    {
      serviceName: '',
      amountInput: '',
      billingCycle: 'MONTHLY',
      accountId: activeAccounts[0]?.id ?? '',
      categoryId: '',
      nextBillingDate: today,
      executionMode: 'REMINDER_ONLY',
      reminderDaysInput: '2',
      notes: '',
    },
    subscriptionFormSchema
  );

  useEffect(() => {
    if (!visible) return;
    if (existingSubscription) {
      resetForm({
        serviceName: existingSubscription.serviceName,
        amountInput: formatMinorUnitsPlainInput(
          existingSubscription.amountMinor,
          getCurrencyMinorUnitsDecimals(existingSubscription.currencyCode)
        ),
        billingCycle: existingSubscription.billingCycle,
        accountId: existingSubscription.accountId,
        categoryId: existingSubscription.categoryId,
        nextBillingDate: existingSubscription.nextBillingDate,
        executionMode: 'REMINDER_ONLY',
        reminderDaysInput: String(existingSubscription.reminderDaysBefore),
        notes: existingSubscription.notes ?? '',
      });
    } else {
      resetForm({
        serviceName: '',
        amountInput: '',
        billingCycle: 'MONTHLY',
        accountId: activeAccounts[0]?.id ?? '',
        categoryId: '',
        nextBillingDate: today,
        executionMode: 'REMINDER_ONLY',
        reminderDaysInput: '2',
        notes: '',
      });
    }
  }, [activeAccounts, existingSubscription, resetForm, today, visible]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === values.accountId) ?? null,
    [accounts, values.accountId]
  );
  const currencyCode = selectedAccount?.currencyCode ?? regional.reportingCurrencyCode;

  const selectedCatLabel = useMemo(() => {
    const c = values.categoryId ? allCategoriesMap.get(values.categoryId) : undefined;
    return c ? c.name : 'Tap to choose category';
  }, [allCategoriesMap, values.categoryId]);

  const handleSave = async () => {
    if (submitting) return;
    if (!validateAll()) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      const decimals = getCurrencyMinorUnitsDecimals(currencyCode);
      const amountMinor = toMoneyMinorUnits(
        parseMajorAmountToMinorUnits(values.amountInput, decimals, false)
      );
      if (amountMinor <= 0) {
        setSubmitError('Subscription amount must be greater than zero.');
        return;
      }
      const reminderDaysBefore = values.reminderDaysInput.trim()
        ? Number.parseInt(values.reminderDaysInput, 10)
        : 2;

      const { subscriptionUseCases } = getAppContainer().ledger;
      if (existingSubscription) {
        await subscriptionUseCases.updateSubscription(existingSubscription.id, {
          serviceName: values.serviceName,
          amountMinor,
          billingCycle: values.billingCycle,
          accountId: values.accountId,
          categoryId: values.categoryId,
          nextBillingDate: values.nextBillingDate,
          reminderDaysBefore,
          notes: values.notes.trim() || null,
        });
      } else {
        await subscriptionUseCases.createSubscription({
          serviceName: values.serviceName,
          amountMinor,
          billingCycle: values.billingCycle,
          accountId: values.accountId,
          categoryId: values.categoryId,
          nextBillingDate: values.nextBillingDate,
          reminderDaysBefore,
          notes: values.notes.trim() || null,
          createLinkedSchedule: true,
          executionMode: values.executionMode,
        });
      }
      onSaved();
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Unable to save subscription.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <BottomSheetModal
        testID={testID}
        visible={visible}
        title={isEditing ? 'Edit Subscription' : 'Add Subscription'}
        subtitle="Automatically creates a linked recurring schedule"
        onClose={onClose}
      >
        <View style={styles.formGap}>
          {submitError ? (
            <StateBanner kind="error" title="Could not save subscription" description={submitError} />
          ) : null}

          <AppInput
            testID="subscription-name-input"
            label="Service Name"
            placeholder="e.g., Netflix, iCloud, Spotify"
            value={values.serviceName}
            onChangeText={(t) => setField('serviceName', t)}
            error={errors.serviceName}
            maxLength={80}
            required
          />

          <SegmentedControl
            testID="subscription-cycle-segment"
            options={CYCLE_OPTIONS}
            value={values.billingCycle}
            onChange={(c) => setField('billingCycle', c)}
          />

          <AmountInput
            testID="subscription-amount-input"
            label="Recurring Amount"
            value={values.amountInput}
            onChangeText={(t) => setField('amountInput', t)}
            currencyCode={currencyCode}
            error={errors.amountInput}
            variant="hero"
          />

          <AccountSelectorField
            testID="subscription-account-picker"
            label="Payment Account"
            accounts={accounts}
            selectedAccountId={values.accountId || null}
            onSelectAccount={(acc) => setField('accountId', acc.id)}
            errorText={errors.accountId}
          />

          <Pressable
            testID="subscription-category-picker"
            accessibilityRole="button"
            onPress={() => setCatSheetOpen(true)}
            style={[
              styles.catPicker,
              {
                backgroundColor: tokens.colors.surfaceAlt,
                borderColor: errors.categoryId ? tokens.colors.error : tokens.colors.border,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text style={{ color: tokens.colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
              Expense Category *
            </Text>
            <Text
              style={{
                color: values.categoryId ? tokens.colors.textPrimary : tokens.colors.textMuted,
                fontSize: 15,
                fontWeight: '600',
              }}
            >
              {selectedCatLabel}
            </Text>
          </Pressable>

          <DatePickerField
            label="Next Billing Date"
            value={values.nextBillingDate}
            dateFormat={regional.dateFormat}
            onChange={(d) => setField('nextBillingDate', d)}
          />

          {!isEditing ? (
            <SegmentedControl
              options={MODE_OPTIONS}
              value={values.executionMode}
              onChange={(m) => setField('executionMode', m)}
            />
          ) : null}

          <AppInput
            label="Remind Days Before Billing"
            keyboardType="number-pad"
            value={values.reminderDaysInput}
            onChangeText={(t) => setField('reminderDaysInput', t.replace(/[^0-9]/g, ''))}
          />

          <AppInput
            label="Notes (Optional)"
            multiline
            maxLength={500}
            value={values.notes}
            onChangeText={(t) => setField('notes', t)}
          />

          <AppButton
            testID="save-subscription-btn"
            title={isEditing ? 'Save Changes' : 'Add Subscription'}
            loading={submitting}
            onPress={handleSave}
            fullWidth
          />
        </View>
      </BottomSheetModal>

      <CategorySelectorSheet
        visible={catSheetOpen}
        txType="EXPENSE"
        tree={expenseTree}
        selectedCategoryId={values.categoryId || null}
        onSelect={(sel) => {
          setField('categoryId', sel.categoryId);
          setCatSheetOpen(false);
        }}
        onClose={() => setCatSheetOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  formGap: { gap: 12, paddingBottom: 16 },
  catPicker: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
    minHeight: 56,
  },
});
