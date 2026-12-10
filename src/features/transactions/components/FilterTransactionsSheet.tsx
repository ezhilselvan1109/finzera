import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import type { TagRecord } from '@features/tags/domain/TagPolicy';
import {
  AmountInput,
  AppButton,
  AppSwitch,
  BottomSheetModal,
  DatePickerField,
  StateBanner,
} from '@shared/components';
import type { DateFormatOption } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { formatMinorUnitsForInput } from '../domain/TransactionPolicy';
import {
  EMPTY_TRANSACTION_FILTER_SPEC,
  validateFilterSpec,
  type TransactionFilterSpec,
} from '../domain/TransactionFilterPolicy';

export interface FilterTransactionsSheetProps {
  visible: boolean;
  value: TransactionFilterSpec;
  accounts: readonly AccountRecord[];
  categories: readonly CategoryRecord[];
  tags: readonly TagRecord[];
  reportingCurrencyCode: string;
  dateFormat: DateFormatOption;
  onApply: (next: TransactionFilterSpec) => void;
  onReset: () => void;
  onClose: () => void;
  testID?: string;
}

const TYPE_OPTIONS: readonly { value: 'EXPENSE' | 'INCOME' | 'TRANSFER'; label: string }[] = [
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'INCOME', label: 'Income' },
  { value: 'TRANSFER', label: 'Transfer' },
];

