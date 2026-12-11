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
import { formatMinorUnitsPlainInput } from '@features/accounts/domain/AccountPolicy';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AmountInput,
  AppButton,
  AppIcon,
  AppInput,
  AppSwitch,
  DatePickerField,
  GradientHeader,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import type { BudgetPeriodType } from '../domain/BudgetPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'AddEditBudget'>;

type BudgetFormValues = {
  readonly name: string;
  readonly limitAmountInput: string;
  readonly periodType: BudgetPeriodType;
  readonly startDate: LocalDate;
  readonly endDate: LocalDate;
  readonly isOverall: boolean;
  readonly categoryIds: readonly string[];
  readonly alert50: boolean;
  readonly alert75: boolean;
  readonly alert90: boolean;
  readonly alert100: boolean;
};

const budgetFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a budget name.')
    .max(60, 'Budget name must be 60 characters or fewer.'),
  limitAmountInput: z.string().trim().min(1, 'Enter a budget limit amount.'),
  periodType: z.enum(['WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM']),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date.')
    .transform((v) => v as LocalDate),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date.')
    .transform((v) => v as LocalDate),
  isOverall: z.boolean(),
  categoryIds: z.array(z.string()),
  alert50: z.boolean(),
  alert75: z.boolean(),
  alert90: z.boolean(),
  alert100: z.boolean(),
});

const PERIOD_OPTIONS: readonly { value: BudgetPeriodType; label: string }[] = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'YEARLY', label: 'Yearly' },
  { value: 'CUSTOM', label: 'Custom' },
];

