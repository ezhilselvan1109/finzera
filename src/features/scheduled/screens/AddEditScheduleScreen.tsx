import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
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
import type { UserEditableTxType } from '@features/transactions/domain/TransactionPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AmountInput,
  AppButton,
  AppInput,
  AppSwitch,
  DatePickerField,
  FilterChipGroup,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import type { ScheduleExecutionMode, ScheduleFrequency } from '../domain/RecurrencePolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'AddEditSchedule'>;

type ScheduleFormValues = {
  readonly txType: UserEditableTxType;
  readonly title: string;
  readonly amountInput: string;
  readonly accountId: string;
  readonly toAccountId: string;
  readonly categoryId: string;
  readonly subcategoryId: string;
  readonly frequency: ScheduleFrequency;
  readonly intervalCountInput: string;
  readonly startDate: LocalDate;
  readonly hasEndDate: boolean;
  readonly endDate: LocalDate;
  readonly executionMode: ScheduleExecutionMode;
  readonly reminderDaysInput: string;
  readonly notes: string;
};

const scheduleFormSchema = z.object({
  txType: z.enum(['EXPENSE', 'INCOME', 'TRANSFER']),
  title: z
    .string()
    .trim()
    .min(1, 'Enter a schedule title.')
    .max(100, 'Title must be 100 characters or fewer.'),
  amountInput: z.string().trim().min(1, 'Enter an amount.'),
  accountId: z.string().trim().min(1, 'Select an account.'),
  toAccountId: z.string(),
  categoryId: z.string(),
  subcategoryId: z.string(),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM']),
  intervalCountInput: z.string().trim().min(1),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date.')
    .transform((v) => v as LocalDate),
  hasEndDate: z.boolean(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date.')
    .transform((v) => v as LocalDate),
  executionMode: z.enum(['AUTO_POST', 'REMINDER_ONLY']),
  reminderDaysInput: z.string(),
  notes: z.string().max(500),
});

const TX_TYPES: readonly { value: UserEditableTxType; label: string }[] = [
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'INCOME', label: 'Income' },
  { value: 'TRANSFER', label: 'Transfer' },
];

const FREQ_OPTIONS: readonly { value: ScheduleFrequency; label: string }[] = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'YEARLY', label: 'Yearly' },
  { value: 'CUSTOM', label: 'Custom Days' },
];

const EXEC_MODES: readonly { value: ScheduleExecutionMode; label: string }[] = [
  { value: 'AUTO_POST', label: 'Auto-Post (09:00)' },
  { value: 'REMINDER_ONLY', label: 'Reminder Only' },
];

