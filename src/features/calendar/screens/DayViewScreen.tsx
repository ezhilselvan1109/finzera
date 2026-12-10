import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { addDaysToLocalDate, todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import {
  getDisplayTitleForTransaction,
  resolveTransactionVisualMeta,
} from '@features/transactions/domain/TransactionPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  EmptyState,
  FilterChipGroup,
  FloatingActionButton,
  FxConversionBanner,
  GradientHeader,
  IconButton,
  ListCard,
  MetricCard,
  PageSurface,
  SectionHeader,
  StateBanner,
  StatusPill,
  TransactionRow,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type { DaySortOrder } from '../domain/CalendarPolicy';
import type { DayViewSnapshot } from '../use-cases/CalendarUseCases';

type Props = NativeStackScreenProps<RootStackParamList, 'DayView'>;

const SORT_OPTIONS: readonly { value: DaySortOrder; label: string }[] = [
  { value: 'TIME_DESC', label: 'Time ↓' },
  { value: 'TIME_ASC', label: 'Time ↑' },
  { value: 'AMOUNT_DESC', label: 'Amount ↓' },
  { value: 'AMOUNT_ASC', label: 'Amount ↑' },
];

export function DayViewScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [selectedDate, setSelectedDate] = useState<LocalDate>(
    route.params?.date ?? todayLocalDate()
  );
  const [sortOrder, setSortOrder] = useState<DaySortOrder>('TIME_DESC');
  const [daySnap, setDaySnap] = useState<DayViewSnapshot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDay = useCallback(async () => {
    try {
      setErrorMessage(null);
      const snap = await getAppContainer().ledger.calendarUseCase.getDayDetails({
        date: selectedDate,
        sortOrder,
      });
      setDaySnap(snap);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load day timeline.'
      );
    }
  }, [selectedDate, sortOrder]);

  useEffect(() => {
    void loadDay();
  }, [loadDay, focusTick]);

  const formatAmount = useCallback(
    (minor: number, currencyCode: string) =>
      MoneyFormatter.format(toMoneyMinorUnits(minor), {
        currencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
        masked: isMasked,
      }),
    [isMasked, regional]
  );

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="day-view-header"
        title="Day Timeline"
        subtitle={LocalDateFormatter.formatDate(selectedDate, regional.dateFormat)}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        <ListCard>
          <View style={styles.dateStepper}>
            <IconButton
              testID="day-view-prev-btn"
              icon="chevronLeft"
              accessibilityLabel="Previous day"
              onPress={() => setSelectedDate((d) => addDaysToLocalDate(d, -1))}
            />
            <Text
              testID="day-view-date-label"
              style={{ color: tokens.colors.textPrimary, fontSize: 15, fontWeight: '700' }}
            >
              {LocalDateFormatter.formatDate(selectedDate, regional.dateFormat)}
            </Text>
            <IconButton
              testID="day-view-next-btn"
              icon="chevronRight"
              accessibilityLabel="Next day"
              onPress={() => setSelectedDate((d) => addDaysToLocalDate(d, 1))}
            />
          </View>
        </ListCard>

        {errorMessage ? (
          <StateBanner kind="error" title="Day timeline error" description={errorMessage} />
        ) : null}

        {daySnap ? (
          <>
            <View style={styles.kpiRow}>
              <View style={styles.kpiCol}>
                <MetricCard
                  label="Income"
                  tone="income"
                  value={
                    isMasked
                      ? '••••••'
                      : daySnap.cashflow.fxUnavailable ||
                          daySnap.cashflow.consolidatedIncomeMinor === null
                        ? 'FX Pending'
                        : formatAmount(
                            daySnap.cashflow.consolidatedIncomeMinor,
                            daySnap.cashflow.reportingCurrencyCode
                          )
                  }
                />
              </View>
              <View style={styles.kpiCol}>
                <MetricCard
                  label="Expense"
                  tone="expense"
                  value={
                    isMasked
                      ? '••••••'
                      : daySnap.cashflow.fxUnavailable ||
                          daySnap.cashflow.consolidatedExpenseMinor === null
                        ? 'FX Pending'
                        : formatAmount(
                            daySnap.cashflow.consolidatedExpenseMinor,
                            daySnap.cashflow.reportingCurrencyCode
                          )
                  }
                />
              </View>
            </View>

            {daySnap.cashflow.fxUnavailable ? (
              <FxConversionBanner
                mode="UNAVAILABLE"
                title={`Missing historical FX (${daySnap.cashflow.missingFxPairs.join(', ')})`}
                metaText={daySnap.cashflow.nativeSubtotals
                  .map(
                    (s) =>
                      `${s.currencyCode}: +${formatAmount(s.incomeMinor, s.currencyCode)} / -${formatAmount(s.expenseMinor, s.currencyCode)}`
                  )
                  .join(' · ')}
              />
            ) : null}

            <FilterChipGroup
              testID="day-view-sort-chips"
              options={SORT_OPTIONS}
              value={sortOrder}
              onChange={setSortOrder}
            />

            {daySnap.scheduledDue.length > 0 || daySnap.debtsDue.length > 0 ? (
              <ListCard>
                <SectionHeader title="Scheduled & Debt Due" />
                <View style={styles.dueList}>
                  {daySnap.scheduledDue.map((sch) => (
                    <Pressable
                      key={sch.id}
                      accessibilityRole="button"
                      onPress={() =>
                        navigation.navigate('ScheduledTransactions', { scheduleId: sch.id })
                      }
                      style={styles.dueRow}
                    >
                      <StatusPill label={sch.executionMode} tone="info" />
                      <Text style={{ color: tokens.colors.textPrimary, fontWeight: '600', flex: 1 }}>
                        {sch.title}
                      </Text>
                      <Text style={{ color: tokens.colors.textSecondary, fontWeight: '700' }}>
                        {formatAmount(sch.amountMinor, sch.currencyCode)}
                      </Text>
                    </Pressable>
                  ))}
                  {daySnap.debtsDue.map((d) => (
                    <Pressable
                      key={d.id}
                      accessibilityRole="button"
                      onPress={() => navigation.navigate('DebtDetails', { debtId: d.id })}
                      style={styles.dueRow}
                    >
                      <StatusPill label="Debt Due" tone="warning" />
                      <Text style={{ color: tokens.colors.textPrimary, fontWeight: '600', flex: 1 }}>
                        {d.contactName}
                      </Text>
                      <Text style={{ color: tokens.colors.textSecondary, fontWeight: '700' }}>
                        {formatAmount(d.remainingMinor, d.currencyCode)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ListCard>
            ) : null}

            <SectionHeader
              title="Entries"
              subtitle={`${daySnap.transactions.length} total`}
            />

            {daySnap.transactions.length === 0 ? (
              <EmptyState
                icon="transactions"
                title="No transactions on this date"
                description="Add an expense, income, or transfer for this day."
                actionLabel="Add Transaction"
                onAction={() =>
                  navigation.navigate('AddEditTransaction', { presetDate: selectedDate })
                }
              />
            ) : (
              <ListCard padded={false}>
                {daySnap.transactions.map((tx, idx) => {
                  const meta = resolveTransactionVisualMeta(tx);
                  const formatted = isMasked
                    ? '••••••'
                    : `${meta.signPrefix}${formatAmount(tx.amountMinor, tx.currencyCode)}`;

                  return (
                    <View
                      key={tx.id}
                      style={[
                        styles.txRow,
                        idx < daySnap.transactions.length - 1
                          ? { borderBottomWidth: 1, borderBottomColor: tokens.colors.border }
                          : null,
                      ]}
                    >
                      <TransactionRow
                        title={getDisplayTitleForTransaction(tx)}
                        subtitle={`${tx.categoryName ?? tx.accountName} · ${LocalDateFormatter.formatTime(tx.txTime, regional.timeFormat)}`}
                        formattedAmount={formatted}
                        txKind={meta.rowKind}
                        adjustmentTone={meta.semanticTone}
                        onPress={() =>
                          navigation.navigate('TransactionDetails', { transactionId: tx.id })
                        }
                      />
                    </View>
                  );
                })}
              </ListCard>
            )}
          </>
        ) : null}
      </PageSurface>

      <FloatingActionButton
        testID="day-view-fab-add"
        accessibilityLabel="Add transaction on this day"
        onPress={() =>
          navigation.navigate('AddEditTransaction', { presetDate: selectedDate })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 96 },
  dateStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCol: { flex: 1 },
  dueList: { gap: 8 },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  txRow: { paddingHorizontal: 14 },
});