export function AddEditBudgetScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const budgetId = route.params?.budgetId;
  const isEditing = Boolean(budgetId);
  const regional = useSessionStore((s) => s.preferences.regional);

  const [expenseCategories, setExpenseCategories] = useState<CategoryRecord[]>([]);
  const [categorySearch, setCategorySearch] = useState('');

  const today = todayLocalDate();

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
  } = useControlledForm<BudgetFormValues>(
    {
      name: '',
      limitAmountInput: '',
      periodType: 'MONTHLY',
      startDate: today,
      endDate: today,
      isOverall: true,
      categoryIds: [],
      alert50: true,
      alert75: true,
      alert90: true,
      alert100: true,
    },
    budgetFormSchema
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const container = getAppContainer().ledger;
        const allCategories = await container.categoryUseCases.listCategories({
          includeArchived: true,
        });
        let selectedExistingIds = new Set<string>();

        if (budgetId) {
          const existing = await container.budgetUseCases.getBudgetById(budgetId);
          if (existing && active) {
            selectedExistingIds = new Set(existing.categoryIds);
            resetForm({
              name: existing.name,
              limitAmountInput: formatMinorUnitsPlainInput(
                existing.limitMinor,
                getCurrencyMinorUnitsDecimals(regional.reportingCurrencyCode)
              ),
              periodType: existing.periodType,
              startDate: existing.startDate,
              endDate: existing.endDate ?? existing.startDate,
              isOverall: existing.categoryIds.length === 0,
              categoryIds: [...existing.categoryIds],
              alert50: existing.alert50,
              alert75: existing.alert75,
              alert90: existing.alert90,
              alert100: existing.alert100,
            });
          }
        }

        if (active) {
          setExpenseCategories(
            allCategories.filter(
              (c) =>
                c.txType === 'EXPENSE' &&
                (!c.isArchived || selectedExistingIds.has(c.id))
            )
          );
        }
      } catch (error) {
        if (active) {
          setSubmitError(
            error instanceof Error ? error.message : 'Unable to load budget form.'
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [budgetId, regional.reportingCurrencyCode, resetForm, setSubmitError]);

  const visibleCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return expenseCategories.filter((c) => !q || c.name.toLowerCase().includes(q));
  }, [categorySearch, expenseCategories]);

  const toggleCategory = (catId: string) => {
    const exists = values.categoryIds.includes(catId);
    const next = exists
      ? values.categoryIds.filter((id) => id !== catId)
      : [...values.categoryIds, catId];
    setField('isOverall', next.length === 0);
    setField('categoryIds', next);
  };

  const handleSave = async () => {
    if (submitting) return;
    if (!validateAll()) return;

    try {
      setSubmitting(true);
      setSubmitError(null);
      const decimals = getCurrencyMinorUnitsDecimals(regional.reportingCurrencyCode);
      const limitMinor = toMoneyMinorUnits(
        parseMajorAmountToMinorUnits(values.limitAmountInput, decimals, false)
      );
      if (limitMinor <= 0) {
        setSubmitError('Budget limit must be greater than zero.');
        return;
      }
      if (!values.isOverall && values.categoryIds.length === 0) {
        setSubmitError('Select at least one expense category or switch to Overall Budget.');
        return;
      }

      const payload = {
        name: values.name,
        limitMinor,
        periodType: values.periodType,
        startDate: values.startDate,
        endDate: values.periodType === 'CUSTOM' ? values.endDate : null,
        categoryIds: values.isOverall ? [] : values.categoryIds,
        alert50: values.alert50,
        alert75: values.alert75,
        alert90: values.alert90,
        alert100: values.alert100,
      };

      const { budgetUseCases } = getAppContainer().ledger;
      if (budgetId) {
        await budgetUseCases.updateBudget(budgetId, payload);
      } else {
        await budgetUseCases.createBudget(payload);
      }
      navigation.goBack();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Unable to save budget.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="add-edit-budget-header"
        title={isEditing ? 'Edit Budget' : 'Create Budget'}
        subtitle={`Limit evaluated in ${regional.reportingCurrencyCode}`}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface
        keyboardAware
        overlapHeader={false}
        contentContainerStyle={styles.scrollContent}
      >
        {submitError ? (
          <StateBanner kind="error" title="Could not save budget" description={submitError} />
        ) : null}

        <ListCard>
          <View style={styles.formGap}>
            <AppInput
              testID="budget-name-input"
              label="Budget Name"
              placeholder="e.g., Monthly Food & Dining"
              value={values.name}
              onChangeText={(text) => setField('name', text)}
              error={errors.name}
              maxLength={60}
              required
            />

            <AmountInput
              testID="budget-limit-input"
              label="Period Spending Limit"
              value={values.limitAmountInput}
              onChangeText={(raw) => setField('limitAmountInput', raw)}
              currencyCode={regional.reportingCurrencyCode}
              error={errors.limitAmountInput}
              variant="hero"
            />

            <Text style={{ color: tokens.colors.textSecondary, fontSize: 13, fontWeight: '600' }}>
              Budget Period (Non-Rollover)
            </Text>
            <SegmentedControl
              testID="budget-period-type"
              options={PERIOD_OPTIONS}
              value={values.periodType}
              onChange={(next) => setField('periodType', next)}
            />

            <DatePickerField
              testID="budget-start-date"
              label={values.periodType === 'CUSTOM' ? 'Custom Start Date' : 'Effective Start Date'}
              value={values.startDate}
              dateFormat={regional.dateFormat}
              onChange={(d) => setField('startDate', d)}
            />

            {values.periodType === 'CUSTOM' ? (
              <DatePickerField
                testID="budget-end-date"
                label="Custom End Date"
                value={values.endDate}
                minDate={values.startDate}
                dateFormat={regional.dateFormat}
                onChange={(d) => setField('endDate', d)}
              />
            ) : null}
          </View>
        </ListCard>

        <ListCard>
          <SectionHeader
            title="Budget Scope"
            subtitle={
              values.isOverall
                ? 'Tracks all Expense categories'
                : `${values.categoryIds.length} category selected`
            }
          />
          <AppSwitch
            testID="budget-overall-switch"
            label="Overall Budget (All Expense Categories)"
            description="Disable to target one or more specific Expense categories."
            value={values.isOverall}
            onValueChange={(checked) => {
              setField('isOverall', checked);
              if (checked) {
                setField('categoryIds', []);
              }
            }}
          />

          {!values.isOverall ? (
            <View style={styles.categoryPickerBox}>
              {expenseCategories.length > 6 ? (
                <AppInput
                  label="Filter Expense Categories"
                  placeholder="Search categories..."
                  value={categorySearch}
                  onChangeText={setCategorySearch}
                />
              ) : null}
              <View style={styles.chipWrap}>
                {visibleCategories.map((cat) => {
                  const selected = values.categoryIds.includes(cat.id);
                  return (
                    <Pressable
                      key={cat.id}
                      testID={`budget-cat-chip-${cat.id}`}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      onPress={() => toggleCategory(cat.id)}
                      style={[
                        styles.catChip,
                        {
                          borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                          backgroundColor: selected
                            ? tokens.colors.primarySoft
                            : tokens.colors.surfaceAlt,
                          borderRadius: tokens.radius.pill,
                        },
                      ]}
                    >
                      <AppIcon
                        name={selected ? 'check' : 'tag'}
                        size={14}
                        color={selected ? tokens.colors.primary : tokens.colors.textSecondary}
                      />
                      <Text
                        style={{
                          color: selected ? tokens.colors.primary : tokens.colors.textPrimary,
                          fontSize: 13,
                          fontWeight: selected ? '700' : '500',
                        }}
                      >
                        {cat.name}
                        {cat.isArchived ? ' (Archived)' : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </ListCard>

        <ListCard>
          <SectionHeader
            title="Threshold Alerts"
            subtitle="Local-only deduplicated inbox notifications per period"
          />
          <AppSwitch
            label="Alert at 50% spent"
            value={values.alert50}
            onValueChange={(v) => setField('alert50', v)}
          />
          <AppSwitch
            label="Alert at 75% spent"
            value={values.alert75}
            onValueChange={(v) => setField('alert75', v)}
          />
          <AppSwitch
            label="Alert at 90% spent"
            value={values.alert90}
            onValueChange={(v) => setField('alert90', v)}
          />
          <AppSwitch
            label="Alert at 100% (Over Budget)"
            value={values.alert100}
            onValueChange={(v) => setField('alert100', v)}
          />
        </ListCard>

        <AppButton
          testID="save-budget-btn"
          title={isEditing ? 'Save Budget Changes' : 'Create Budget'}
          loading={submitting}
          onPress={handleSave}
          fullWidth
        />
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 40,
  },
  formGap: {
    gap: 12,
  },
  categoryPickerBox: {
    gap: 10,
    marginTop: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
  },
});
