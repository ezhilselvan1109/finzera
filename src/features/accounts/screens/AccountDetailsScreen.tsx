import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso, parseUtcIsoTimestamp } from '@core/domain/LocalDate';
import { useSessionStore } from '@core/session/SessionStore';
import { ManualFxRateSheet } from '@features/fx/components/ManualFxRateSheet';
import {
  convertMinorUnitsWithLookup,
  formatRationalRateDecimal,
  resolveCurrentValuationRate,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import {
  getDisplayTitleForTransaction,
  resolveTransactionVisualMeta,
  type TransactionRecord,
} from '@features/transactions/domain/TransactionPolicy';
import { BalanceAdjustmentSheet } from '../components/BalanceAdjustmentSheet';
import type { RootStackParamList } from '@navigation/types';
import {
  type AppIconName,
  AppButton,
  ConfirmationModal,
  EmptyState,
  FxConversionBanner,
  FxRateDetailSheet,
  GradientHeader,
  GradientSurface,
  KeyValueRow,
  ListCard,
  PageSurface,
  ProgressBar,
  SectionHeader,
  StateBanner,
  StatusPill,
  TransactionRow,
  type FxRateDetailItem,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  buildPayNowTransferPrefill,
  computeAvailableCreditMinor,
  computeCreditUtilizationPercent,
  isCreditCardOverLimit,
  type AccountRecord,
} from '../domain/AccountPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'AccountDetails'>;

export function AccountDetailsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const { accountId } = route.params;
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [account, setAccount] = useState<AccountRecord | null>(null);
  const [accountTransactions, setAccountTransactions] = useState<TransactionRecord[]>([]);
  const [fxRates, setFxRates] = useState<FxRateEntry[]>([]);
  const [referenceCount, setReferenceCount] = useState(0);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fxRefreshing, setFxRefreshing] = useState(false);
  const [fxDetailItem, setFxDetailItem] = useState<FxRateDetailItem | null>(null);
  const [manualFxOpen, setManualFxOpen] = useState(false);
  const [adjustBalanceOpen, setAdjustBalanceOpen] = useState(false);

  const loadDetails = useCallback(async () => {
    try {
      const { accountUseCases, txUseCases, fxUseCases } = getAppContainer().ledger;
      const [res, txList, rates] = await Promise.all([
        accountUseCases.getAccountDetails(accountId),
        txUseCases.listTransactionsForAccount(accountId, 15),
        fxUseCases.listRates(),
      ]);
      setAccount(res.account);
      setReferenceCount(res.referenceCount);
      setAccountTransactions(txList);
      setFxRates(rates);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load account details.');
    }
  }, [accountId]);

  useEffect(() => {
    loadDetails().catch(() => undefined);
  }, [loadDetails, focusTick]);

  const fmt = (minor: number, currencyCode: string) =>
    MoneyFormatter.format(minor, {
      currencyCode,
      grouping: regional.numberGrouping,
      decimalSeparator: regional.decimalSeparator,
      symbolPlacement: regional.currencySymbolPlacement,
      masked: isMasked,
    });

  const handleArchiveConfirm = async () => {
    if (!account) return;
    setConfirmArchiveOpen(false);
    try {
      await getAppContainer().ledger.accountUseCases.archiveAccount(account.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to archive account.');
    }
  };

  const handleUnarchive = async () => {
    if (!account) return;
    try {
      await getAppContainer().ledger.accountUseCases.unarchiveAccount(account.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to restore account.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!account) return;
    setConfirmDeleteOpen(false);
    try {
      await getAppContainer().ledger.accountUseCases.deleteUnusedAccount(account.id);
      navigation.goBack();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to delete account.');
    }
  };

  const handlePayNowPress = () => {
    if (!account) return;
    const prefill = buildPayNowTransferPrefill(account);
    navigation.navigate('AddEditTransaction', {
      initialType: prefill.initialType,
      presetToAccountId: prefill.presetToAccountId,
      presetAmountMinor: prefill.presetAmountMinor,
      presetTitle: `Card Payment — ${account.name}`,
    });
  };

  const currentFxEval = useMemo(() => {
    if (!account || account.currencyCode === regional.reportingCurrencyCode) return null;
    const nowRef = parseUtcIsoTimestamp(nowUtcIso());
    const lookup = resolveCurrentValuationRate({
      fromCurrencyCode: account.currencyCode,
      toCurrencyCode: regional.reportingCurrencyCode,
      rates: fxRates,
      referenceNowUtc: nowRef,
    });
    const valMinor = account.accountType === 'CREDIT_CARD' ? account.outstandingMinor : account.currentBalanceMinor;
    const conv = convertMinorUnitsWithLookup(valMinor, lookup);
    return { lookup, conv };
  }, [account, fxRates, regional.reportingCurrencyCode]);

  const handleRefreshAccountFx = async () => {
    if (!account) return;
    setFxRefreshing(true);
    try {
      await getAppContainer().ledger.fxUseCases.refreshRates({
        baseCurrencyCode: regional.reportingCurrencyCode,
        quoteCurrencyCodes: [account.currencyCode],
      });
      await loadDetails();
    } finally {
      setFxRefreshing(false);
    }
  };

  if (!account) {
    return (
      <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
        <GradientHeader
          title="Account Details"
          onBack={() => navigation.goBack()}
          includeTopSafeArea
        />
        <PageSurface>
          {errorMessage ? (
            <StateBanner kind="error" title="Error" description={errorMessage} />
          ) : (
            <EmptyState
              icon="bank"
              title="Account not found"
              description="This account could not be loaded."
            />
          )}
        </PageSurface>
      </View>
    );
  }

  const isCard = account.accountType === 'CREDIT_CARD';
  const availableCredit = isCard
    ? computeAvailableCreditMinor(account.creditLimitMinor, account.outstandingMinor)
    : 0;
  const utilizationPct = isCard
    ? computeCreditUtilizationPercent(account.creditLimitMinor, account.outstandingMinor)
    : 0;
  const overLimit = isCard
    ? isCreditCardOverLimit(account.creditLimitMinor, account.outstandingMinor)
    : false;
  const primaryValueMinor = isCard ? account.outstandingMinor : account.currentBalanceMinor;

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title={account.name}
        subtitle={`${account.accountType === 'CREDIT_CARD' ? 'Credit Card' : account.accountType === 'WALLET' ? 'Wallet' : 'Bank Account'} · ${account.currencyCode}`}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface>
        {errorMessage ? (
          <StateBanner kind="error" title="Operation failed" description={errorMessage} />
        ) : null}

        <GradientSurface preset="header" style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}>
          <View style={styles.heroHeaderRow}>
            <Text style={{ color: tokens.colors.headerSubtext, fontSize: tokens.typography.captionSm.fontSize }}>
              {isCard ? 'Current Outstanding' : 'Current Balance'}
            </Text>
            {account.isArchived ? <StatusPill label="(Archived)" tone="neutral" /> : null}
            {overLimit ? <StatusPill label="Over Limit" tone="danger" /> : null}
          </View>

          <Text
            testID="account-detail-primary-balance"
            style={{
              color: tokens.colors.headerText,
              fontSize: tokens.typography.displayHero.fontSize,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {fmt(primaryValueMinor, account.currencyCode)}
          </Text>

          {isCard && account.creditLimitMinor !== null ? (
            <View style={styles.cardHeroGrid}>
              <View style={styles.heroMetric}>
                <Text style={{ color: tokens.colors.headerSubtext, fontSize: tokens.typography.overlineXs.fontSize }}>
                  CREDIT LIMIT
                </Text>
                <Text style={{ color: tokens.colors.headerText, fontWeight: '700' }}>
                  {fmt(account.creditLimitMinor, account.currencyCode)}
                </Text>
              </View>
              <View style={styles.heroMetric}>
                <Text style={{ color: tokens.colors.headerSubtext, fontSize: tokens.typography.overlineXs.fontSize }}>
                  AVAILABLE CREDIT
                </Text>
                <Text testID="account-detail-available-credit" style={{ color: tokens.colors.headerText, fontWeight: '700' }}>
                  {fmt(availableCredit, account.currencyCode)}
                </Text>
              </View>
            </View>
          ) : null}
        </GradientSurface>

        {currentFxEval ? (
          <FxConversionBanner
            testID="account-detail-fx-banner"
            mode={currentFxEval.conv.available ? 'CONVERTED' : 'UNAVAILABLE'}
            freshness={
              currentFxEval.lookup.available
                ? currentFxEval.lookup.freshness
                : currentFxEval.lookup.reason === 'EXPIRED'
                  ? 'EXPIRED'
                  : undefined
            }
            title={
              currentFxEval.conv.available
                ? `≈ ${fmt(currentFxEval.conv.convertedAmountMinor, regional.reportingCurrencyCode)} (${regional.reportingCurrencyCode})`
                : `Reporting valuation unavailable (${account.currencyCode} -> ${regional.reportingCurrencyCode})`
            }
            rateSummaryText={
              currentFxEval.lookup.available
                ? `1 ${account.currencyCode} = ${formatRationalRateDecimal(currentFxEval.lookup.rateNumerator, currentFxEval.lookup.rateDenominator, 6)} ${regional.reportingCurrencyCode}`
                : currentFxEval.lookup.reason === 'EXPIRED'
                  ? 'Cached rate expired (>7 days). Refresh or set manual rate.'
                  : 'Enter a manual rate or refresh online.'
            }
            onPressDetails={
              currentFxEval.lookup.available
                ? () => {
                    const lk = currentFxEval.lookup;
                    if (!lk.available) return;
                    setFxDetailItem({
                      baseCurrencyCode: lk.fromCurrencyCode,
                      quoteCurrencyCode: lk.toCurrencyCode,
                      rateDisplayText: formatRationalRateDecimal(lk.rateNumerator, lk.rateDenominator, 6),
                      effectiveDate: lk.effectiveDate,
                      retrievedAtUtc: lk.retrievedAtUtc,
                      classificationLabel: lk.rateType === 'MANUAL' ? 'Manual Entry' : 'Cached Provider',
                      sourceLabel: lk.providerName ?? lk.source,
                      freshness: lk.freshness,
                      manualRateId: lk.rateType === 'MANUAL' ? lk.storedRecordId : null,
                    });
                  }
                : undefined
            }
            onPressManualRate={!currentFxEval.conv.available ? () => setManualFxOpen(true) : undefined}
            onPressRefresh={() => {
              handleRefreshAccountFx().catch(() => undefined);
            }}
            refreshing={fxRefreshing}
          />
        ) : null}

        {isCard && account.creditLimitMinor !== null ? (
          <ListCard>
            <View style={styles.sectionGap}>
              <ProgressBar
                progressPercent={Math.min(100, utilizationPct)}
                label={`Credit Utilization (${utilizationPct}%)`}
                tone={overLimit || utilizationPct >= 90 ? 'danger' : utilizationPct >= 75 ? 'warning' : 'primary'}
              />
              {!account.isArchived ? (
                <AppButton
                  testID="account-pay-now-btn"
                  title="Pay Now"
                  onPress={handlePayNowPress}
                />
              ) : null}
            </View>
          </ListCard>
        ) : null}

        <SectionHeader title="Account Information" />
        <ListCard>
          <KeyValueRow label="Account Currency" value={account.currencyCode} />
          <KeyValueRow
            label={isCard ? 'Opening Outstanding' : 'Opening Balance'}
            value={fmt(account.openingBalanceMinor, account.currencyCode)}
          />
          {account.institutionName ? (
            <KeyValueRow label="Institution" value={account.institutionName} />
          ) : null}
          {account.last4Digits ? (
            <KeyValueRow label="Last 4 Digits" value={`•••• ${account.last4Digits}`} />
          ) : null}
          {isCard && account.statementDay !== null ? (
            <KeyValueRow label="Statement Day" value={`Day ${account.statementDay}`} />
          ) : null}
          {isCard && account.dueDay !== null ? (
            <KeyValueRow label="Payment Due Day" value={`Day ${account.dueDay}`} />
          ) : null}
          <KeyValueRow
            label="Lifecycle Status"
            value={account.isArchived ? 'Archived (History Preserved)' : 'Active'}
          />
        </ListCard>

        <View style={styles.actions}>
          {!account.isArchived ? (
            <AppButton
              testID="account-adjust-balance-btn"
              title={isCard ? 'Adjust Outstanding' : 'Adjust Balance'}
              variant="secondary"
              onPress={() => setAdjustBalanceOpen(true)}
            />
          ) : null}
          <AppButton
            testID="account-edit-btn"
            title="Edit Account"
            variant="secondary"
            onPress={() => navigation.navigate('AddEditAccount', { accountId: account.id })}
          />
          {account.isArchived ? (
            <AppButton
              testID="account-unarchive-btn"
              title="Restore Account"
              onPress={handleUnarchive}
            />
          ) : (
            <AppButton
              testID="account-archive-btn"
              title="Archive Account"
              variant="secondary"
              onPress={() => setConfirmArchiveOpen(true)}
            />
          )}
          {referenceCount === 0 ? (
            <AppButton
              testID="account-delete-btn"
              title="Delete Unused Account"
              variant="destructive"
              onPress={() => setConfirmDeleteOpen(true)}
            />
          ) : null}
        </View>

        <SectionHeader
          title="Account Transactions"
          subtitle={`${accountTransactions.length} recent ${account.currencyCode} entries`}
        />
        {accountTransactions.length === 0 ? (
          <EmptyState
            icon="transactions"
            title="No account transactions yet"
            description="Expense, Income, and Transfer records linked to this account will appear here."
          />
        ) : (
          <ListCard padded={false}>
            {accountTransactions.map((row, index) => {
              const meta = resolveTransactionVisualMeta(row);
              const formatted = isMasked
                ? '••••••'
                : `${meta.signPrefix}${fmt(row.amountMinor, row.currencyCode)}`;

              return (
                <View
                  key={row.id}
                  style={[
                    { paddingHorizontal: 14, paddingVertical: 10 },
                    index < accountTransactions.length - 1
                      ? { borderBottomWidth: 1, borderBottomColor: tokens.colors.border }
                      : null,
                  ]}
                >
                  <TransactionRow
                    testID={`account-tx-${row.id}`}
                    title={getDisplayTitleForTransaction(row)}
                    subtitle={`${LocalDateFormatter.formatDate(row.txDate, regional.dateFormat)} · ${LocalDateFormatter.formatTime(row.txTime, regional.timeFormat)}`}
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
        )}
      </PageSurface>

      <ConfirmationModal
        visible={confirmArchiveOpen}
        tone="warning"
        title={`Archive "${account.name}"?`}
        description={
          primaryValueMinor !== 0
            ? `Account has ${fmt(primaryValueMinor, account.currencyCode)} ${isCard ? 'outstanding' : 'balance'}. Archiving removes it from new forms while preserving historical records. Archive anyway?`
            : 'Archiving removes this account from new creation pickers while keeping historical transactions intact.'
        }
        confirmLabel="Archive"
        onConfirm={handleArchiveConfirm}
        onCancel={() => setConfirmArchiveOpen(false)}
      />

      <ConfirmationModal
        visible={confirmDeleteOpen}
        tone="danger"
        title="Delete unused account?"
        description="This account has zero linked transactions and will be permanently removed."
        confirmLabel="Delete"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <ManualFxRateSheet
        visible={manualFxOpen}
        initialBaseCurrency={account.currencyCode}
        initialQuoteCurrency={regional.reportingCurrencyCode}
        onSaved={() => {
          loadDetails().catch(() => undefined);
        }}
        onClose={() => setManualFxOpen(false)}
      />

      <FxRateDetailSheet
        visible={fxDetailItem !== null}
        item={fxDetailItem}
        onClose={() => setFxDetailItem(null)}
        onOverrideManual={() => {
          setFxDetailItem(null);
          setManualFxOpen(true);
        }}
        onClearManual={(rateId) => {
          getAppContainer()
            .ledger.fxUseCases.clearManualRate(rateId)
            .then(() => {
              setFxDetailItem(null);
              loadDetails().catch(() => undefined);
            })
            .catch(() => undefined);
        }}
        onRefreshRates={() => {
          setFxDetailItem(null);
          handleRefreshAccountFx().catch(() => undefined);
        }}
        refreshing={fxRefreshing}
      />

      <BalanceAdjustmentSheet
        testID="account-balance-adjustment-sheet"
        visible={adjustBalanceOpen}
        account={account}
        onSaved={() => {
          loadDetails().catch(() => undefined);
        }}
        onClose={() => setAdjustBalanceOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroCard: { padding: 18, gap: 8 },
  heroHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  cardHeroGrid: { flexDirection: 'row', gap: 16, marginTop: 6 },
  heroMetric: { flex: 1, gap: 2 },
  sectionGap: { gap: 12 },
  actions: { gap: 10 },
});