export function FilterTransactionsSheet({
  visible,
  value,
  accounts,
  categories,
  tags,
  reportingCurrencyCode,
  dateFormat,
  onApply,
  onReset,
  onClose,
  testID,
}: FilterTransactionsSheetProps) {
  const { tokens } = useAppTheme();

  const [txTypes, setTxTypes] = useState<('EXPENSE' | 'INCOME' | 'TRANSFER')[]>([]);
  const [useDateRange, setUseDateRange] = useState(false);
  const [fromDate, setFromDate] = useState<LocalDate>(todayLocalDate());
  const [toDate, setToDate] = useState<LocalDate>(todayLocalDate());
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');
  const [scheduledOnly, setScheduledOnly] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTxTypes([...value.txTypes]);
    const hasDates = Boolean(value.fromDate || value.toDate);
    setUseDateRange(hasDates);
    setFromDate(value.fromDate ?? todayLocalDate());
    setToDate(value.toDate ?? todayLocalDate());
    setAccountIds([...value.accountIds]);
    setCategoryIds([...value.categoryIds]);
    setTagIds([...value.tagIds]);
    setMinText(
      value.minAmountMinor !== null
        ? formatMinorUnitsForInput(value.minAmountMinor, reportingCurrencyCode)
        : ''
    );
    setMaxText(
      value.maxAmountMinor !== null
        ? formatMinorUnitsForInput(value.maxAmountMinor, reportingCurrencyCode)
        : ''
    );
    setScheduledOnly(value.includeScheduledOnly);
    setValidationError(null);
  }, [reportingCurrencyCode, value, visible]);

  const toggleItem = <T extends string>(list: readonly T[], item: T, setter: (next: T[]) => void) => {
    if (list.includes(item)) {
      setter(list.filter((v) => v !== item));
    } else {
      setter([...list, item]);
    }
  };

  const handleApply = () => {
    setValidationError(null);
    let minAmountMinor: MoneyMinorUnits | null = null;
    let maxAmountMinor: MoneyMinorUnits | null = null;
    try {
      const decimals = getCurrencyMinorUnitsDecimals(reportingCurrencyCode);
      if (minText.trim().length > 0) {
        minAmountMinor = parseMajorAmountToMinorUnits(minText.trim(), decimals, false);
      }
      if (maxText.trim().length > 0) {
        maxAmountMinor = parseMajorAmountToMinorUnits(maxText.trim(), decimals, false);
      }
      const nextSpec: TransactionFilterSpec = {
        txTypes,
        fromDate: useDateRange ? fromDate : null,
        toDate: useDateRange ? toDate : null,
        accountIds,
        categoryIds,
        tagIds,
        minAmountMinor,
        maxAmountMinor,
        includeScheduledOnly: scheduledOnly,
      };
      validateFilterSpec(nextSpec);
      onApply(nextSpec);
      onClose();
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Invalid filter criteria.');
    }
  };

  const handleReset = () => {
    setTxTypes([]);
    setUseDateRange(false);
    setAccountIds([]);
    setCategoryIds([]);
    setTagIds([]);
    setMinText('');
    setMaxText('');
    setScheduledOnly(false);
    setValidationError(null);
    onReset();
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="Filter Transactions"
      subtitle="Combine multiple facets cleanly"
      onClose={onClose}
      testID={testID ?? 'filter-transactions-sheet'}
      footer={
        <View style={styles.footerRow}>
          <View style={styles.half}>
            <AppButton
              testID="filter-reset-btn"
              title="Reset"
              variant="secondary"
              onPress={handleReset}
            />
          </View>
          <View style={styles.half}>
            <AppButton
              testID="filter-apply-btn"
              title="Apply Filters"
              onPress={handleApply}
            />
          </View>
        </View>
      }
    >
      <View style={styles.body}>
        {validationError ? (
          <StateBanner kind="error" title="Invalid filter range" description={validationError} />
        ) : null}

        <View style={styles.section}>
          <Text style={[styles.label, { color: tokens.colors.textSecondary }]}>
            Transaction Type
          </Text>
          <View style={styles.chipWrap}>
            {TYPE_OPTIONS.map((opt) => {
              const selected = txTypes.includes(opt.value);
              return (
                <Pressable
                  key={opt.value}
                  testID={`filter-type-${opt.value.toLowerCase()}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => toggleItem(txTypes, opt.value, setTxTypes)}
                  style={[
                    styles.chip,
                    {
                      borderRadius: tokens.radius.pill,
                      borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                      backgroundColor: selected ? tokens.colors.primarySoft : tokens.colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? tokens.colors.primary : tokens.colors.textPrimary,
                      fontWeight: '600',
                      fontSize: 13,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <AppSwitch
            testID="filter-date-range-switch"
            label="Filter by Date Range"
            value={useDateRange}
            onValueChange={setUseDateRange}
          />
          {useDateRange ? (
            <View style={{ gap: 10, marginTop: 8 }}>
              <DatePickerField
                testID="filter-from-date"
                label="From Date"
                value={fromDate}
                onChange={setFromDate}
                dateFormat={dateFormat}
              />
              <DatePickerField
                testID="filter-to-date"
                label="To Date"
                value={toDate}
                onChange={setToDate}
                dateFormat={dateFormat}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: tokens.colors.textSecondary }]}>Accounts</Text>
          <View style={styles.chipWrap}>
            {accounts.map((acc) => {
              const selected = accountIds.includes(acc.id);
              const label = acc.isArchived ? `${acc.name} (Archived)` : acc.name;
              return (
                <Pressable
                  key={acc.id}
                  testID={`filter-account-${acc.id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => toggleItem(accountIds, acc.id, setAccountIds)}
                  style={[
                    styles.chip,
                    {
                      borderRadius: tokens.radius.pill,
                      borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                      backgroundColor: selected ? tokens.colors.primarySoft : tokens.colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? tokens.colors.primary : tokens.colors.textPrimary,
                      fontWeight: '600',
                      fontSize: 13,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: tokens.colors.textSecondary }]}>Categories</Text>
          <View style={styles.chipWrap}>
            {categories.map((cat) => {
              const selected = categoryIds.includes(cat.id);
              const label = cat.isArchived ? `${cat.name} (Archived)` : cat.name;
              return (
                <Pressable
                  key={cat.id}
                  testID={`filter-category-${cat.id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => toggleItem(categoryIds, cat.id, setCategoryIds)}
                  style={[
                    styles.chip,
                    {
                      borderRadius: tokens.radius.pill,
                      borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                      backgroundColor: selected ? tokens.colors.primarySoft : tokens.colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? tokens.colors.primary : tokens.colors.textPrimary,
                      fontWeight: '600',
                      fontSize: 13,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {tags.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: tokens.colors.textSecondary }]}>Tags</Text>
            <View style={styles.chipWrap}>
              {tags.map((tag) => {
                const selected = tagIds.includes(tag.id);
                return (
                  <Pressable
                    key={tag.id}
                    testID={`filter-tag-${tag.id}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => toggleItem(tagIds, tag.id, setTagIds)}
                    style={[
                      styles.chip,
                      {
                        borderRadius: tokens.radius.pill,
                        borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                        backgroundColor: selected
                          ? tokens.colors.primarySoft
                          : tokens.colors.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? tokens.colors.primary : tokens.colors.textPrimary,
                        fontWeight: '600',
                        fontSize: 13,
                      }}
                    >
                      #{tag.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.amountRow}>
          <View style={styles.half}>
            <AmountInput
              testID="filter-min-amount"
              label="Min Amount"
              value={minText}
              onChangeText={setMinText}
              currencyCode={reportingCurrencyCode}
            />
          </View>
          <View style={styles.half}>
            <AmountInput
              testID="filter-max-amount"
              label="Max Amount"
              value={maxText}
              onChangeText={setMaxText}
              currencyCode={reportingCurrencyCode}
            />
          </View>
        </View>

        <AppSwitch
          testID="filter-scheduled-only-switch"
          label="Scheduled Auto-Posted Only"
          value={scheduledOnly}
          onValueChange={setScheduledOnly}
        />
      </View>
    </BottomSheetModal>
  );
}

export { EMPTY_TRANSACTION_FILTER_SPEC };

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 8 },
  section: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    justifyContent: 'center',
  },
  amountRow: { flexDirection: 'row', gap: 10 },
  footerRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  half: { flex: 1 },
});
