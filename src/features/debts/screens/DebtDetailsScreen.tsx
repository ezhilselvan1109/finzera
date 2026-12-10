import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  ConfirmationModal,
  EmptyState,
  GradientHeader,
  GradientSurface,
  KeyValueRow,
  ListCard,
  PageSurface,
  ProgressBar,
  SectionHeader,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { RecordRepaymentSheet } from '../components/RecordRepaymentSheet';
import type { DebtRepaymentRecord } from '../domain/DebtPolicy';
import type { DebtDetailsSnapshot } from '../use-cases/DebtUseCases';

type Props = NativeStackScreenProps<RootStackParamList, 'DebtDetails'>;

export function DebtDetailsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const { debtId } = route.params;
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [details, setDetails] = useState<DebtDetailsSnapshot | null>(null);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [repaySheetOpen, setRepaySheetOpen] = useState(false);
  const [editingRepayment, setEditingRepayment] = useState<DebtRepaymentRecord | null>(null);
  const [deleteRepaymentTarget, setDeleteRepaymentTarget] =
    useState<DebtRepaymentRecord | null>(null);
  const [deleteDebtConfirmOpen, setDeleteDebtConfirmOpen] = useState(false);
  const [mutating, setMutating] = useState(false);

  const loadDetails = useCallback(async () => {
    try {
      setErrorMessage(null);
      const ledger = getAppContainer().ledger;
      const [snap, accs] = await Promise.all([
        ledger.debtUseCases.getDebtDetails(debtId),
        ledger.accountUseCases.listAccounts({ includeArchived: false }),
      ]);
      setDetails(snap);
      setAccounts(accs);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load debt details.'
      );
    }
  }, [debtId]);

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

  const handleConfirmDeleteRepayment = async () => {
    if (!deleteRepaymentTarget || mutating) return;
    try {
      setMutating(true);
      await getAppContainer().ledger.debtUseCases.deleteRepayment(deleteRepaymentTarget.id);
      setDeleteRepaymentTarget(null);
      setStatusMessage('Repayment reversed and debt balance updated.');
      await loadDetails();
    } catch (error) {
      setDeleteRepaymentTarget(null);
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to reverse repayment.'
      );
    } finally {
      setMutating(false);
    }
  };

  const handleConfirmDeleteDebt = async () => {
    if (!details || mutating) return;
    try {
      setMutating(true);
      await getAppContainer().ledger.debtUseCases.deleteDebt(details.debt.id);
      setDeleteDebtConfirmOpen(false);
      navigation.goBack();
    } catch (error) {
      setDeleteDebtConfirmOpen(false);
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to delete debt.'
      );
      setMutating(false);
    }
  };

  const debt = details?.debt;
  const repaidMinor = debt ? debt.principalMinor - debt.remainingMinor : 0;
  const pct = debt ? Math.round((repaidMinor * 100) / debt.principalMinor) : 0;

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="debt-details-header"
        title={debt ? debt.contactName : 'Debt Details'}
        subtitle={
          debt
            ? `${debt.direction === 'LENDING' ? 'Money Lent' : 'Money Borrowed'} · ${debt.currencyCode}`
            : undefined
        }
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        {statusMessage ? <StateBanner kind="success" title={statusMessage} /> : null}
        {errorMessage ? (
          <StateBanner kind="error" title="Debt operation error" description={errorMessage} />
        ) : null}

        {details && debt ? (
          <>
            <GradientSurface preset="header" style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}>
              <View style={styles.heroTop}>
                <StatusPill
                  label={debt.direction === 'LENDING' ? 'Receivable' : 'Payable'}
                  tone="info"
                />
                <StatusPill
                  label={debt.status.replace('_', ' ')}
                  tone={
                    debt.status === 'SETTLED'
                      ? 'success'
                      : debt.status === 'PARTIALLY_REPAID'
                        ? 'info'
                        : 'warning'
                  }
                />
              </View>
              <Text
                style={{
                  color: tokens.colors.headerText,
                  fontSize: 28,
                  fontWeight: '700',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {formatAmount(debt.remainingMinor, debt.currencyCode)} remaining
              </Text>
              <Text style={{ color: tokens.colors.headerSubtext, fontSize: 13 }}>
                Principal: {formatAmount(debt.principalMinor, debt.currencyCode)} · Repaid:{' '}
                {formatAmount(repaidMinor, debt.currencyCode)}
              </Text>
              <ProgressBar progressPercent={pct} tone={debt.status === 'SETTLED' ? 'success' : 'primary'} />
            </GradientSurface>

            <ListCard>
              <SectionHeader title="Record Details" />
              <KeyValueRow
                label="Contact"
                value={`${debt.contactName}${debt.contactIsArchived ? ' (Archived)' : ''}`}
              />
              <KeyValueRow
                label="Principal Account"
                value={`${debt.accountName} (${debt.currencyCode})`}
              />
              <KeyValueRow
                label="Debt Date"
                value={LocalDateFormatter.formatDate(debt.debtDate, regional.dateFormat)}
              />
              <KeyValueRow
                label="Due Date"
                value={
                  debt.dueDate
                    ? LocalDateFormatter.formatDate(debt.dueDate, regional.dateFormat)
                    : 'Not set'
                }
              />
              {debt.note ? <KeyValueRow label="Note" value={debt.note} /> : null}
            </ListCard>

            <View style={styles.actionRow}>
              {debt.remainingMinor > 0 ? (
                <View style={styles.actionBtn}>
                  <AppButton
                    testID="debt-record-repayment-btn"
                    title="Record Repayment"
                    variant="primary"
                    disabled={mutating}
                    onPress={() => {
                      setEditingRepayment(null);
                      setRepaySheetOpen(true);
                    }}
                  />
                </View>
              ) : null}
              <View style={styles.actionBtn}>
                <AppButton
                  testID="debt-view-contact-btn"
                  title="Open Contact"
                  variant="outline"
                  onPress={() =>
                    navigation.navigate('ContactDetails', { contactId: debt.contactId })
                  }
                />
              </View>
            </View>

            <View style={styles.actionRow}>
              <View style={styles.actionBtn}>
                <AppButton
                  title="View Principal Entry"
                  variant="secondary"
                  onPress={() =>
                    navigation.navigate('TransactionDetails', {
                      transactionId: debt.principalTxId,
                    })
                  }
                />
              </View>
              <View style={styles.actionBtn}>
                <AppButton
                  testID="debt-delete-btn"
                  title="Delete Debt"
                  variant="destructive"
                  disabled={mutating}
                  onPress={() => setDeleteDebtConfirmOpen(true)}
                />
              </View>
            </View>

            <SectionHeader
              title="Repayment History"
              subtitle={`${details.repayments.length} payment${details.repayments.length === 1 ? '' : 's'}`}
            />

            {details.repayments.length === 0 ? (
              <EmptyState
                icon="transactions"
                title="No repayments yet"
                description="Partial or full repayments update account balances automatically without altering income or expense KPIs."
              />
            ) : (
              <View style={styles.listGap}>
                {details.repayments.map((rep) => (
                  <ListCard key={rep.id}>
                    <View style={styles.repTop}>
                      <View style={styles.repInfo}>
                        <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
                          {formatAmount(rep.amountMinor, rep.currencyCode)}
                        </Text>
                        <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                          {rep.accountName} · {LocalDateFormatter.formatDate(rep.repaymentDate, regional.dateFormat)}
                        </Text>
                        {rep.note ? (
                          <Text style={{ color: tokens.colors.textSecondary, fontSize: 12 }}>
                            {rep.note}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.repButtons}>
                        <AppButton
                          title="Edit"
                          variant="outline"
                          disabled={mutating}
                          onPress={() => {
                            setEditingRepayment(rep);
                            setRepaySheetOpen(true);
                          }}
                        />
                        <AppButton
                          title="Delete"
                          variant="destructive"
                          disabled={mutating}
                          onPress={() => setDeleteRepaymentTarget(rep)}
                        />
                      </View>
                    </View>
                  </ListCard>
                ))}
              </View>
            )}
          </>
        ) : null}
      </PageSurface>

      {debt ? (
        <RecordRepaymentSheet
          visible={repaySheetOpen}
          debt={debt}
          accounts={accounts}
          editingRepayment={editingRepayment}
          onSaved={() => {
            setStatusMessage(
              editingRepayment ? 'Repayment updated.' : 'Repayment recorded cleanly.'
            );
            void loadDetails();
          }}
          onClose={() => {
            setRepaySheetOpen(false);
            setEditingRepayment(null);
          }}
        />
      ) : null}

      <ConfirmationModal
        visible={deleteRepaymentTarget !== null}
        tone="warning"
        title="Reverse & Delete Repayment?"
        description="This will reverse the repayment transaction's account balance effect and add the repaid amount back onto the remaining debt balance."
        confirmLabel="Reverse Repayment"
        loading={mutating}
        onCancel={() => setDeleteRepaymentTarget(null)}
        onConfirm={handleConfirmDeleteRepayment}
      />

      <ConfirmationModal
        visible={deleteDebtConfirmOpen}
        tone="danger"
        title="Delete Debt & All Repayments?"
        description="Deleting removes this debt, reverses its principal transaction, and reverses all recorded repayments from linked account balances."
        confirmLabel="Delete Debt"
        loading={mutating}
        onCancel={() => setDeleteDebtConfirmOpen(false)}
        onConfirm={handleConfirmDeleteDebt}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 40 },
  heroCard: { padding: 18, gap: 8 },
  heroTop: { flexDirection: 'row', gap: 8 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1 },
  listGap: { gap: 10 },
  repTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  repInfo: { flex: 1, gap: 2 },
  repButtons: { flexDirection: 'row', gap: 8 },
});
