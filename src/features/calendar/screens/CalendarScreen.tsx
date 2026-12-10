import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import {
  getDisplayTitleForTransaction,
  resolveTransactionVisualMeta,
} from '@features/transactions/domain/TransactionPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  EmptyState,
  FloatingActionButton,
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
import { CalendarMonthGrid } from '../components/CalendarMonthGrid';
import { buildCalendarMonthGrid, stepCalendarMonth } from '../domain/CalendarPolicy';
import type { DayViewSnapshot, MonthOverviewSnapshot } from '../use-cases/CalendarUseCases';

export interface CalendarScreenProps {
  readonly navigation: NativeStackNavigationProp<RootStackParamList, 'WorkspaceShell'>;
}

export function CalendarScreen({ navigation }: CalendarScreenProps) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const today = todayLocalDate();
  const [cursorYearMonth, setCursorYearMonth] = useState<{ year: number; month: number }>(() => ({
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)),
  }));
  const [selectedDate, setSelectedDate] = useState<LocalDate>(today);
  const [monthSnap, setMonthSnap] = useState<MonthOverviewSnapshot>(() => ({
    grid: buildCalendarMonthGrid(
      Number(today.slice(0, 4)),
      Number(today.slice(5, 7)),
      regional.weekStartsOn
    ),
    presenceByDate: new Map(),
    scheduledByDate: new Map(),
    debtsByDueDate: new Map(),
  }));
  const [daySnap, setDaySnap] = useState<DayViewSnapshot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadMonth = useCallback(async () => {
    try {
      setErrorMessage(null);
      const snap = await getAppContainer().ledger.calendarUseCase.getMonthOverview({
        year: cursorYearMonth.year,
        month: cursorYearMonth.month,
      });
      setMonthSnap(snap);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load calendar month.'
      );
    }
  }, [cursorYearMonth.month, cursorYearMonth.year]);

  const loadDay = useCallback(async () => {
    try {
      const snap = await getAppContainer().ledger.calendarUseCase.getDayDetails({
        date: selectedDate,
        sortOrder: 'TIME_DESC',
      });
      setDaySnap(snap);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load selected day.'
      );
    }
  }, [selectedDate]);

  useEffect(() => {
    void loadMonth();
  }, [loadMonth, focusTick]);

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

  const handleStepMonth = (delta: number) => {
    setCursorYearMonth((prev) => stepCalendarMonth(prev.year, prev.month, delta));
  };

  const handleJumpToday = () => {
    setCursorYearMonth({
      year: Number(today.slice(0, 4)),
      month: Number(today.slice(5, 7)),
    });
    setSelectedDate(today);
  };

  const previewTxs = daySnap?.transactions.slice(0, 5) ?? [];

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="calendar-tab-header"
        title="Financial Calendar"
        subtitle={monthSnap.grid.periodLabel}
        showBrandMark
        includeTopSafeArea
        rightSlot={
          <Pressable
            testID="calendar-jump-today-btn"
            accessibilityRole="button"
            onPress={handleJumpToday}
            style={[
              styles.todayPill,
              {
                backgroundColor: tokens.colors.primarySoft,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text style={{ color: tokens.colors.primary, fontSize: 12, fontWeight: '700' }}>
              Today
            </Text>
          </Pressable>
        }
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        <ListCard>
          <View style={styles.monthBar}>
            <IconButton
              testID="calendar-prev-month-btn"
              icon="chevronLeft"
              accessibilityLabel="Previous month"
              onPress={() => handleStepMonth(-1)}
            />
            <Text
              testID="calendar-month-label"
              style={{ color: tokens.colors.textPrimary, fontSize: 16, fontWeight: '700' }}
            >
              {monthSnap.grid.periodLabel}
            </Text>
            <IconButton
              testID="calendar-next-month-btn"
              icon="chevronRight"
              accessibilityLabel="Next month"
              onPress={() => handleStepMonth(1)}
            />
          </View>

          <CalendarMonthGrid
            testID="calendar-month-grid"
            grid={monthSnap.grid}
            weekStartsOn={regional.weekStartsOn}
            selectedDate={selectedDate}
            todayDate={today}
            presenceByDate={monthSnap.presenceByDate}
            onSelectDate={setSelectedDate}
          />

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: tokens.colors.income }]} />
              <Text style={{ color: tokens.colors.textMuted, fontSize: 11 }}>Income</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: tokens.colors.expense }]} />
              <Text style={{ color: tokens.colors.textMuted, fontSize: 11 }}>Expense</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: tokens.colors.transfer }]} />
              <Text style={{ color: tokens.colors.textMuted, fontSize: 11 }}>Transfer</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: tokens.colors.primary }]} />
              <Text style={{ color: tokens.colors.textMuted, fontSize: 11 }}>Sched/Debt</Text>
            </View>
          </View>
        </ListCard>

        {errorMessage ? (
          <StateBanner kind="error" title="Calendar error" description={errorMessage} />
        ) : null}

        <SectionHeader
          title={LocalDateFormatter.formatDate(selectedDate, regional.dateFormat)}
          subtitle={
            daySnap
              ? `${daySnap.transactions.length} ledger · ${daySnap.scheduledDue.length + daySnap.debtsDue.length} scheduled/due`
              : undefined
          }
          actionLabel="See All"
          onAction={() => navigation.navigate('DayView', { date: selectedDate })}
        />

        {daySnap ? (
          <View style={styles.kpiRow}>
            <View style={styles.kpiCol}>
              <MetricCard
                label="Day Income"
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
                label="Day Expense"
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
        ) : null}

        {daySnap && (daySnap.scheduledDue.length > 0 || daySnap.debtsDue.length > 0) ? (
          <ListCard>
            <SectionHeader title="Upcoming & Due on Date" />
            <View style={styles.dueGap}>
              {daySnap.scheduledDue.map((sch) => (
                <Pressable
                  key={sch.id}
                  accessibilityRole="button"
                  onPress={() =>
                    navigation.navigate('ScheduledTransactions', { scheduleId: sch.id })
                  }
                  style={styles.dueRow}
                >
                  <StatusPill label={sch.executionMode === 'AUTO_POST' ? 'Auto' : 'Reminder'} tone="info" />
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
                    {d.contactName} ({d.direction === 'LENDING' ? 'Receivable' : 'Payable'})
                  </Text>
                  <Text style={{ color: tokens.colors.textSecondary, fontWeight: '700' }}>
                    {formatAmount(d.remainingMinor, d.currencyCode)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ListCard>
        ) : null}

        {daySnap && previewTxs.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No posted entries on this date"
            description="Tap + to record an entry directly on this calendar date."
            actionLabel="Add on This Date"
            onAction={() =>
              navigation.navigate('AddEditTransaction', { presetDate: selectedDate })
            }
          />
        ) : daySnap ? (
          <ListCard padded={false}>
            {previewTxs.map((tx, idx) => {
              const meta = resolveTransactionVisualMeta(tx);
              const title = getDisplayTitleForTransaction(tx);
              const formatted = isMasked
                ? '••••••'
                : `${meta.signPrefix}${formatAmount(tx.amountMinor, tx.currencyCode)}`;

              return (
                <View
                  key={tx.id}
                  style={[
                    styles.txRow,
                    idx < previewTxs.length - 1
                      ? { borderBottomWidth: 1, borderBottomColor: tokens.colors.border }
                      : null,
                  ]}
                >
                  <TransactionRow
                    title={title}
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
        ) : null}
      </PageSurface>

      <FloatingActionButton
        testID="calendar-fab-add"
        accessibilityLabel="Add transaction on selected date"
        onPress={() => navigation.navigate('AddEditTransaction', { presetDate: selectedDate })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 96 },
  todayPill: { paddingHorizontal: 12, paddingVertical: 6 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 10,
    paddingTop: 8,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCol: { flex: 1 },
  dueGap: { gap: 8 },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  txRow: { paddingHorizontal: 14 },
});
