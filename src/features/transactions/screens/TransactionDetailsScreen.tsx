import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso } from '@core/domain/LocalDate';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { ManualFxRateSheet } from '@features/fx/components/ManualFxRateSheet';
import {
  formatRationalRateDecimal,
  resolveTransactionReportingAmount,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  ConfirmationModal,
  EmptyState,
  FxConversionBanner,
  FxRateDetailSheet,
  type FxRateDetailItem,
  GradientHeader,
  GradientSurface,
  KeyValueRow,
  ListCard,
  PageSurface,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  getDisplayTitleForTransaction,
  type TransactionRecord,
} from '../domain/TransactionPolicy';
import {
  assertTransactionMutable,
  formatDeleteConfirmationDescription,
  isDebtLinkedTxType,
} from '../domain/TransactionReversalPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'TransactionDetails'>;

export function TransactionDetailsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const { transactionId } = route.params;
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const setPendingUndoDelete = useSessionStore((s) => s.setPendingUndoDelete);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [tx, setTx] = useState<TransactionRecord | null>(null);
  const [fromAccount, setFromAccount] = useState<AccountRecord | null>(null);
  const [toAccount, setToAccount] = useState<AccountRecord | null>(null);
  const [activeRefundCount, setActiveRefundCount] = useState(0);
  const [fxRates, setFxRates] = useState<FxRateEntry[]>([]);
  const [fxDetailOpen, setFxDetailOpen] = useState(false);
  const [manualFxOpen, setManualFxOpen] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDetails = useCallback(async () => {
    try {
      const { txUseCases, accountRepo, fxUseCases } = getAppContainer().ledger;
      const [details, ratesList] = await Promise.all([
        txUseCases.getTransactionDetails(transactionId),
        fxUseCases.listRates(),
      ]);
      setTx(details.transaction);
      setActiveRefundCount(details.activeRefundCount);
      setFxRates(ratesList);
      if (details.transaction) {
        const [from, to] = await Promise.all([
          accountRepo.getById(details.transaction.accountId),
          details.transaction.toAccountId
            ? accountRepo.getById(details.transaction.toAccountId)
            : Promise.resolve(null),
        ]);
        setFromAccount(from);
        setToAccount(to);
      }
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load transaction.');
    } finally {
      setHasLoaded(true);
    }
  }, [transactionId]);

  useEffect(() => {
    loadDetails().catch(() => undefined);
  }, [loadDetails, focusTick]);

  const fmtAmount = useCallback(
    (minor: number, currencyCode: string) =>
      MoneyFormatter.format(minor, {
        currencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
        masked: isMasked,
      }),
    [
      isMasked,
      regional.currencySymbolPlacement,
      regional.decimalSeparator,
      regional.numberGrouping,
    ]
  );

  let mutationErrorReason: string | null = null;
  if (tx) {
    try {
      assertTransactionMutable(tx, activeRefundCount);
    } catch (err) {
      mutationErrorReason = err instanceof Error ? err.message : 'Transaction is locked.';
    }
  }

  const handleConfirmDelete = async () => {
    if (!tx || deleting) return;
    setDeleting(true);
    setDeleteConfirmOpen(false);
    try {
      await getAppContainer().ledger.txUseCases.softDeleteTransaction(tx.id);
      setPendingUndoDelete({
        txId: tx.id,
        message: `"${getDisplayTitleForTransaction(tx)}" deleted.`,
      });
      navigation.goBack();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to delete transaction.');
      setDeleting(false);
    }
  };

  if (hasLoaded && !tx) {
    return (
      <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
        <GradientHeader
          title="Transaction Details"
          onBack={() => navigation.goBack()}
          includeTopSafeArea
        />
        <PageSurface safeBottom>
          {errorMessage ? (
            <StateBanner kind="error" title="Error" description={errorMessage} />
          ) : (
            <EmptyState
              icon="transactions"
              title="Transaction unavailable"
              description="This transaction was deleted or could not be found."
            />
          )}
        </PageSurface>
      </View>
    );
  }

  const displayTitle = tx ? getDisplayTitleForTransaction(tx) : 'Transaction Details';
  const signPrefix =
    tx?.txType === 'INCOME' || tx?.txType === 'REFUND'
      ? '+'
      : tx?.txType === 'EXPENSE'
        ? '-'
        : '';

  const amountDisplay = tx
    ? isMasked
      ? '••••••'
      : `${signPrefix}${fmtAmount(tx.amountMinor, tx.currencyCode)}`
    : '';

  const isCrossCurrencyTransfer = Boolean(
    tx &&
      tx.txType === 'TRANSFER' &&
      tx.toAmountMinor &&
      tx.toCurrencyCode &&
      tx.currencyCode !== tx.toCurrencyCode
  );
  const isForeignSingleCurrencyTx = Boolean(
    tx && tx.txType !== 'TRANSFER' && tx.currencyCode !== regional.reportingCurrencyCode
  );

  const reportingResolution =
    tx && isForeignSingleCurrencyTx
      ? resolveTransactionReportingAmount({
          transaction: tx,
          targetReportingCurrencyCode: regional.reportingCurrencyCode,
          rates: fxRates,
          referenceNowUtc: nowUtcIso(),
        })
      : null;

  let snapshotDetailItem: FxRateDetailItem | null = null;
  if (tx && isCrossCurrencyTransfer && tx.fxSnapshot.appliedFxNumerator && tx.fxSnapshot.appliedFxDenominator && tx.toCurrencyCode) {
    snapshotDetailItem = {
      baseCurrencyCode: tx.currencyCode,
      quoteCurrencyCode: tx.toCurrencyCode,
      rateDisplayText: `1 ${tx.currencyCode} = ${formatRationalRateDecimal(
        BigInt(tx.fxSnapshot.appliedFxNumerator),
        BigInt(tx.fxSnapshot.appliedFxDenominator),
        6
      )} ${tx.toCurrencyCode}`,
      effectiveDate: tx.fxSnapshot.fxEffectiveDate ?? tx.txDate,
      retrievedAtUtc: tx.fxSnapshot.fxRetrievedUtc,
      classificationLabel:
        tx.fxSnapshot.fxSource === 'EXACT_AMOUNTS'
          ? 'Exact Cross-Currency Settlement'
          : 'Immutable Transaction Snapshot',
      sourceLabel: tx.fxSnapshot.fxProviderName ?? tx.fxSnapshot.fxSource ?? 'Locked at save',
      freshness: 'MANUAL',
      isReadOnlySnapshot: true,
    };
  } else if (tx && isForeignSingleCurrencyTx && reportingResolution?.available) {
    snapshotDetailItem = {
      baseCurrencyCode: tx.currencyCode,
      quoteCurrencyCode: regional.reportingCurrencyCode,
      rateDisplayText: `1 ${tx.currencyCode} = ${formatRationalRateDecimal(
        reportingResolution.rateNumerator,
        reportingResolution.rateDenominator,
        6
      )} ${regional.reportingCurrencyCode}`,
      effectiveDate: reportingResolution.effectiveDate,
      retrievedAtUtc: tx.fxSnapshot.fxRetrievedUtc,
      classificationLabel:
        reportingResolution.mode === 'IMMUTABLE_SNAPSHOT'
          ? 'Immutable Transaction Snapshot'
          : 'Exact-Date Manual Rate',
      sourceLabel: tx.fxSnapshot.fxProviderName ?? reportingResolution.rateSource,
      freshness: 'MANUAL',
      isReadOnlySnapshot: true,
    };
  }

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Transaction Details"
        subtitle={tx ? `${tx.txType} · ${tx.currencyCode}` : undefined}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface safeBottom>
        {errorMessage ? (
          <StateBanner kind="error" title="Operation failed" description={errorMessage} />
        ) : null}

        {tx && (isDebtLinkedTxType(tx.txType) || tx.debtId !== null) ? (
          <StateBanner
            kind="info"
            title="Debt-Managed Entry (BR-FIN-015)"
            description="Debt principal and repayment entries cannot be edited or deleted directly here. Manage them via Debts & Contacts when activated in PHASE-06."
          />
        ) : null}

        {tx ? (
          <>
            <GradientSurface preset="header" style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}>
              <View style={styles.heroTopRow}>
                <StatusPill label={tx.txType} tone="info" />
                {tx.categoryIsArchived || tx.subcategoryIsArchived ? (
                  <StatusPill label="(Archived Category)" tone="neutral" />
                ) : null}
              </View>
              <Text
                testID="tx-detail-amount"
                style={{
                  color: tokens.colors.headerText,
                  fontSize: tokens.typography.displayHero.fontSize,
                  fontWeight: '700',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {amountDisplay}
              </Text>
              <Text style={{ color: tokens.colors.headerSubtext, fontSize: tokens.typography.bodyLg.fontSize }}>
                {displayTitle}
              </Text>
              {!isMasked && isCrossCurrencyTransfer && tx.toAmountMinor && tx.toCurrencyCode ? (
                <Text style={{ color: tokens.colors.headerSubtext, fontSize: 13, fontWeight: '600' }}>
                  Destination received {fmtAmount(tx.toAmountMinor, tx.toCurrencyCode)}
                </Text>
              ) : !isMasked && isForeignSingleCurrencyTx ? (
                <Text style={{ color: tokens.colors.headerSubtext, fontSize: 13, fontWeight: '600' }}>
                  {reportingResolution?.available
                    ? `≈ ${fmtAmount(reportingResolution.amountMinor, regional.reportingCurrencyCode)} (${regional.reportingCurrencyCode})`
                    : `${regional.reportingCurrencyCode} historical conversion unavailable`}
                </Text>
              ) : null}
            </GradientSurface>

            <ListCard>
              <View style={{ gap: 2 }}>
                <KeyValueRow
                  label="Date"
                  value={LocalDateFormatter.formatDate(tx.txDate, regional.dateFormat)}
                />
                <KeyValueRow
                  label="Time"
                  value={LocalDateFormatter.formatTime(tx.txTime, regional.timeFormat)}
                />
                <KeyValueRow
                  label={tx.txType === 'TRANSFER' ? 'From Account' : 'Account'}
                  value={`${tx.accountName}${tx.accountIsArchived ? ' (Archived)' : ''} (${tx.currencyCode})`}
                />
                {tx.txType === 'TRANSFER' && tx.toAccountName ? (
                  <KeyValueRow
                    label="To Account"
                    value={`${tx.toAccountName}${tx.toAccountIsArchived ? ' (Archived)' : ''} (${tx.toCurrencyCode ?? tx.currencyCode})`}
                  />
                ) : null}
                {isCrossCurrencyTransfer && tx.toAmountMinor && tx.toCurrencyCode ? (
                  <>
                    <KeyValueRow
                      label="Sent (Source)"
                      value={fmtAmount(tx.amountMinor, tx.currencyCode)}
                    />
                    <KeyValueRow
                      label="Received (Destination)"
                      value={fmtAmount(tx.toAmountMinor, tx.toCurrencyCode)}
                    />
                  </>
                ) : null}
                {tx.feeMinor && tx.feeMinor > 0 ? (
                  <KeyValueRow
                    label="Transfer Fee"
                    value={fmtAmount(tx.feeMinor, tx.feeCurrencyCode ?? tx.currencyCode)}
                  />
                ) : null}
                {tx.categoryName ? (
                  <KeyValueRow
                    label="Category"
                    value={
                      `${tx.categoryName}${tx.categoryIsArchived ? ' (Archived)' : ''}` +
                      (tx.subcategoryName
                        ? ` / ${tx.subcategoryName}${tx.subcategoryIsArchived ? ' (Archived)' : ''}`
                        : '')
                    }
                  />
                ) : null}
                {tx.tags.length > 0 ? (
                  <KeyValueRow
                    label="Tags"
                    value={tx.tags.map((t) => `#${t.name}`).join(', ')}
                  />
                ) : null}
                {tx.notes ? <KeyValueRow label="Notes" value={tx.notes} /> : null}
              </View>
            </ListCard>

            {snapshotDetailItem ? (
              <FxConversionBanner
                testID="tx-detail-fx-banner"
                mode="CONVERTED"
                freshness="MANUAL"
                title={snapshotDetailItem.classificationLabel}
                rateSummaryText={snapshotDetailItem.rateDisplayText}
                metaText={`Tx Date ${tx.txDate} · Source: ${snapshotDetailItem.sourceLabel}`}
                onPressDetails={() => setFxDetailOpen(true)}
              />
            ) : isForeignSingleCurrencyTx ? (
              <FxConversionBanner
                testID="tx-detail-fx-banner"
                mode="UNAVAILABLE"
                title={`No historical FX rate for ${tx.currencyCode} -> ${regional.reportingCurrencyCode}`}
                metaText={`Rule 3H-ExactDate: original ${fmtAmount(tx.amountMinor, tx.currencyCode)} preserved; enter an exact-date rate for ${tx.txDate}.`}
                onPressManualRate={() => setManualFxOpen(true)}
              />
            ) : null}

            <View style={styles.actionsRow}>
              <View style={styles.actionItem}>
                <AppButton
                  testID="tx-detail-edit-btn"
                  title="Edit"
                  variant="secondary"
                  disabled={Boolean(mutationErrorReason)}
                  onPress={() =>
                    navigation.navigate('AddEditTransaction', {
                      mode: 'EDIT',
                      transactionId: tx.id,
                    })
                  }
                />
              </View>
              <View style={styles.actionItem}>
                <AppButton
                  testID="tx-detail-duplicate-btn"
                  title="Duplicate"
                  variant="secondary"
                  onPress={() =>
                    navigation.navigate('AddEditTransaction', {
                      mode: 'DUPLICATE',
                      transactionId: tx.id,
                    })
                  }
                />
              </View>
              <View style={styles.actionItem}>
                <AppButton
                  testID="tx-detail-delete-btn"
                  title="Delete"
                  variant="destructive"
                  loading={deleting}
                  disabled={Boolean(mutationErrorReason) || deleting}
                  onPress={() => setDeleteConfirmOpen(true)}
                />
              </View>
            </View>
          </>
        ) : null}
      </PageSurface>

      {tx ? (
        <ConfirmationModal
          visible={deleteConfirmOpen}
          tone="danger"
          title="Delete transaction?"
          description={formatDeleteConfirmationDescription(tx, fromAccount, toAccount, fmtAmount)}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          onConfirm={() => {
            handleConfirmDelete().catch(() => undefined);
          }}
          onCancel={() => setDeleteConfirmOpen(false)}
        />
      ) : null}

      <FxRateDetailSheet
        testID="tx-detail-fx-sheet"
        visible={fxDetailOpen}
        item={snapshotDetailItem}
        onClose={() => setFxDetailOpen(false)}
      />

      {tx ? (
        <ManualFxRateSheet
          testID="tx-detail-manual-fx-sheet"
          visible={manualFxOpen}
          initialBaseCurrency={tx.currencyCode}
          initialQuoteCurrency={regional.reportingCurrencyCode}
          initialEffectiveDate={tx.txDate}
          onSaved={() => {
            setManualFxOpen(false);
            loadDetails().catch(() => undefined);
          }}
          onClose={() => setManualFxOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroCard: { padding: 20, gap: 6 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionItem: { flex: 1 },
});
