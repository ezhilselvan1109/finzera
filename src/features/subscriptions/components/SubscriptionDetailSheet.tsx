import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSessionStore } from '@core/session/SessionStore';
import {
  AppButton,
  BottomSheetModal,
  ConfirmationModal,
  EmptyState,
  KeyValueRow,
  SectionHeader,
  StateBanner,
} from '@shared/components';
import { LocalDateFormatter } from '@shared/utils/uiFormatters';
import { normalizeSubscriptionMonthlyMinor } from '../domain/SubscriptionPolicy';
import type { SubscriptionDetailsSnapshot } from '../use-cases/SubscriptionUseCases';

export interface SubscriptionDetailSheetProps {
  readonly visible: boolean;
  readonly details: SubscriptionDetailsSnapshot | null;
  readonly formatAmount: (minor: number, currencyCode: string) => string;
  readonly onEdit: () => void;
  readonly onPauseOrResume: () => Promise<void>;
  readonly onCancelSubscription: () => Promise<void>;
  readonly onDelete: () => Promise<void>;
  readonly onClose: () => void;
  readonly testID?: string;
}

export function SubscriptionDetailSheet({
  visible,
  details,
  formatAmount,
  onEdit,
  onPauseOrResume,
  onCancelSubscription,
  onDelete,
  onClose,
  testID,
}: SubscriptionDetailSheetProps) {
  const regional = useSessionStore((s) => s.preferences.regional);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!details) {
    return null;
  }

  const { subscription: sub, linkedSchedule, paymentHistory } = details;
  const monthlyNorm = normalizeSubscriptionMonthlyMinor(sub.amountMinor, sub.billingCycle);

  const runMutate = async (fn: () => Promise<void>) => {
    try {
      setBusy(true);
      setErrorMsg(null);
      await fn();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Subscription action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <BottomSheetModal
        testID={testID}
        visible={visible}
        title={sub.serviceName}
        subtitle={`${sub.billingCycle} · ${sub.status}`}
        onClose={onClose}
      >
        <View style={styles.content}>
          {errorMsg ? (
            <StateBanner kind="error" title="Action failed" description={errorMsg} />
          ) : null}

          <KeyValueRow
            label="Billing Amount"
            value={formatAmount(sub.amountMinor, sub.currencyCode)}
            numeric
          />
          <KeyValueRow
            label="Monthly Normalized"
            value={formatAmount(monthlyNorm, sub.currencyCode)}
            numeric
          />
          <KeyValueRow
            label="Payment Account"
            value={`${sub.accountName}${sub.accountIsArchived ? ' (Archived)' : ''}`}
          />
          <KeyValueRow label="Category" value={sub.categoryName} />
          <KeyValueRow
            label="Next Billing Date"
            value={LocalDateFormatter.formatDate(sub.nextBillingDate, regional.dateFormat)}
          />
          <KeyValueRow
            label="Linked Schedule"
            value={linkedSchedule ? `${linkedSchedule.status} (${linkedSchedule.executionMode})` : 'None'}
          />

          <View style={styles.btnRow}>
            {sub.status !== 'CANCELLED' ? (
              <View style={styles.btnCol}>
                <AppButton
                  title={sub.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => {
                    void runMutate(onPauseOrResume);
                  }}
                />
              </View>
            ) : null}
            <View style={styles.btnCol}>
              <AppButton title="Edit" variant="outline" disabled={busy} onPress={onEdit} />
            </View>
          </View>

          <View style={styles.btnRow}>
            {sub.status !== 'CANCELLED' ? (
              <View style={styles.btnCol}>
                <AppButton
                  title="Cancel Plan"
                  variant="destructive"
                  disabled={busy}
                  onPress={() => setCancelConfirmOpen(true)}
                />
              </View>
            ) : null}
            <View style={styles.btnCol}>
              <AppButton
                title="Delete"
                variant="destructive"
                disabled={busy}
                onPress={() => setDeleteConfirmOpen(true)}
              />
            </View>
          </View>

          <SectionHeader
            title="Payment History"
            subtitle={`${paymentHistory.length} posted`}
          />
          {paymentHistory.length === 0 ? (
            <EmptyState
              icon="repeat"
              title="No payments posted yet"
              description="Posted payments from the linked schedule appear here without duplicates."
            />
          ) : (
            <View style={styles.historyList}>
              {paymentHistory.map((tx) => (
                <KeyValueRow
                  key={tx.id}
                  label={LocalDateFormatter.formatDate(tx.txDate, regional.dateFormat)}
                  value={formatAmount(tx.amountMinor, tx.currencyCode)}
                  numeric
                />
              ))}
            </View>
          )}
        </View>
      </BottomSheetModal>

      <ConfirmationModal
        visible={cancelConfirmOpen}
        tone="warning"
        title="Cancel Subscription?"
        description="Cancelling marks this subscription Cancelled and deletes its linked future schedule so no further billing posts."
        confirmLabel="Cancel Subscription"
        loading={busy}
        onCancel={() => setCancelConfirmOpen(false)}
        onConfirm={() => {
          setCancelConfirmOpen(false);
          void runMutate(onCancelSubscription);
        }}
      />

      <ConfirmationModal
        visible={deleteConfirmOpen}
        tone="danger"
        title="Delete Subscription?"
        description="Deletes this subscription and its linked schedule rule cleanly. Existing ledger transactions remain intact."
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          void runMutate(onDelete);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10, paddingBottom: 20 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btnCol: { flex: 1 },
  historyList: { gap: 4 },
});
