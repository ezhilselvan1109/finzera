import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { TransactionRecord } from '@features/transactions/domain/TransactionPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  BottomSheetModal,
  ConfirmationModal,
  EmptyState,
  FloatingActionButton,
  GradientHeader,
  IconButton,
  KeyValueRow,
  ListCard,
  PageSurface,
  SegmentedControl,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type {
  ScheduleFrequency,
  ScheduledTransactionRecord,
} from '../domain/RecurrencePolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'ScheduledTransactions'>;
type StatusTab = 'ACTIVE' | 'PAUSED' | 'COMPLETED';

const STATUS_TABS: readonly { value: StatusTab; label: string }[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
];

function formatFrequencyLabel(freq: ScheduleFrequency, interval: number): string {
  const unit =
    freq === 'DAILY'
      ? 'day'
      : freq === 'WEEKLY'
        ? 'week'
        : freq === 'MONTHLY'
          ? 'month'
          : freq === 'YEARLY'
            ? 'year'
            : 'day';
  if (interval === 1 && freq !== 'CUSTOM') {
    return freq.charAt(0) + freq.slice(1).toLowerCase();
  }
  return `Every ${interval} ${unit}${interval > 1 ? 's' : ''}`;
}

export function ScheduledTransactionsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [statusTab, setStatusTab] = useState<StatusTab>('ACTIVE');
  const [schedules, setSchedules] = useState<ScheduledTransactionRecord[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  const [pendingCatchUpCount, setPendingCatchUpCount] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduledTransactionRecord | null>(null);
  const [historyTarget, setHistoryTarget] = useState<ScheduledTransactionRecord | null>(null);
  const [historyItems, setHistoryItems] = useState<readonly TransactionRecord[]>([]);

  const loadSchedules = useCallback(async () => {
    try {
      setErrorMessage(null);
      const list = await getAppContainer().ledger.scheduledUseCases.listSchedules({
        status: 'ALL',
      });
      setSchedules(list);
      setHasLoaded(true);

      const focusedId = route.params?.scheduleId;
      if (focusedId) {
        const matched = list.find((s) => s.id === focusedId);
        if (matched && matched.status !== statusTab) {
          setStatusTab(matched.status);
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load scheduled items.'
      );
      setHasLoaded(true);
    }
  }, [route.params?.scheduleId, statusTab]);

  useEffect(() => {
    void loadSchedules();
  }, [loadSchedules, focusTick]);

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

  const visibleSchedules = useMemo(
    () => schedules.filter((s) => s.status === statusTab),
    [schedules, statusTab]
  );

  const handleRunCatchUp = async (confirmLarge = false) => {
    try {
      setErrorMessage(null);
      setStatusMessage(null);
      const report = await getAppContainer().ledger.processDueSchedulesUseCase.runCatchUp({
        confirmLargeCatchUp: confirmLarge,
      });
      if (report.status === 'NEEDS_CONFIRMATION') {
        setPendingCatchUpCount(report.pendingAutoPostCount);
        return;
      }
      setPendingCatchUpCount(null);
      setStatusMessage(
        report.postedCount > 0
          ? `Posted ${report.postedCount} scheduled transaction${report.postedCount > 1 ? 's' : ''}.`
          : 'All due scheduled transactions are already up to date.'
      );
      await loadSchedules();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed checking due schedules.'
      );
    }
  };

  const handleAction = async (
    id: string,
    action: () => Promise<unknown>,
    successMsg: string
  ) => {
    if (mutatingId) return;
    try {
      setMutatingId(id);
      setErrorMessage(null);
      setStatusMessage(null);
      await action();
      setStatusMessage(successMsg);
      await loadSchedules();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to complete schedule action.'
      );
    } finally {
      setMutatingId(null);
    }
  };

  const openHistory = async (item: ScheduledTransactionRecord) => {
    try {
      setHistoryTarget(item);
      const details = await getAppContainer().ledger.scheduledUseCases.getScheduleDetails(item.id);
      setHistoryItems(details.occurrenceHistory);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load occurrence history.'
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="scheduled-header"
        title="Scheduled Transactions"
        subtitle="Recurring bills, income & transfers"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
        rightSlot={
          <IconButton
            testID="scheduled-add-header-btn"
            icon="plus"
            accessibilityLabel="Create schedule"
            onPress={() => navigation.navigate('AddEditSchedule', {})}
          />
        }
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        <SegmentedControl
          testID="scheduled-status-tabs"
          options={STATUS_TABS}
          value={statusTab}
          onChange={setStatusTab}
        />

        {statusTab === 'ACTIVE' && visibleSchedules.length > 0 ? (
          <AppButton
            testID="scheduled-check-due-btn"
            title="Check & Post Due Occurrences"
            variant="secondary"
            onPress={() => {
              void handleRunCatchUp(false);
            }}
            fullWidth
          />
        ) : null}

        {statusMessage ? <StateBanner kind="success" title={statusMessage} /> : null}
        {errorMessage ? (
          <StateBanner kind="error" title="Schedule error" description={errorMessage} />
        ) : null}

        {hasLoaded && visibleSchedules.length === 0 ? (
          <EmptyState
            testID="scheduled-empty-state"
            icon="clock"
            title={`No ${statusTab.toLowerCase()} schedules`}
            description={
              statusTab === 'ACTIVE'
                ? 'Set up recurring bills, salaries, or transfers with automatic posting or reminder alerts.'
                : 'Schedules moved to this status appear here cleanly.'
            }
            actionLabel={statusTab === 'ACTIVE' ? 'Create Schedule' : undefined}
            onAction={
              statusTab === 'ACTIVE'
                ? () => navigation.navigate('AddEditSchedule', {})
                : undefined
            }
          />
        ) : null}

        <View style={styles.listGap}>
          {visibleSchedules.map((sch) => {
            const hasArchivedLink =
              sch.accountIsArchived ||
              sch.toAccountIsArchived ||
              sch.categoryIsArchived ||
              sch.subcategoryIsArchived;
            const busy = mutatingId === sch.id;

            return (
              <ListCard key={sch.id} testID={`schedule-card-${sch.id}`}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleCol}>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: tokens.colors.textPrimary,
                        fontSize: 16,
                        fontWeight: '700',
                      }}
                    >
                      {sch.title}
                    </Text>
                    <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                      {formatFrequencyLabel(sch.frequency, sch.intervalCount)} ·{' '}
                      {sch.txType === 'TRANSFER'
                        ? `${sch.accountName} -> ${sch.toAccountName ?? 'Account'}`
                        : `${sch.categoryName ?? sch.txType} · ${sch.accountName}`}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color:
                        sch.txType === 'INCOME'
                          ? tokens.colors.income
                          : sch.txType === 'TRANSFER'
                            ? tokens.colors.transfer
                            : tokens.colors.expense,
                      fontSize: 15,
                      fontWeight: '700',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {formatAmount(sch.amountMinor, sch.currencyCode)}
                  </Text>
                </View>

                <View style={styles.pillsRow}>
                  <StatusPill
                    label={sch.executionMode === 'AUTO_POST' ? 'Auto-Post (09:00)' : 'Reminder Only'}
                    tone={sch.executionMode === 'AUTO_POST' ? 'info' : 'neutral'}
                  />
                  <StatusPill
                    label={`Next: ${LocalDateFormatter.formatDate(sch.nextDueDate, regional.dateFormat)}`}
                    tone={sch.status === 'ACTIVE' ? 'success' : 'neutral'}
                  />
                  {sch.endDate ? (
                    <StatusPill
                      label={`Ends ${LocalDateFormatter.formatDate(sch.endDate, regional.dateFormat)}`}
                      tone="neutral"
                    />
                  ) : null}
                </View>

                {hasArchivedLink ? (
                  <StateBanner
                    kind="warning"
                    title="Linked account or category archived"
                    description="Restore archived dependencies before posting or resuming this schedule."
                  />
                ) : null}

                <View style={styles.actionsWrap}>
                  {sch.status === 'ACTIVE' ? (
                    <>
                      <View style={styles.actionCell}>
                        <AppButton
                          title="Post Now"
                          variant="primary"
                          disabled={busy || hasArchivedLink}
                          onPress={() =>
                            handleAction(
                              sch.id,
                              () =>
                                getAppContainer().ledger.scheduledUseCases.postOccurrenceNow(
                                  sch.id
                                ),
                              `Posted "${sch.title}" to ledger.`
                            )
                          }
                        />
                      </View>
                      <View style={styles.actionCell}>
                        <AppButton
                          title="Skip"
                          variant="outline"
                          disabled={busy}
                          onPress={() =>
                            handleAction(
                              sch.id,
                              () =>
                                getAppContainer().ledger.scheduledUseCases.skipNextOccurrence(
                                  sch.id
                                ),
                              `Skipped next occurrence for "${sch.title}".`
                            )
                          }
                        />
                      </View>
                      <View style={styles.actionCell}>
                        <AppButton
                          title="Pause"
                          variant="secondary"
                          disabled={busy}
                          onPress={() =>
                            handleAction(
                              sch.id,
                              () =>
                                getAppContainer().ledger.scheduledUseCases.pauseSchedule(sch.id),
                              `Paused "${sch.title}".`
                            )
                          }
                        />
                      </View>
                    </>
                  ) : sch.status === 'PAUSED' ? (
                    <View style={styles.actionCell}>
                      <AppButton
                        title="Resume"
                        variant="primary"
                        disabled={busy || hasArchivedLink}
                        onPress={() =>
                          handleAction(
                            sch.id,
                            () =>
                              getAppContainer().ledger.scheduledUseCases.resumeSchedule(sch.id),
                            `Resumed "${sch.title}".`
                          )
                        }
                      />
                    </View>
                  ) : null}

                  <View style={styles.actionCell}>
                    <AppButton
                      title="Edit"
                      variant="outline"
                      disabled={busy}
                      onPress={() =>
                        navigation.navigate('AddEditSchedule', { scheduleId: sch.id })
                      }
                    />
                  </View>
                  <View style={styles.actionCell}>
                    <AppButton
                      title="History"
                      variant="ghost"
                      disabled={busy}
                      onPress={() => {
                        void openHistory(sch);
                      }}
                    />
                  </View>
                  <View style={styles.actionCell}>
                    <AppButton
                      title="Delete"
                      variant="destructive"
                      disabled={busy}
                      onPress={() => setDeleteTarget(sch)}
                    />
                  </View>
                </View>
              </ListCard>
            );
          })}
        </View>
      </PageSurface>

      <FloatingActionButton
        testID="scheduled-fab-add"
        accessibilityLabel="Add scheduled transaction"
        onPress={() => navigation.navigate('AddEditSchedule', {})}
      />

      <ConfirmationModal
        visible={pendingCatchUpCount !== null}
        tone="warning"
        title="Confirm Bulk Catch-Up Posting"
        description={`There are ${pendingCatchUpCount ?? 0} overdue auto-post occurrences ready to post (exceeds the 12-item automatic threshold). Post all overdue entries now?`}
        confirmLabel="Post All Overdue"
        onCancel={() => setPendingCatchUpCount(null)}
        onConfirm={() => {
          void handleRunCatchUp(true);
        }}
      />

      <ConfirmationModal
        visible={deleteTarget !== null}
        tone="danger"
        title="Delete Schedule?"
        description="Deleting this schedule rule stops future occurrences cleanly. Any transactions already posted to your ledger remain intact."
        confirmLabel="Delete Rule"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) {
            void handleAction(
              target.id,
              () => getAppContainer().ledger.scheduledUseCases.deleteSchedule(target.id),
              `Deleted schedule "${target.title}".`
            );
          }
        }}
      />

      <BottomSheetModal
        visible={historyTarget !== null}
        title={historyTarget ? `${historyTarget.title} · History` : 'Occurrence History'}
        subtitle="Transactions posted from this schedule"
        onClose={() => {
          setHistoryTarget(null);
          setHistoryItems([]);
        }}
      >
        {historyItems.length === 0 ? (
          <EmptyState
            icon="clock"
            title="No posted occurrences yet"
            description="Posted entries from this schedule will appear here cleanly."
          />
        ) : (
          <View style={styles.historyList}>
            {historyItems.map((tx) => (
              <KeyValueRow
                key={tx.id}
                label={`${LocalDateFormatter.formatDate(tx.occurrenceDate ?? tx.txDate, regional.dateFormat)} · ${LocalDateFormatter.formatTime(tx.txTime, regional.timeFormat)}`}
                value={formatAmount(tx.amountMinor, tx.currencyCode)}
                numeric
              />
            ))}
          </View>
        )}
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 96 },
  listGap: { gap: 12 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  cardTitleCol: { flex: 1, gap: 2 },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
    marginBottom: 10,
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionCell: {
    minWidth: 92,
  },
  historyList: {
    gap: 6,
    paddingBottom: 16,
  },
});
