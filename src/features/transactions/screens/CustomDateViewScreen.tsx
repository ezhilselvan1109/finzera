import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  type AppIconName,
  AppButton,
  DatePickerField,
  EmptyState,
  FloatingActionButton,
  GradientHeader,
  ListCard,
  MetricCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
  TransactionRow,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  EMPTY_TRANSACTION_FILTER_SPEC,
  type CurrencyCashflowSubtotal,
  type LedgerTypeTab,
} from '../domain/TransactionFilterPolicy';
import {
  getDisplayTitleForTransaction,
  resolveTransactionVisualMeta,
  type TransactionRecord,
} from '../domain/TransactionPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'CustomDateView'>;

const TYPE_TABS: readonly { value: LedgerTypeTab; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'INCOME', label: 'Income' },
  { value: 'TRANSFER', label: 'Transfer' },
];

export function CustomDateViewScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [fromDate, setFromDate] = useState<LocalDate>(
    route.params?.initialFromDate ?? todayLocalDate()
  );
  const [toDate, setToDate] = useState<LocalDate>(
    route.params?.initialToDate ?? todayLocalDate()
  );
  const [typeTab, setTypeTab] = useState<LedgerTypeTab>(route.params?.initialTypeTab ?? 'ALL');
  const initialCategoryId =
    route.params?.initialCategoryId && route.params.initialCategoryId !== 'UNCATEGORIZED'
      ? route.params.initialCategoryId
      : null;
  const [categoryFilter, setCategoryFilter] = useState<{ id: string; label: string } | null>(
    initialCategoryId
      ? {
          id: initialCategoryId,
          label: route.params?.initialCategoryLabel ?? initialCategoryId,
        }
      : null
  );

  const [appliedRange, setAppliedRange] = useState<{
    fromDate: LocalDate;
    toDate: LocalDate;
    typeTab: LedgerTypeTab;
    categoryIds: readonly string[];
  }>({
    fromDate: route.params?.initialFromDate ?? todayLocalDate(),
    toDate: route.params?.initialToDate ?? todayLocalDate(),
    typeTab: route.params?.initialTypeTab ?? 'ALL',
    categoryIds: initialCategoryId ? [initialCategoryId] : [],
  });

  const [items, setItems] = useState<readonly TransactionRecord[]>([]);
  const [cashflowByCurrency, setCashflowByCurrency] = useState<
    readonly CurrencyCashflowSubtotal[]
  >([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [rangeError, setRangeError] = useState<string | null>(null);

  const loadRange = useCallback(async () => {
    try {
      const res = await getAppContainer().ledger.txUseCases.queryLedger({
        typeTab: appliedRange.typeTab,
        startDate: appliedRange.fromDate,
        endDate: appliedRange.toDate,
        filterSpec:
          appliedRange.categoryIds.length > 0
            ? {
                ...EMPTY_TRANSACTION_FILTER_SPEC,
                categoryIds: appliedRange.categoryIds,
              }
            : undefined,
      });
      setItems(res.items);
      setCashflowByCurrency(res.cashflowByCurrency);
      setRangeError(null);
    } catch (err) {
      setRangeError(err instanceof Error ? err.message : 'Unable to query custom range.');
    } finally {
      setHasLoaded(true);
    }
  }, [appliedRange]);

  useEffect(() => {
    loadRange().catch(() => undefined);
  }, [loadRange, focusTick]);

  const handleApply = () => {
    if (fromDate > toDate) {
      setRangeError('From Date cannot be after To Date.');
      return;
    }
    setRangeError(null);
    setAppliedRange({
      fromDate,
      toDate,
      typeTab,
      categoryIds: categoryFilter ? [categoryFilter.id] : [],
    });
  };

  const fmtAmount = (minor: number, currencyCode: string) =>
    MoneyFormatter.format(minor, {
      currencyCode,
      grouping: regional.numberGrouping,
      decimalSeparator: regional.decimalSeparator,
      symbolPlacement: regional.currencySymbolPlacement,
      masked: isMasked,
    });

  const reportingCashflow = cashflowByCurrency.find(
    (c) => c.currencyCode === regional.reportingCurrencyCode
  ) ?? {
    currencyCode: regional.reportingCurrencyCode,
    incomeMinor: 0,
    expenseMinor: 0,
    netSavingsMinor: 0,
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Custom Date View"
        subtitle={`${LocalDateFormatter.formatDate(appliedRange.fromDate, regional.dateFormat)} – ${LocalDateFormatter.formatDate(appliedRange.toDate, regional.dateFormat)}`}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface safeBottom>
        <ListCard>
          <View style={styles.formGap}>
            <DatePickerField
              testID="custom-from-date"
              label="From Date"
              value={fromDate}
              onChange={setFromDate}
              dateFormat={regional.dateFormat}
            />
            <DatePickerField
              testID="custom-to-date"
              label="To Date"
              value={toDate}
              onChange={setToDate}
              dateFormat={regional.dateFormat}
            />
            <SegmentedControl
              testID="custom-type-tabs"
              options={TYPE_TABS}
              value={typeTab}
              onChange={setTypeTab}
            />
            {categoryFilter ? (
              <View style={styles.catFilterRow}>
                <Text
                  testID="custom-category-filter-label"
                  style={{ color: tokens.colors.textPrimary, fontSize: 13, fontWeight: '600', flex: 1 }}
                >
                  Category: {categoryFilter.label}
                </Text>
                <AppButton
                  testID="custom-clear-category-filter"
                  title="Clear Category"
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    setCategoryFilter(null);
                    setAppliedRange((prev) => ({ ...prev, categoryIds: [] }));
                  }}
                />
              </View>
            ) : null}
            {rangeError ? (
              <StateBanner kind="error" title="Invalid Range" description={rangeError} />
            ) : null}
            <View style={styles.btnRow}>
              <View style={styles.half}>
                <AppButton
                  testID="custom-reset-btn"
                  title="Reset"
                  variant="secondary"
                  onPress={() => {
                    const today = todayLocalDate();
                    setFromDate(today);
                    setToDate(today);
                    setTypeTab('ALL');
                    setCategoryFilter(null);
                    setRangeError(null);
                    setAppliedRange({
                      fromDate: today,
                      toDate: today,
                      typeTab: 'ALL',
                      categoryIds: [],
                    });
                  }}
                />
              </View>
              <View style={styles.half}>
                <AppButton
                  testID="custom-apply-btn"
                  title="Apply"
                  onPress={handleApply}
                />
              </View>
            </View>
          </View>
        </ListCard>

        <View style={styles.kpiRow}>
          <View style={styles.kpiItem}>
            <MetricCard
              label="Income"
              value={fmtAmount(reportingCashflow.incomeMinor, reportingCashflow.currencyCode)}
              tone="income"
            />
          </View>
          <View style={styles.kpiItem}>
            <MetricCard
              label="Expense"
              value={fmtAmount(reportingCashflow.expenseMinor, reportingCashflow.currencyCode)}
              tone="expense"
            />
          </View>
          <View style={styles.kpiItem}>
            <MetricCard
              label="Net"
              value={fmtAmount(reportingCashflow.netSavingsMinor, reportingCashflow.currencyCode)}
              tone="transfer"
            />
          </View>
        </View>

        <SectionHeader title={`Transactions (${items.length})`} />

        {hasLoaded && items.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No results for custom range"
            description="No transactions matched the selected dates and type."
          />
        ) : null}

        {items.length > 0 ? (
          <ListCard padded={false}>
            {items.map((row, index) => {
              const title = getDisplayTitleForTransaction(row);
              const dateLabel = LocalDateFormatter.formatDate(row.txDate, regional.dateFormat);
              const timeLabel = LocalDateFormatter.formatTime(row.txTime, regional.timeFormat);
              const meta = resolveTransactionVisualMeta(row);
              const formatted = isMasked
                ? '••••••'
                : `${meta.signPrefix}${fmtAmount(row.amountMinor, row.currencyCode)}`;

              return (
                <View
                  key={row.id}
                  style={[
                    styles.rowPad,
                    index < items.length - 1
                      ? { borderBottomWidth: 1, borderBottomColor: tokens.colors.border }
                      : null,
                  ]}
                >
                  <TransactionRow
                    testID={`custom-tx-row-${row.id}`}
                    title={title}
                    subtitle={`${row.accountName} · ${dateLabel} ${timeLabel}`}
                    formattedAmount={formatted}
                    txKind={meta.rowKind}
                    adjustmentTone={meta.semanticTone}
                    icon={(row.categoryIconName as AppIconName | undefined) ?? undefined}
                    onPress={() =>
                      navigation.navigate('TransactionDetails', { transactionId: row.id })
                    }
                  />
                </View>
              );
            })}
          </ListCard>
        ) : null}
      </PageSurface>

      <FloatingActionButton
        testID="custom-add-fab"
        icon="plus"
        accessibilityLabel="Add Transaction"
        bottomOffsetDp={16}
        onPress={() =>
          navigation.navigate('AddEditTransaction', {
            initialType: typeTab === 'ALL' ? 'EXPENSE' : typeTab,
          })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  formGap: { gap: 12 },
  btnRow: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  catFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiItem: { flex: 1 },
  rowPad: { paddingHorizontal: 14, paddingVertical: 10 },
});
