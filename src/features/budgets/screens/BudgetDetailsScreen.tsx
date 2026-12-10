import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { todayLocalDate } from '@core/domain/LocalDate';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import {
  getDisplayTitleForTransaction,
  resolveTransactionVisualMeta,
} from '@features/transactions/domain/TransactionPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  ConfirmationModal,
  EmptyState,
  FxConversionBanner,
  GradientHeader,
  IconButton,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  StateBanner,
  StatusPill,
  TransactionRow,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { BudgetProgressCard } from '../components/BudgetProgressCard';
import type { BudgetDetailsSnapshot } from '../use-cases/BudgetUseCases';

type Props = NativeStackScreenProps<RootStackParamList, 'BudgetDetails'>;

export function BudgetDetailsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const { budgetId, referenceDate: paramRefDate } = route.params;
  const referenceDate = paramRefDate ?? todayLocalDate();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [details, setDetails] = useState<BudgetDetailsSnapshot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [mutating, setMutating] = useState(false);

  const loadDetails = useCallback(async () => {
    try {
      setErrorMessage(null);
      const snapshot = await getAppContainer().ledger.budgetUseCases.getBudgetDetails(
        budgetId,
        referenceDate
      );
      setDetails(snapshot);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load budget details.'
      );
    }
  }, [budgetId, referenceDate]);

  useEffect(() => {
    void loadDetails();
  }, [loadDetails, focusTick]);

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

  const handleToggleArchive = async () => {
    if (!details || mutating) return;
    try {
      setMutating(true);
      setErrorMessage(null);
      const nextArchived = details.summary.budget.isActive;
      await getAppContainer().ledger.budgetUseCases.setBudgetArchived(
        details.summary.budget.id,
        nextArchived
      );
      setStatusMessage(
        nextArchived ? 'Budget archived cleanly.' : 'Budget restored to active tracking.'
      );
      await loadDetails();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to update budget status.'
      );
    } finally {
      setMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!details || mutating) return;
    try {
      setMutating(true);
      await getAppContainer().ledger.budgetUseCases.deleteBudget(details.summary.budget.id);
      setDeleteConfirmVisible(false);
      navigation.goBack();
    } catch (error) {
      setDeleteConfirmVisible(false);
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to delete budget.'
      );
      setMutating(false);
    }
  };

  const budget = details?.summary.budget;
  const enabledAlerts = budget
    ? ([
        budget.alert50 ? '50%' : null,
        budget.alert75 ? '75%' : null,
        budget.alert90 ? '90%' : null,
        budget.alert100 ? '100%' : null,
      ].filter(Boolean) as string[])
    : [];

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="budget-details-header"
        title={budget?.name ?? 'Budget Details'}
        subtitle={
          details
            ? `${LocalDateFormatter.formatDate(details.summary.periodWindow.startDate, regional.dateFormat)} – ${LocalDateFormatter.formatDate(details.summary.periodWindow.endDate, regional.dateFormat)}`
            : undefined
        }
        onBack={() => navigation.goBack()}
        includeTopSafeArea
        rightSlot={
          budget ? (
            <IconButton
              testID="budget-details-edit-btn"
              icon="edit"
              accessibilityLabel="Edit budget"
              onPress={() => navigation.navigate('AddEditBudget', { budgetId: budget.id })}
            />
          ) : undefined
        }
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        {statusMessage ? (
          <StateBanner kind="success" title={statusMessage} />
        ) : null}

        {errorMessage ? (
          <StateBanner kind="error" title="Budget error" description={errorMessage} />
        ) : null}

        {details ? (
          <>
            <BudgetProgressCard
              summary={details.summary}
              formatAmount={formatAmount}
              isMasked={isMasked}
            />

            {details.summary.fxUnavailable ? (
              <FxConversionBanner
                mode="UNAVAILABLE"
                title={`Missing FX rate (${details.summary.missingFxPairs.join(', ')})`}
                metaText="Original transaction amounts remain preserved. Add the historical FX rate to consolidate this period."
              />
            ) : null}

            {!details.summary.budget.isActive ? (
              <StateBanner
                kind="archived"
                title="Budget is archived"
                description="Archived budgets are excluded from threshold alerts but preserve your history."
              />
            ) : null}

            <ListCard>
              <SectionHeader title="Configuration & Alerts" />
              <KeyValueRow
                label="Scope"
                value={
                  details.summary.scope === 'OVERALL'
                    ? 'Overall (All Expense Categories)'
                    : details.summary.categoryNames.join(', ')
                }
              />
              <KeyValueRow
                label="Period Window"
                value={`${details.summary.periodWindow.startDate} to ${details.summary.periodWindow.endDate}`}
              />
              <KeyValueRow
                label="Enabled Thresholds"
                value={enabledAlerts.length > 0 ? enabledAlerts.join(', ') : 'None'}
              />
              <View style={styles.triggeredRow}>
                <Text style={{ color: tokens.colors.textSecondary, fontSize: 13 }}>
                  Reached This Period
                </Text>
                <View style={styles.pillsWrap}>
                  {details.triggeredThresholds.length === 0 ? (
                    <StatusPill label="None" tone="neutral" />
                  ) : (
                    details.triggeredThresholds.map((pct) => (
                      <StatusPill
                        key={pct}
                        label={`${pct}%`}
                        tone={pct >= 100 ? 'danger' : pct >= 75 ? 'warning' : 'success'}
                      />
                    ))
                  )}
                </View>
              </View>
            </ListCard>

            {details.summary.nativeSubtotals.length > 0 ? (
              <ListCard>
                <SectionHeader title="Native Currency Breakdown" />
                {details.summary.nativeSubtotals.map((sub) => (
                  <KeyValueRow
                    key={sub.currencyCode}
                    label={sub.currencyCode}
                    value={formatAmount(sub.spentMinor, sub.currencyCode)}
                    numeric
                  />
                ))}
              </ListCard>
            ) : null}

            <View style={styles.actionRow}>
              <View style={styles.actionBtn}>
                <AppButton
                  testID="budget-toggle-archive-btn"
                  title={details.summary.budget.isActive ? 'Archive Budget' : 'Restore Budget'}
                  variant="outline"
                  disabled={mutating}
                  onPress={handleToggleArchive}
                />
              </View>
              <View style={styles.actionBtn}>
                <AppButton
                  testID="budget-delete-btn"
                  title="Delete"
                  variant="destructive"
                  disabled={mutating}
                  onPress={() => setDeleteConfirmVisible(true)}
                />
              </View>
            </View>

            <SectionHeader
              title="Matching Transactions"
              subtitle={`${details.matchingTransactions.length} ${details.matchingTransactions.length === 1 ? 'entry' : 'entries'}`}
            />

            {details.matchingTransactions.length === 0 ? (
              <EmptyState
                icon="transactions"
                title="No matching spending in period"
                description="Expenses and refunds matching this budget period and categories appear here automatically."
              />
            ) : (
              <ListCard padded={false}>
                {details.matchingTransactions.map((tx, idx) => {
                  const title = getDisplayTitleForTransaction(tx);
                  const categoryLabel = tx.isSplit
                    ? `Split (${tx.splits.length} categories)`
                    : tx.categoryName
                      ? `${tx.categoryName}${tx.subcategoryName ? ` / ${tx.subcategoryName}` : ''}`
                      : tx.accountName;
                  const meta = resolveTransactionVisualMeta(tx);
                  const formatted = isMasked
                    ? '••••••'
                    : `${meta.signPrefix}${formatAmount(tx.amountMinor, tx.currencyCode)}`;

                  return (
                    <View
                      key={tx.id}
                      style={[
                        styles.txItem,
                        idx < details.matchingTransactions.length - 1
                          ? { borderBottomWidth: 1, borderBottomColor: tokens.colors.border }
                          : null,
                      ]}
                    >
                      <TransactionRow
                        title={title}
                        subtitle={`${categoryLabel} · ${LocalDateFormatter.formatDate(tx.txDate, regional.dateFormat)}`}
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

      <ConfirmationModal
        visible={deleteConfirmVisible}
        tone="danger"
        title="Delete Budget?"
        description="Deleting removes this budget rule permanently. Existing ledger transactions and notifications are never affected."
        confirmLabel="Delete Budget"
        loading={mutating}
        onCancel={() => setDeleteConfirmVisible(false)}
        onConfirm={handleConfirmDelete}
      />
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
  triggeredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
  },
  txItem: {
    paddingHorizontal: 14,
  },
});
