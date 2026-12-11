import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso } from '@core/domain/LocalDate';
import { toMoneyMinorUnits, type MoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { ManualFxRateSheet } from '@features/fx/components/ManualFxRateSheet';
import {
  AttachmentFullscreenModal,
  type PreviewableAttachment,
} from '@features/attachments/components/AttachmentFullscreenModal';
import {
  TransactionAttachmentsCard,
  type DisplayTransactionAttachment,
} from '@features/attachments/components/TransactionAttachmentsCard';
import type { AttachmentWithIntegrity } from '@features/attachments/use-cases/AttachmentUseCases';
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
import { RecordRefundSheet } from '../components/RecordRefundSheet';
import {
  getDisplayTitleForTransaction,
  resolveTransactionVisualMeta,
  type TransactionRecord,
} from '../domain/TransactionPolicy';
import {
  assertTransactionDeletable,
  assertTransactionEditable,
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
  const [allAccounts, setAllAccounts] = useState<AccountRecord[]>([]);
  const [activeRefundCount, setActiveRefundCount] = useState(0);
  const [totalRefundedMinor, setTotalRefundedMinor] = useState<MoneyMinorUnits>(toMoneyMinorUnits(0));
  const [refundableRemainingMinor, setRefundableRemainingMinor] = useState<MoneyMinorUnits>(
    toMoneyMinorUnits(0)
  );
  const [refunds, setRefunds] = useState<readonly TransactionRecord[]>([]);
  const [parentTx, setParentTx] = useState<TransactionRecord | null>(null);
  const [recordRefundOpen, setRecordRefundOpen] = useState(false);
  const [fxRates, setFxRates] = useState<FxRateEntry[]>([]);
  const [fxDetailOpen, setFxDetailOpen] = useState(false);
  const [manualFxOpen, setManualFxOpen] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentWithIntegrity[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewableAttachment | null>(null);

  const loadDetails = useCallback(async () => {
    try {
      const { txUseCases, accountUseCases, fxUseCases, attachmentUseCases } =
        getAppContainer().ledger;
      const [details, ratesList, accountsList, loadedAtts] = await Promise.all([
        txUseCases.getTransactionDetails(transactionId),
        fxUseCases.listRates(),
        accountUseCases.listAccounts({ includeArchived: true }),
        attachmentUseCases.listForTransaction(transactionId),
      ]);
      setAttachments(loadedAtts);
      setTx(details.transaction);
      setActiveRefundCount(details.activeRefundCount);
      setTotalRefundedMinor(details.totalRefundedMinor);
      setRefundableRemainingMinor(details.refundableRemainingMinor);
      setRefunds(details.refunds);
      setParentTx(details.parentTransaction);
      setFxRates(ratesList);
      setAllAccounts(accountsList);
      if (details.transaction) {
        const from = accountsList.find((a) => a.id === details.transaction?.accountId) ?? null;
        const to = details.transaction.toAccountId
          ? accountsList.find((a) => a.id === details.transaction?.toAccountId) ?? null
          : null;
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

  let editErrorReason: string | null = null;
  let deleteErrorReason: string | null = null;
  if (tx) {
    try {
      assertTransactionEditable(tx, activeRefundCount);
    } catch (err) {
      editErrorReason = err instanceof Error ? err.message : 'Transaction cannot be edited.';
    }
    try {
      assertTransactionDeletable(tx, activeRefundCount);
    } catch (err) {
      deleteErrorReason = err instanceof Error ? err.message : 'Transaction is locked.';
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
  const signPrefix = tx ? resolveTransactionVisualMeta(tx).signPrefix : '';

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
            description="Debt principal and repayment entries cannot be edited or deleted directly here. Manage them via Debts & Contacts."
            actionLabel={tx.debtId ? 'Open Debt' : undefined}
            onAction={
              tx.debtId
                ? () => navigation.navigate('DebtDetails', { debtId: tx.debtId! })
                : undefined
            }
          />
        ) : null}

        {tx ? (
          <>
            <GradientSurface preset="header" style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}>
              <View style={styles.heroTopRow}>
                <StatusPill label={tx.txType} tone="info" />
                {tx.txType === 'ADJUSTMENT' ? (
                  <KeyValueRow
                    label={tx.accountType === 'CREDIT_CARD' ? 'Outstanding Delta' : 'Balance Delta'}
                    value={
                      isMasked
                        ? '••••••'
                        : `${signPrefix}${fmtAmount(tx.amountMinor, tx.currencyCode)}`
                    }
                  />
                ) : null}
                {tx.isSplit ? (
                  <StatusPill label={`Split (${tx.splits.length})`} tone="info" />
                ) : null}
                {tx.txType === 'EXPENSE' && totalRefundedMinor > 0 ? (
                  <StatusPill
                    label={
                      refundableRemainingMinor === 0
                        ? 'Fully Refunded'
                        : `Refunded ${isMasked ? '••••' : fmtAmount(totalRefundedMinor, tx.currencyCode)}`
                    }
                    tone="success"
                  />
                ) : null}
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
                {tx.txType === 'ADJUSTMENT' ? (
                  <KeyValueRow
                    label={tx.accountType === 'CREDIT_CARD' ? 'Outstanding Delta' : 'Balance Delta'}
                    value={
                      isMasked
                        ? '••••••'
                        : `${signPrefix}${fmtAmount(tx.amountMinor, tx.currencyCode)}`
                    }
                  />
                ) : null}
                {tx.isSplit ? (
                  <KeyValueRow
                    label="Category"
                    value={`Split across ${tx.splits.length} categories`}
                  />
                ) : tx.categoryName ? (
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

            {tx.isSplit && tx.splits.length > 0 ? (
              <ListCard testID="tx-detail-split-breakdown">
                <View style={{ gap: 4 }}>
                  <Text
                    style={{
                      color: tokens.colors.textPrimary,
                      fontWeight: '700',
                      fontSize: 15,
                      marginBottom: 4,
                    }}
                  >
                    Split Breakdown ({tx.splits.length} categories)
                  </Text>
                  {tx.splits.map((split) => {
                    const catLabel =
                      `${split.categoryName ?? 'Category'}${split.categoryIsArchived ? ' (Archived)' : ''}` +
                      (split.subcategoryName
                        ? ` / ${split.subcategoryName}${split.subcategoryIsArchived ? ' (Archived)' : ''}`
                        : '');
                    const labelWithNote = split.note ? `${catLabel} · ${split.note}` : catLabel;
                    return (
                      <KeyValueRow
                        key={split.id}
                        label={labelWithNote}
                        value={isMasked ? '••••••' : fmtAmount(split.amountMinor, tx.currencyCode)}
                      />
                    );
                  })}
                  <KeyValueRow
                    label="Total Split Amount"
                    value={isMasked ? '••••••' : fmtAmount(tx.amountMinor, tx.currencyCode)}
                  />
                </View>
              </ListCard>
            ) : null}

            {tx.txType === 'REFUND' && parentTx ? (
              <ListCard testID="tx-detail-refund-parent-card">
                <View style={{ gap: 6 }}>
                  <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
                    Linked Original Expense
                  </Text>
                  <KeyValueRow
                    label="Original Expense"
                    value={getDisplayTitleForTransaction(parentTx)}
                  />
                  <KeyValueRow
                    label="Original Amount"
                    value={isMasked ? '••••••' : fmtAmount(parentTx.amountMinor, parentTx.currencyCode)}
                  />
                  <AppButton
                    testID="tx-detail-view-parent-btn"
                    title="View Original Expense"
                    variant="secondary"
                    onPress={() =>
                      navigation.push('TransactionDetails', { transactionId: parentTx.id })
                    }
                  />
                </View>
              </ListCard>
            ) : null}

            {tx.txType === 'EXPENSE' && (refundableRemainingMinor > 0 || refunds.length > 0) ? (
              <ListCard testID="tx-detail-refunds-card">
                <View style={{ gap: 8 }}>
                  <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
                    Expense Refunds ({refunds.length})
                  </Text>
                  <KeyValueRow
                    label="Total Refunded"
                    value={isMasked ? '••••••' : fmtAmount(totalRefundedMinor, tx.currencyCode)}
                  />
                  <KeyValueRow
                    label="Remaining Refundable"
                    value={isMasked ? '••••••' : fmtAmount(refundableRemainingMinor, tx.currencyCode)}
                  />
                  {refunds.map((rf) => (
                    <Pressable
                      key={rf.id}
                      testID={`tx-detail-refund-item-${rf.id}`}
                      onPress={() =>
                        navigation.push('TransactionDetails', { transactionId: rf.id })
                      }
                      style={{ paddingVertical: 4 }}
                    >
                      <KeyValueRow
                        label={`${LocalDateFormatter.formatDate(rf.txDate, regional.dateFormat)} · ${rf.accountName}${rf.categoryName ? ` (${rf.categoryName})` : ''}`}
                        value={isMasked ? '••••••' : `+${fmtAmount(rf.amountMinor, rf.currencyCode)}`}
                      />
                    </Pressable>
                  ))}
                  {refundableRemainingMinor > 0 ? (
                    <AppButton
                      testID="tx-detail-record-refund-btn"
                      title="Record Refund"
                      variant="secondary"
                      onPress={() => setRecordRefundOpen(true)}
                    />
                  ) : null}
                </View>
              </ListCard>
            ) : null}

            {tx.txType === 'EXPENSE' && activeRefundCount > 0 ? (
              <StateBanner
                kind="info"
                title="Parent Locked While Refunds Exist (OD-P5-03)"
                description="Delete linked refunds below before editing or deleting this expense."
              />
            ) : null}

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

            <TransactionAttachmentsCard
              testID="tx-detail-attachments"
              items={attachments.map((a): DisplayTransactionAttachment => ({
                id: a.id,
                fileName: a.fileName,
                mimeType: a.mimeType,
                fileSizeBytes: a.fileSizeBytes,
                integrityStatus: a.integrityStatus,
                localUri: a.localUri,
              }))}
              errorMessage={attachmentError}
              onCaptureCamera={() => {
                setAttachmentError(null);
                void getAppContainer()
                  .ledger.attachmentUseCases.pickCameraAndAttach(tx.id)
                  .then((added) => {
                    if (added) void loadDetails();
                  })
                  .catch((err) =>
                    setAttachmentError(err instanceof Error ? err.message : 'Camera capture failed.')
                  );
              }}
              onPickGallery={() => {
                setAttachmentError(null);
                void getAppContainer()
                  .ledger.attachmentUseCases.pickGalleryAndAttach(tx.id)
                  .then((added) => {
                    if (added) void loadDetails();
                  })
                  .catch((err) =>
                    setAttachmentError(err instanceof Error ? err.message : 'Gallery picker failed.')
                  );
              }}
              onPickDocument={() => {
                setAttachmentError(null);
                void getAppContainer()
                  .ledger.attachmentUseCases.pickDocumentAndAttach(tx.id)
                  .then((added) => {
                    if (added) void loadDetails();
                  })
                  .catch((err) =>
                    setAttachmentError(err instanceof Error ? err.message : 'Document import failed.')
                  );
              }}
              onPressItem={(item) => {
                const match = attachments.find((a) => a.id === item.id);
                if (match) {
                  setPreviewAttachment({ ...match, txTitle: displayTitle });
                }
              }}
              onRemoveItem={(item) => {
                void getAppContainer()
                  .ledger.attachmentUseCases.removeAttachment(item.id, true)
                  .then(() => loadDetails())
                  .catch((err) =>
                    setAttachmentError(err instanceof Error ? err.message : 'Unable to remove attachment.')
                  );
              }}
            />

            <View style={styles.actionsRow}>
              <View style={styles.actionItem}>
                <AppButton
                  testID="tx-detail-edit-btn"
                  title="Edit"
                  variant="secondary"
                  disabled={Boolean(editErrorReason)}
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
                  disabled={tx.txType === 'REFUND' || tx.txType === 'ADJUSTMENT'}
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
                  disabled={Boolean(deleteErrorReason) || deleting}
                  onPress={() => setDeleteConfirmOpen(true)}
                />
              </View>
            </View>

            {!tx.scheduledTransactionId &&
            !tx.isSplit &&
            !isDebtLinkedTxType(tx.txType) &&
            tx.debtId === null &&
            (tx.txType === 'EXPENSE' ||
              tx.txType === 'INCOME' ||
              (tx.txType === 'TRANSFER' && !isCrossCurrencyTransfer)) ? (
              <AppButton
                testID="tx-detail-add-schedule-btn"
                title="Add to Schedule"
                variant="outline"
                onPress={() =>
                  navigation.navigate('AddEditSchedule', {
                    presetTxType: tx.txType as 'EXPENSE' | 'INCOME' | 'TRANSFER',
                    presetTitle: displayTitle,
                    presetAmountMinor: tx.amountMinor,
                    presetAccountId: tx.accountId,
                    presetToAccountId: tx.toAccountId ?? undefined,
                    presetCategoryId: tx.categoryId,
                    presetSubcategoryId: tx.subcategoryId,
                    presetNotes: tx.notes,
                  })
                }
              />
            ) : null}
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
        <>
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
          <RecordRefundSheet
            testID="tx-detail-refund-sheet"
            visible={recordRefundOpen}
            parentTx={tx}
            remainingRefundableMinor={refundableRemainingMinor}
            accounts={allAccounts}
            onSaved={() => {
              loadDetails().catch(() => undefined);
            }}
            onClose={() => setRecordRefundOpen(false)}
          />
          <AttachmentFullscreenModal
            visible={previewAttachment !== null}
            item={previewAttachment}
            onClose={() => setPreviewAttachment(null)}
            onDeleteAttachment={async (attachmentId) => {
              await getAppContainer().ledger.attachmentUseCases.removeAttachment(attachmentId, true);
              await loadDetails();
            }}
          />
        </>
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
