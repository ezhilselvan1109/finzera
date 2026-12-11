import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso, parseUtcIsoTimestamp } from '@core/domain/LocalDate';
import { useSessionStore } from '@core/session/SessionStore';
import { FxRatesManagerModal } from '@features/fx/components/FxRatesManagerModal';
import { ManualFxRateSheet } from '@features/fx/components/ManualFxRateSheet';
import {
  evaluateHomeMultiCurrencyValuation,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  AppInput,
  AppSwitch,
  EmptyState,
  FloatingActionButton,
  FxConversionBanner,
  GradientHeader,
  GradientSurface,
  IconButton,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AccountCard } from '../components/AccountCard';
import {
  computeAccountsOverviewSummary,
  type AccountRecord,
  type AccountType,
} from '../domain/AccountPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'AccountsOverview'>;
type FilterTab = 'ALL' | AccountType;

export function AccountsOverviewScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const setHideBalancesSessionOverride = useSessionStore(
    (s) => s.setHideBalancesSessionOverride
  );
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [fxRates, setFxRates] = useState<FxRateEntry[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [typeFilter, setTypeFilter] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fxRefreshing, setFxRefreshing] = useState(false);
  const [manualFxOpen, setManualFxOpen] = useState(false);
  const [fxManagerOpen, setFxManagerOpen] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const { accountUseCases, fxUseCases } = getAppContainer().ledger;
      const [overview, rates] = await Promise.all([
        accountUseCases.getOverview(),
        fxUseCases.listRates(),
      ]);
      setAccounts(overview.accounts);
      setFxRates(rates);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load accounts.');
    } finally {
      setHasLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadAccounts().catch(() => undefined);
  }, [loadAccounts, focusTick]);

  const summary = useMemo(() => computeAccountsOverviewSummary(accounts), [accounts]);
  const fxValuation = useMemo(
    () =>
      evaluateHomeMultiCurrencyValuation({
        accounts,
        reportingCurrencyCode: regional.reportingCurrencyCode,
        rates: fxRates,
        referenceNowUtc: parseUtcIsoTimestamp(nowUtcIso()),
      }),
    [accounts, fxRates, regional.reportingCurrencyCode]
  );

  const handleRefreshRates = async () => {
    setFxRefreshing(true);
    try {
      const quotes = summary.byCurrency
        .map((c) => c.currencyCode)
        .filter((c) => c !== regional.reportingCurrencyCode);
      await getAppContainer().ledger.fxUseCases.refreshRates({
        baseCurrencyCode: regional.reportingCurrencyCode,
        quoteCurrencyCodes:
          quotes.length > 0 ? quotes : [regional.reportingCurrencyCode === 'USD' ? 'EUR' : 'USD'],
      });
      await loadAccounts();
    } finally {
      setFxRefreshing(false);
    }
  };

  const filteredActive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (acc.isArchived) return false;
      if (typeFilter !== 'ALL' && acc.accountType !== typeFilter) return false;
      if (!q) return true;
      return (
        acc.name.toLowerCase().includes(q) ||
        acc.currencyCode.toLowerCase().includes(q) ||
        (acc.institutionName ?? '').toLowerCase().includes(q)
      );
    });
  }, [accounts, searchQuery, typeFilter]);

  const archivedList = useMemo(() => {
    if (!showArchived) return [];
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (!acc.isArchived) return false;
      if (typeFilter !== 'ALL' && acc.accountType !== typeFilter) return false;
      if (!q) return true;
      return acc.name.toLowerCase().includes(q) || acc.currencyCode.toLowerCase().includes(q);
    });
  }, [accounts, searchQuery, showArchived, typeFilter]);

  const bankAccounts = useMemo(
    () => filteredActive.filter((a) => a.accountType === 'BANK'),
    [filteredActive]
  );
  const wallets = useMemo(
    () => filteredActive.filter((a) => a.accountType === 'WALLET'),
    [filteredActive]
  );
  const creditCards = useMemo(
    () => filteredActive.filter((a) => a.accountType === 'CREDIT_CARD'),
    [filteredActive]
  );

  const fmt = (minor: number, currencyCode: string) =>
    MoneyFormatter.format(minor, {
      currencyCode,
      grouping: regional.numberGrouping,
      decimalSeparator: regional.decimalSeparator,
      symbolPlacement: regional.currencySymbolPlacement,
      masked: isMasked,
    });

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Accounts & Cards"
        subtitle={`${summary.activeCount} active · ${summary.archivedCount} archived`}
        onBack={() => navigation.goBack()}
        rightSlot={
          <IconButton
            testID="accounts-eye-toggle"
            icon={isMasked ? 'eyeOff' : 'eye'}
            variant="tinted"
            accessibilityLabel={isMasked ? 'Show balances' : 'Hide balances'}
            onPress={() => setHideBalancesSessionOverride(!isMasked)}
          />
        }
        includeTopSafeArea
      />

      <PageSurface>
        {errorMessage ? (
          <StateBanner kind="error" title="Unable to load accounts" description={errorMessage} />
        ) : null}

        <GradientSurface preset="header" style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}>
          <Text
            style={{
              color: tokens.colors.headerSubtext,
              fontSize: tokens.typography.captionSm.fontSize,
              fontWeight: '600',
            }}
          >
            Net Cash / Card Balance (OD-012)
          </Text>

          {summary.singleCurrencySubtotal &&
          summary.singleCurrencySubtotal.currencyCode === regional.reportingCurrencyCode ? (
            <>
              <Text
                testID="accounts-hero-net-balance"
                style={{
                  color: tokens.colors.headerText,
                  fontSize: tokens.typography.displayHero.fontSize,
                  fontWeight: '700',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {fmt(
                  summary.singleCurrencySubtotal.netCashCardMinor,
                  summary.singleCurrencySubtotal.currencyCode
                )}
              </Text>
              <View style={styles.heroSplit}>
                <View style={styles.heroCol}>
                  <Text style={{ color: tokens.colors.headerSubtext, fontSize: tokens.typography.overlineXs.fontSize }}>
                    BANK & WALLET
                  </Text>
                  <Text style={{ color: tokens.colors.headerText, fontSize: tokens.typography.amountMd.fontSize, fontWeight: '700' }}>
                    {fmt(
                      summary.singleCurrencySubtotal.bankAndWalletMinor,
                      summary.singleCurrencySubtotal.currencyCode
                    )}
                  </Text>
                </View>
                <View style={styles.heroCol}>
                  <Text style={{ color: tokens.colors.headerSubtext, fontSize: tokens.typography.overlineXs.fontSize }}>
                    CREDIT CARD DUE
                  </Text>
                  <Text style={{ color: tokens.colors.headerText, fontSize: tokens.typography.amountMd.fontSize, fontWeight: '700' }}>
                    {fmt(
                      summary.singleCurrencySubtotal.creditCardOutstandingMinor,
                      summary.singleCurrencySubtotal.currencyCode
                    )}
                  </Text>
                </View>
              </View>
            </>
          ) : summary.byCurrency.length > 0 ? (
            <View style={styles.multiCurrencyBox}>
              <Text
                testID="accounts-hero-net-balance"
                style={{
                  color: tokens.colors.headerText,
                  fontSize: tokens.typography.displayHero.fontSize,
                  fontWeight: '700',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {fxValuation.consolidatedAvailable
                  ? fmt(
                      fxValuation.consolidatedNetBalanceMinor ?? 0,
                      regional.reportingCurrencyCode
                    )
                  : 'Unavailable'}
              </Text>
              <Text
                style={{
                  color: tokens.colors.headerSubtext,
                  fontSize: tokens.typography.captionSm.fontSize,
                }}
              >
                {fxValuation.consolidatedAvailable
                  ? `Consolidated in ${regional.reportingCurrencyCode} (native balances below):`
                  : 'Per-currency subtotals shown separately until FX rates are available:'}
              </Text>
              {summary.byCurrency.map((sub) => (
                <View
                  key={sub.currencyCode}
                  style={[
                    styles.subtotalPill,
                    {
                      backgroundColor: tokens.colors.headerSurface,
                      borderColor: tokens.colors.headerBorder,
                      borderRadius: tokens.radius.md,
                    },
                  ]}
                >
                  <Text style={{ color: tokens.colors.headerText, fontWeight: '700' }}>
                    {sub.currencyCode}: {fmt(sub.netCashCardMinor, sub.currencyCode)}
                  </Text>
                  <Text style={{ color: tokens.colors.headerSubtext, fontSize: tokens.typography.captionSm.fontSize }}>
                    Cash {fmt(sub.bankAndWalletMinor, sub.currencyCode)} · Card Due{' '}
                    {fmt(sub.creditCardOutstandingMinor, sub.currencyCode)}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text
              testID="accounts-hero-net-balance"
              style={{
                color: tokens.colors.headerText,
                fontSize: tokens.typography.headingLg.fontSize,
                fontWeight: '700',
              }}
            >
              {fmt(0, regional.reportingCurrencyCode)}
            </Text>
          )}
        </GradientSurface>

        <AppButton
          testID="accounts-open-net-worth-btn"
          title="View Net Worth Balance Sheet"
          variant="secondary"
          onPress={() => navigation.navigate('NetWorth')}
        />

        {summary.byCurrency.some((c) => c.currencyCode !== regional.reportingCurrencyCode) ? (
          <FxConversionBanner
            testID="accounts-fx-banner"
            mode={fxValuation.consolidatedAvailable ? 'CONVERTED' : 'UNAVAILABLE'}
            freshness={
              !fxValuation.consolidatedAvailable
                ? fxValuation.missingPairs.some((p) => p.reason === 'EXPIRED')
                  ? 'EXPIRED'
                  : undefined
                : fxValuation.hasStaleRates
                  ? 'STALE'
                  : 'FRESH'
            }
            title={
              fxValuation.consolidatedAvailable
                ? `Consolidated valuation (${regional.reportingCurrencyCode})`
                : `Rate unavailable for ${fxValuation.missingPairs.map((p) => `${p.from} -> ${p.to}`).join(', ')}`
            }
            onPressDetails={() => setFxManagerOpen(true)}
            onPressManualRate={!fxValuation.consolidatedAvailable ? () => setManualFxOpen(true) : undefined}
            onPressRefresh={() => {
              handleRefreshRates().catch(() => undefined);
            }}
            refreshing={fxRefreshing}
          />
        ) : null}

        <SegmentedControl
          testID="accounts-type-filter"
          value={typeFilter}
          onChange={(v) => setTypeFilter(v as FilterTab)}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'BANK', label: 'Bank' },
            { value: 'WALLET', label: 'Wallet' },
            { value: 'CREDIT_CARD', label: 'Cards' },
          ]}
        />

        <AppInput
          testID="accounts-search-input"
          label="Search Accounts"
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search name, currency, or institution..."
          leftAdornment={<AppIcon name="search" size={18} color={tokens.colors.textMuted} />}
        />

        {summary.archivedCount > 0 ? (
          <ListCard>
            <AppSwitch
              testID="accounts-show-archived-switch"
              label={`Show Archived Accounts (${summary.archivedCount})`}
              description="Archived accounts stay hidden from new transaction pickers"
              value={showArchived}
              onValueChange={setShowArchived}
            />
          </ListCard>
        ) : null}

        {hasLoaded && filteredActive.length === 0 && archivedList.length === 0 ? (
          <EmptyState
            icon="bank"
            title="No accounts yet"
            description="Add your bank accounts, cash wallets, and credit cards to organize local balances."
            actionLabel="Add Account"
            onAction={() => navigation.navigate('AddEditAccount')}
          />
        ) : (
          <View style={styles.sections}>
            {bankAccounts.length > 0 ? (
              <View style={styles.section}>
                <SectionHeader title={`Bank Accounts (${bankAccounts.length})`} />
                {bankAccounts.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    testID={`account-card-${acc.id}`}
                    account={acc}
                    masked={isMasked}
                    onPress={() => navigation.navigate('AccountDetails', { accountId: acc.id })}
                  />
                ))}
              </View>
            ) : null}

            {wallets.length > 0 ? (
              <View style={styles.section}>
                <SectionHeader title={`Wallets & Cash (${wallets.length})`} />
                {wallets.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    testID={`account-card-${acc.id}`}
                    account={acc}
                    masked={isMasked}
                    onPress={() => navigation.navigate('AccountDetails', { accountId: acc.id })}
                  />
                ))}
              </View>
            ) : null}

            {creditCards.length > 0 ? (
              <View style={styles.section}>
                <SectionHeader title={`Credit Cards (${creditCards.length})`} />
                {creditCards.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    testID={`account-card-${acc.id}`}
                    account={acc}
                    masked={isMasked}
                    onPress={() => navigation.navigate('AccountDetails', { accountId: acc.id })}
                  />
                ))}
              </View>
            ) : null}

            {archivedList.length > 0 ? (
              <View style={styles.section}>
                <SectionHeader
                  title={`Archived (${archivedList.length})`}
                  subtitle="Retained for historical records"
                />
                {archivedList.map((acc) => (
                  <AccountCard
                    key={acc.id}
                    testID={`account-card-${acc.id}`}
                    account={acc}
                    masked={isMasked}
                    onPress={() => navigation.navigate('AccountDetails', { accountId: acc.id })}
                  />
                ))}
              </View>
            ) : null}

            {summary.byCurrency.length > 0 ? (
              <ListCard>
                <KeyValueRow
                  label="Multi-Currency Isolation"
                  value={summary.byCurrency.map((b) => b.currencyCode).join(', ')}
                />
              </ListCard>
            ) : null}

            <AppButton
              testID="accounts-add-cta"
              title="Add Account"
              variant="secondary"
              onPress={() => navigation.navigate('AddEditAccount')}
            />
          </View>
        )}
      </PageSurface>

      <FloatingActionButton
        testID="accounts-add-fab"
        accessibilityLabel="Add Account"
        onPress={() => navigation.navigate('AddEditAccount')}
      />

      <ManualFxRateSheet
        visible={manualFxOpen}
        initialBaseCurrency={
          fxValuation.missingPairs[0]?.from ??
          summary.byCurrency.find((c) => c.currencyCode !== regional.reportingCurrencyCode)?.currencyCode ??
          'USD'
        }
        initialQuoteCurrency={regional.reportingCurrencyCode}
        onSaved={() => {
          loadAccounts().catch(() => undefined);
        }}
        onClose={() => setManualFxOpen(false)}
      />

      <FxRatesManagerModal
        visible={fxManagerOpen}
        reportingCurrencyCode={regional.reportingCurrencyCode}
        accountCurrencies={summary.byCurrency.map((c) => c.currencyCode)}
        onRatesChanged={() => {
          loadAccounts().catch(() => undefined);
        }}
        onClose={() => setFxManagerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroCard: { padding: 16, gap: 10 },
  heroSplit: { flexDirection: 'row', gap: 16, marginTop: 4 },
  heroCol: { flex: 1, gap: 2 },
  multiCurrencyBox: { gap: 8 },
  subtotalPill: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  sections: { gap: 14, paddingBottom: 80 },
  section: { gap: 8 },
});