export function AddEditScheduleScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const params = route.params ?? {};
  const scheduleId = params.scheduleId;
  const isEditing = Boolean(scheduleId);
  const regional = useSessionStore((s) => s.preferences.regional);
  const today = todayLocalDate();

  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [expenseTree, setExpenseTree] = useState<CategoryTreeNode[]>([]);
  const [incomeTree, setIncomeTree] = useState<CategoryTreeNode[]>([]);
  const [allCategoriesMap, setAllCategoriesMap] = useState<ReadonlyMap<string, CategoryRecord>>(
    () => new Map()
  );
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);

  const initialCurrency = regional.reportingCurrencyCode;
  const initialAmtText =
    params.presetAmountMinor !== undefined
      ? formatMinorUnitsPlainInput(
          toMoneyMinorUnits(params.presetAmountMinor),
          getCurrencyMinorUnitsDecimals(initialCurrency)
        )
      : '';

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
  } = useControlledForm<ScheduleFormValues>(
    {
      txType: params.presetTxType ?? 'EXPENSE',
      title: params.presetTitle ?? '',
      amountInput: initialAmtText,
      accountId: params.presetAccountId ?? '',
      toAccountId: params.presetToAccountId ?? '',
      categoryId: params.presetCategoryId ?? '',
      subcategoryId: params.presetSubcategoryId ?? '',
      frequency: 'MONTHLY',
      intervalCountInput: '1',
      startDate: today,
      hasEndDate: false,
      endDate: today,
      executionMode: 'AUTO_POST',
      reminderDaysInput: '1',
      notes: params.presetNotes ?? '',
    },
    scheduleFormSchema
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const ledger = getAppContainer().ledger;
        const [accList, expTree, incTree, flatCats] = await Promise.all([
          ledger.accountUseCases.listAccounts({ includeArchived: true }),
          ledger.categoryUseCases.listCategoryTree('EXPENSE', false),
          ledger.categoryUseCases.listCategoryTree('INCOME', false),
          ledger.categoryUseCases.listCategories({ includeArchived: true }),
        ]);

        if (!active) return;
        setAccounts(accList);
        setExpenseTree(expTree);
        setIncomeTree(incTree);
        setAllCategoriesMap(new Map(flatCats.map((c) => [c.id, c])));

        if (scheduleId) {
          const details = await ledger.scheduledUseCases.getScheduleDetails(scheduleId);
          if (!active) return;
          const sch = details.schedule;
          resetForm({
            txType: sch.txType,
            title: sch.title,
            amountInput: formatMinorUnitsPlainInput(
              sch.amountMinor,
              getCurrencyMinorUnitsDecimals(sch.currencyCode)
            ),
            accountId: sch.accountId,
            toAccountId: sch.toAccountId ?? '',
            categoryId: sch.categoryId ?? '',
            subcategoryId: sch.subcategoryId ?? '',
            frequency: sch.frequency,
            intervalCountInput: String(sch.intervalCount),
            startDate: sch.startDate,
            hasEndDate: sch.endDate !== null,
            endDate: sch.endDate ?? sch.startDate,
            executionMode: sch.executionMode,
            reminderDaysInput: String(sch.reminderDaysBefore),
            notes: sch.notes ?? '',
          });
        } else if (!params.presetAccountId && accList.length > 0) {
          const firstActive = accList.find((a) => !a.isArchived);
          if (firstActive) {
            setField('accountId', firstActive.id);
          }
        }
      } catch (error) {
        if (active) {
          setSubmitError(
            error instanceof Error ? error.message : 'Unable to load schedule form.'
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [params.presetAccountId, resetForm, scheduleId, setField, setSubmitError]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === values.accountId) ?? null,
    [accounts, values.accountId]
  );

  const destinationAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.id !== values.accountId &&
          (!selectedAccount || a.currencyCode === selectedAccount.currencyCode)
      ),
    [accounts, selectedAccount, values.accountId]
  );

  const activeCurrency = selectedAccount?.currencyCode ?? regional.reportingCurrencyCode;
  const activeTree = values.txType === 'INCOME' ? incomeTree : expenseTree;

  const selectedCategoryLabel = useMemo(() => {
    const cat = values.categoryId ? allCategoriesMap.get(values.categoryId) : undefined;
    const sub = values.subcategoryId ? allCategoriesMap.get(values.subcategoryId) : undefined;
    if (!cat) return 'Tap to choose category';
    return sub ? `${cat.name} / ${sub.name}` : cat.name;
  }, [allCategoriesMap, values.categoryId, values.subcategoryId]);

  const handleSave = async () => {
    if (submitting) return;
    if (!validateAll()) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      const decimals = getCurrencyMinorUnitsDecimals(activeCurrency);
      const amountMinor = toMoneyMinorUnits(
        parseMajorAmountToMinorUnits(values.amountInput, decimals, false)
      );
      if (amountMinor <= 0) {
        setSubmitError('Amount must be greater than zero.');
        return;
      }

      const intervalCount = Number.parseInt(values.intervalCountInput, 10);
      if (!Number.isInteger(intervalCount) || intervalCount < 1) {
        setSubmitError('Interval count must be a whole number >= 1.');
        return;
      }

      const reminderDaysBefore = values.reminderDaysInput.trim()
        ? Number.parseInt(values.reminderDaysInput, 10)
        : 0;
      if (!Number.isInteger(reminderDaysBefore) || reminderDaysBefore < 0) {
        setSubmitError('Reminder days before must be 0 or greater.');
        return;
      }

      const payload = {
        title: values.title,
        txType: values.txType,
        amountMinor,
        accountId: values.accountId,
        toAccountId: values.txType === 'TRANSFER' ? values.toAccountId : null,
        categoryId: values.txType !== 'TRANSFER' ? values.categoryId : null,
        subcategoryId:
          values.txType !== 'TRANSFER' && values.subcategoryId ? values.subcategoryId : null,
        frequency: values.frequency,
        intervalCount,
        startDate: values.startDate,
        endDate: values.hasEndDate ? values.endDate : null,
        executionMode: values.executionMode,
        reminderDaysBefore,
        notes: values.notes.trim() || null,
      };

      const { scheduledUseCases } = getAppContainer().ledger;
      if (scheduleId) {
        await scheduledUseCases.updateSchedule(scheduleId, payload);
      } else {
        await scheduledUseCases.createSchedule(payload);
      }
      navigation.goBack();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to save schedule.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="add-edit-schedule-header"
        title={isEditing ? 'Edit Schedule' : 'New Schedule'}
        subtitle="Recurring schedule rule"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface
        keyboardAware
        overlapHeader={false}
        contentContainerStyle={styles.scrollContent}
      >
        {submitError ? (
          <StateBanner kind="error" title="Could not save schedule" description={submitError} />
        ) : null}

        <ListCard>
          <View style={styles.formGap}>
            <SegmentedControl
              testID="schedule-tx-type"
              options={TX_TYPES}
              value={values.txType}
              onChange={(nextType) => {
                setField('txType', nextType);
                setField('categoryId', '');
                setField('subcategoryId', '');
                setField('toAccountId', '');
              }}
            />

            <AppInput
              testID="schedule-title-input"
              label="Title"
              placeholder="e.g., Home Rent or Salary"
              value={values.title}
              onChangeText={(t) => setField('title', t)}
              error={errors.title}
              maxLength={100}
              required
            />

            <AmountInput
              testID="schedule-amount-input"
              label="Scheduled Amount"
              value={values.amountInput}
              onChangeText={(t) => setField('amountInput', t)}
              currencyCode={activeCurrency}
              error={errors.amountInput}
              variant="hero"
            />

            <AccountSelectorField
              testID="schedule-account-picker"
              label={values.txType === 'TRANSFER' ? 'From Account' : 'Account'}
              accounts={accounts}
              selectedAccountId={values.accountId || null}
              onSelectAccount={(acc) => {
                setField('accountId', acc.id);
                if (values.toAccountId === acc.id) {
                  setField('toAccountId', '');
                }
              }}
              errorText={errors.accountId}
            />

            {values.txType === 'TRANSFER' ? (
              <AccountSelectorField
                testID="schedule-to-account-picker"
                label="To Account (Same Currency)"
                accounts={destinationAccounts}
                selectedAccountId={values.toAccountId || null}
                onSelectAccount={(acc) => setField('toAccountId', acc.id)}
              />
            ) : (
              <Pressable
                testID="schedule-category-picker"
                accessibilityRole="button"
                onPress={() => setCategorySheetOpen(true)}
                style={[
                  styles.pickerField,
                  {
                    backgroundColor: tokens.colors.surfaceAlt,
                    borderColor: tokens.colors.border,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text style={{ color: tokens.colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  Category *
                </Text>
                <Text
                  style={{
                    color: values.categoryId
                      ? tokens.colors.textPrimary
                      : tokens.colors.textMuted,
                    fontSize: 15,
                    fontWeight: '600',
                  }}
                >
                  {selectedCategoryLabel}
                </Text>
              </Pressable>
            )}
          </View>
        </ListCard>

        <ListCard>
          <SectionHeader title="Recurrence & Timing" />
          <View style={styles.formGap}>
            <FilterChipGroup
              testID="schedule-frequency-chips"
              options={FREQ_OPTIONS}
              value={values.frequency}
              onChange={(f) => setField('frequency', f)}
            />

            <AppInput
              testID="schedule-interval-input"
              label={
                values.frequency === 'CUSTOM'
                  ? 'Every N Days'
                  : `Repeat Every N (${values.frequency.toLowerCase()})`
              }
              keyboardType="number-pad"
              value={values.intervalCountInput}
              onChangeText={(t) => setField('intervalCountInput', t.replace(/[^0-9]/g, ''))}
              error={errors.intervalCountInput}
            />

            <DatePickerField
              testID="schedule-start-date"
              label="Start / First Due Date"
              value={values.startDate}
              dateFormat={regional.dateFormat}
              onChange={(d) => setField('startDate', d)}
            />

            <AppSwitch
              label="Set End Date"
              description="Stop scheduling after this inclusive date."
              value={values.hasEndDate}
              onValueChange={(v) => setField('hasEndDate', v)}
            />

            {values.hasEndDate ? (
              <DatePickerField
                testID="schedule-end-date"
                label="End Date"
                value={values.endDate}
                minDate={values.startDate}
                dateFormat={regional.dateFormat}
                onChange={(d) => setField('endDate', d)}
              />
            ) : null}
          </View>
        </ListCard>

        <ListCard>
          <SectionHeader title="Execution Mode & Alerts" />
          <View style={styles.formGap}>
            <SegmentedControl
              testID="schedule-execution-mode"
              options={EXEC_MODES}
              value={values.executionMode}
              onChange={(m) => setField('executionMode', m)}
            />

            <AppInput
              testID="schedule-reminder-days-input"
              label="Notify Days Before Due (0–30)"
              keyboardType="number-pad"
              value={values.reminderDaysInput}
              onChangeText={(t) => setField('reminderDaysInput', t.replace(/[^0-9]/g, ''))}
            />

            <AppInput
              testID="schedule-notes-input"
              label="Notes (Optional)"
              multiline
              maxLength={500}
              value={values.notes}
              onChangeText={(t) => setField('notes', t)}
            />
          </View>
        </ListCard>

        <AppButton
          testID="save-schedule-btn"
          title={isEditing ? 'Save Schedule Changes' : 'Create Schedule'}
          loading={submitting}
          onPress={handleSave}
          fullWidth
        />
      </PageSurface>

      {values.txType !== 'TRANSFER' ? (
        <CategorySelectorSheet
          visible={categorySheetOpen}
          txType={values.txType}
          tree={activeTree}
          selectedCategoryId={values.categoryId || null}
          selectedSubcategoryId={values.subcategoryId || null}
          onSelect={(sel) => {
            setField('categoryId', sel.categoryId);
            setField('subcategoryId', sel.subcategoryId ?? '');
            setCategorySheetOpen(false);
          }}
          onClose={() => setCategorySheetOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 40 },
  formGap: { gap: 12 },
  pickerField: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
    minHeight: 56,
  },
});
