import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  EmptyState,
  FxConversionBanner,
  GradientHeader,
  GradientSurface,
  IconButton,
  KeyValueRow,
  ListCard,
  PageSurface,
  ProgressBar,
  SectionHeader,
  StateBanner,
} from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type { NetWorthBalanceSheetSnapshot, NetWorthLineItem } from '../domain/NetWorthPolicy';

type Props = NativeStackScreenProps<RootStackParamList, 'NetWorth'>;

export function NetWorthScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const setHideBalancesSessionOverride = useSessionStore((s) => s.setHideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [sheet, setSheet] = useState<NetWorthBalanceSheetSnapshot | null>(null);
  const [activeGoalsCount, setActiveGoalsCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const data = await getAppContainer().ledger.getNetWorthUseCase.execute();
      setSheet(data.balanceSheet);
      setActiveGoalsCount(data.activeGoalsCount);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to calculate Net Worth.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, focusTick]);

  const fmt = useCallback(
    (minor: number, currencyCode: string, showSign = false) =>
      MoneyFormatter.format(minor, {
        currencyCode,
        grouping: regional.numberGrouping,
        decimalSeparator: regional.decimalSeparator,
        symbolPlacement: regional.currencySymbolPlacement,
        showSign,
        masked: isMasked,
      }),
    [
      isMasked,
      regional.currencySymbolPlacement,
      regional.decimalSeparator,
      regional.numberGrouping,
    ]
  );

  const navigateItem = (item: NetWorthLineItem) => {
    if (item.targetRoute === 'AccountDetails') {
      navigation.navigate('AccountDetails', { accountId: item.id });
    } else {
      navigation.navigate('DebtDetails', { debtId: item.id });
    }
  };

  const renderSection = (title: string, items: readonly NetWorthLineItem[], emptyCopy: string) => (
    <ListCard>
      <View style={styles.sectionBody}>
        <Text style={{ color: tokens.colors.textPrimary, fontSize: 15, fontWeight: '700' }}>
          {title} ({items.length})
        </Text>
        {items.length === 0 ? (
          <Text style={{ color: tokens.colors.textMuted, fontSize: 13 }}>{emptyCopy}</Text>
        ) : (
          items.map((item) => (
            <Pressable
              key={item.id}
              testID={`net-worth-item-${item.id}`}
              accessibilityRole="button"
              onPress={() => navigateItem(item)}
            >
              <KeyValueRow
                label={item.label}
                value={
                  item.nativeCurrencyCode !== regional.reportingCurrencyCode &&
                  item.fxAvailable &&
                  item.convertedAmountMinor !== null
                    ? `${fmt(item.nativeAmountMinor, item.nativeCurrencyCode)} (≈ ${fmt(item.convertedAmountMinor, regional.reportingCurrencyCode)})`
                    : !item.fxAvailable
                      ? `${fmt(item.nativeAmountMinor, item.nativeCurrencyCode)} · FX unavail.`
                      : fmt(item.nativeAmountMinor, item.nativeCurrencyCode)
                }
              />
            </Pressable>
          ))
        )}
      </View>
    </ListCard>
  );

  const netWorthMinor = sheet?.consolidatedNetWorthMinor ?? null;
  const assetsMinor = sheet?.consolidatedAssetsMinor ?? null;
  const liabilitiesMinor = sheet?.consolidatedLiabilitiesMinor ?? null;
  const assetSharePct =
    assetsMinor !== null &&
    liabilitiesMinor !== null &&
    assetsMinor + liabilitiesMinor > 0
      ? Math.round((assetsMinor * 100) / (assetsMinor + liabilitiesMinor))
      : 100;

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="net-worth-header"
        title="Net Worth Balance Sheet"
        subtitle="Total Assets − Total Liabilities (BR-FIN-018)"
        onBack={() => navigation.goBack()}
        rightSlot={
          <IconButton
            testID="net-worth-eye-toggle"
            icon={isMasked ? 'eyeOff' : 'eye'}
            variant="tinted"
            accessibilityLabel={isMasked ? 'Show amounts' : 'Hide amounts'}
            onPress={() => setHideBalancesSessionOverride(!isMasked)}
          />
        }
        includeTopSafeArea
      />

      <PageSurface contentContainerStyle={styles.scrollContent}>
        {errorMessage ? (
          <StateBanner kind="error" title="Net Worth error" description={errorMessage} />
        ) : null}

        <GradientSurface
          preset="header"
          style={[styles.heroCard, { borderRadius: tokens.radius.xl }]}
        >
          <Text style={{ color: tokens.colors.headerSubtext, fontSize: 13, fontWeight: '600' }}>
            Current Net Worth ({regional.reportingCurrencyCode})
          </Text>
          <Text
            testID="net-worth-hero-value"
            style={{
              color:
                netWorthMinor !== null && netWorthMinor < 0
                  ? tokens.colors.warningBg
                  : tokens.colors.headerText,
              fontSize: tokens.typography.displayHero.fontSize,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {sheet === null
              ? fmt(0, regional.reportingCurrencyCode)
              : sheet.consolidatedAvailable && netWorthMinor !== null
                ? fmt(netWorthMinor, sheet.reportingCurrencyCode, netWorthMinor < 0)
                : 'FX Unavailable'}
          </Text>

          {sheet?.consolidatedAvailable &&
          assetsMinor !== null &&
          liabilitiesMinor !== null ? (
            <View style={styles.heroSplit}>
              <View style={styles.heroCol}>
                <Text style={{ color: tokens.colors.headerSubtext, fontSize: 11, fontWeight: '700' }}>
                  TOTAL ASSETS
                </Text>
                <Text style={{ color: tokens.colors.headerText, fontSize: 16, fontWeight: '700' }}>
                  {fmt(assetsMinor, sheet.reportingCurrencyCode)}
                </Text>
              </View>
              <View style={styles.heroCol}>
                <Text style={{ color: tokens.colors.headerSubtext, fontSize: 11, fontWeight: '700' }}>
                  TOTAL LIABILITIES
                </Text>
                <Text style={{ color: tokens.colors.headerText, fontSize: 16, fontWeight: '700' }}>
                  {fmt(liabilitiesMinor, sheet.reportingCurrencyCode)}
                </Text>
              </View>
            </View>
          ) : null}
        </GradientSurface>

        {sheet && sheet.nativeByCurrency.some((b) => b.currencyCode !== sheet.reportingCurrencyCode) ? (
          <FxConversionBanner
            testID="net-worth-fx-banner"
            mode={sheet.consolidatedAvailable ? 'CONVERTED' : 'UNAVAILABLE'}
            freshness={
              !sheet.consolidatedAvailable
                ? sheet.missingFxPairs.some((p) => p.reason === 'EXPIRED')
                  ? 'EXPIRED'
                  : undefined
                : sheet.hasStaleRates
                  ? 'STALE'
                  : 'FRESH'
            }
            title={
              sheet.consolidatedAvailable
                ? `Current FX valuation in ${sheet.reportingCurrencyCode}`
                : `FX unavailable for ${sheet.missingFxPairs.map((p) => `${p.from}->${p.to}`).join(', ')}`
            }
            metaText="Net Worth uses latest non-expired FX rates without altering historical transaction snapshots."
            onPressManualRate={() => navigation.navigate('Settings')}
          />
        ) : null}

        {sheet && sheet.consolidatedAvailable && assetsMinor !== null && liabilitiesMinor !== null ? (
          <ListCard>
            <ProgressBar
              progressPercent={assetSharePct}
              label={`Assets ${fmt(assetsMinor, sheet.reportingCurrencyCode)} vs Liabilities ${fmt(liabilitiesMinor, sheet.reportingCurrencyCode)}`}
              tone={netWorthMinor !== null && netWorthMinor < 0 ? 'danger' : 'success'}
            />
          </ListCard>
        ) : null}

        {sheet && sheet.nativeByCurrency.length === 0 ? (
          <EmptyState
            icon="bank"
            title="No accounts or open debts yet"
            description="Create a bank account, wallet, or lending entry to build your Net Worth balance sheet."
          />
        ) : sheet ? (
          <>
            {sheet.nativeByCurrency.length > 0 ? (
              <ListCard testID="net-worth-native-buckets">
                <View style={styles.sectionBody}>
                  <Text style={{ color: tokens.colors.textPrimary, fontSize: 15, fontWeight: '700' }}>
                    Per-Currency Balance Sheet
                  </Text>
                  {sheet.nativeByCurrency.map((b) => (
                    <KeyValueRow
                      key={b.currencyCode}
                      label={`${b.currencyCode} (Assets ${fmt(b.totalAssetsMinor, b.currencyCode)} − Liab ${fmt(b.totalLiabilitiesMinor, b.currencyCode)})`}
                      value={fmt(b.netWorthMinor, b.currencyCode, b.netWorthMinor < 0)}
                    />
                  ))}
                </View>
              </ListCard>
            ) : null}

            <SectionHeader title="Assets" subtitle="Bank, Wallet/Cash & Open Lending Receivables" />
            {renderSection('Bank Accounts', sheet.bankItems, 'No active bank accounts.')}
            {renderSection('Wallets & Cash', sheet.walletItems, 'No active wallets or cash accounts.')}
            {renderSection('Lending Receivables', sheet.lendingItems, 'No open lending receivables.')}

            <SectionHeader title="Liabilities" subtitle="Credit Card Dues & Open Borrowings" />
            {renderSection('Credit Card Outstandings', sheet.cardItems, 'No active credit cards.')}
            {renderSection('Borrowing Liabilities', sheet.borrowingItems, 'No open borrowing liabilities.')}

            <StateBanner
              kind="info"
              title="Savings Goals Excluded from Extra Asset Sum"
              description={
                activeGoalsCount > 0
                  ? `${activeGoalsCount} active savings goal(s) represent funds already held inside your accounts and are not double-counted in Net Worth (BR-FIN-017 / OD-P7-03).`
                  : 'Savings goal balances inside your accounts are never double-counted in Net Worth (BR-FIN-017).'
              }
            />
          </>
        ) : null}
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { gap: 12, paddingBottom: 32 },
  heroCard: { padding: 18, gap: 8 },
  heroSplit: { flexDirection: 'row', gap: 16, marginTop: 4 },
  heroCol: { flex: 1, gap: 2 },
  sectionBody: { gap: 8 },
});
