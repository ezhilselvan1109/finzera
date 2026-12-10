import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { nowUtcIso, todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  addMinorUnits,
  subtractMinorUnits,
  toMoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import type { CategoryRecord } from '@features/categories/domain/CategoryPolicy';
import { ManualFxRateSheet } from '@features/fx/components/ManualFxRateSheet';
import {
  resolveTransactionReportingAmount,
  type FxRateEntry,
} from '@features/fx/domain/FxConversionPolicy';
import type { TagRecord } from '@features/tags/domain/TagPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  type AppIconName,
  EmptyState,
  FilterChipGroup,
  FloatingActionButton,
  FxConversionBanner,
  GradientHeader,
  IconButton,
  ListCard,
  MetricCard,
  SearchField,
  SectionHeader,
  SegmentedControl,
  StateBanner,
  TransactionRow,
  UndoSnackbar,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { FilterTransactionsSheet } from '../components/FilterTransactionsSheet';
import {
  countActiveFilterFacets,
  EMPTY_TRANSACTION_FILTER_SPEC,
  resolveLedgerPeriodRange,
  shiftLedgerAnchorDate,
  type CurrencyCashflowSubtotal,
  type LedgerPeriodMode,
  type LedgerTypeTab,
  type TransactionFilterSpec,
} from '../domain/TransactionFilterPolicy';
import {
  getDisplayTitleForTransaction,
  type TransactionRecord,
} from '../domain/TransactionPolicy';

interface TransactionsListScreenProps {
  readonly navigation: NativeStackNavigationProp<RootStackParamList, 'WorkspaceShell'>;
}

const TYPE_TABS: readonly { value: LedgerTypeTab; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'INCOME', label: 'Income' },
  { value: 'TRANSFER', label: 'Transfer' },
];

const VIEW_PILLS: readonly { value: LedgerPeriodMode; label: string }[] = [
  { value: 'DAY', label: 'Day' },
  { value: 'CALENDAR', label: 'Calendar' },
  { value: 'CUSTOM', label: 'Custom' },
];

export function TransactionsListScreen({ navigation }: TransactionsListScreenProps) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const pendingUndoDelete = useSessionStore((s) => s.pendingUndoDelete);
  const setPendingUndoDelete = useSessionStore((s) => s.setPendingUndoDelete);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [typeTab, setTypeTab] = useState<LedgerTypeTab>('ALL');
  const [periodMode, setPeriodMode] = useState<LedgerPeriodMode>(
    regional.defaultTxView === 'DAY' ? 'DAY' : 'CALENDAR'
  );
  const [anchorDate, setAnchorDate] = useState<LocalDate>(todayLocalDate());
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [filterSpec, setFilterSpec] = useState<TransactionFilterSpec>(
    EMPTY_TRANSACTION_FILTER_SPEC
  );

  const [items, setItems] = useState<readonly TransactionRecord[]>([]);
  const [cashflowByCurrency, setCashflowByCurrency] = useState<
    readonly CurrencyCashflowSubtotal[]
  >([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [fxRates, setFxRates] = useState<FxRateEntry[]>([]);
  const [manualFxContext, setManualFxContext] = useState<{
    baseCurrency: string;
    txDate: LocalDate;
  } | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const activeRange = useMemo(
    () => resolveLedgerPeriodRange(periodMode === 'CUSTOM' ? 'CALENDAR' : periodMode, anchorDate),
    [anchorDate, periodMode]
  );

  const loadLedger = useCallback(async () => {
    try {
      const { txUseCases, accountUseCases, categoryUseCases, tagUseCases, fxUseCases } =
        getAppContainer().ledger;
      const [ledgerRes, accList, catList, tagList, ratesList] = await Promise.all([
        txUseCases.queryLedger({
          typeTab,
          startDate: filterSpec.fromDate ? null : activeRange.startDate,
          endDate: filterSpec.toDate ? null : activeRange.endDate,
          searchQuery: debouncedSearch,
          filterSpec,
        }),
        accountUseCases.listAccounts({ includeArchived: true }),
        categoryUseCases.listCategories({ includeArchived: true }),
        tagUseCases.listTags(),
        fxUseCases.listRates(),
      ]);

      setItems(ledgerRes.items);
      setCashflowByCurrency(ledgerRes.cashflowByCurrency);
      setAccounts(accList);
      setCategories(catList);
      setTags(tagList);
      setFxRates(ratesList);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load transactions.');
    } finally {
      setHasLoaded(true);
    }
  }, [
    activeRange.endDate,
    activeRange.startDate,
    debouncedSearch,
    filterSpec,
    typeTab,
  ]);

  useEffect(() => {
    loadLedger().catch(() => undefined);
  }, [loadLedger, focusTick]);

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

  const groupedSections = useMemo(() => {
    const groups = new Map<LocalDate, TransactionRecord[]>();
    for (const row of items) {
      const bucket = groups.get(row.txDate) ?? [];
      bucket.push(row);
      groups.set(row.txDate, bucket);
    }
    return Array.from(groups.entries());
  }, [items]);

  const activeFilterCount = countActiveFilterFacets(filterSpec);
  const hasMixedCurrencies = cashflowByCurrency.some(
    (c) => c.currencyCode !== regional.reportingCurrencyCode
  );

  const historicalCashflowSummary = useMemo(() => {
    const referenceNowUtc = nowUtcIso();
    const rowResolution = new Map<
      string,
      ReturnType<typeof resolveTransactionReportingAmount>
    >();

    let consolidatedIncomeMinor = toMoneyMinorUnits(0);
    let consolidatedExpenseMinor = toMoneyMinorUnits(0);
    let missingHistoricalSample: { baseCurrency: string; txDate: LocalDate } | null = null;

    for (const row of items) {
      if (row.txType === 'TRANSFER') {
        continue;
      }
      const res = resolveTransactionReportingAmount({
        transaction: row,
        targetReportingCurrencyCode: regional.reportingCurrencyCode,
        rates: fxRates,
        referenceNowUtc,
      });
      rowResolution.set(row.id, res);

      if (row.txType === 'INCOME' || row.txType === 'REFUND') {
        if (res.available) {
          consolidatedIncomeMinor = addMinorUnits(consolidatedIncomeMinor, res.amountMinor);
        } else if (!missingHistoricalSample) {
          missingHistoricalSample = { baseCurrency: row.currencyCode, txDate: row.txDate };
        }
      } else if (row.txType === 'EXPENSE' || row.txType === 'ADJUSTMENT') {
        if (res.available) {
          consolidatedExpenseMinor = addMinorUnits(consolidatedExpenseMinor, res.amountMinor);
        } else if (!missingHistoricalSample) {
          missingHistoricalSample = { baseCurrency: row.currencyCode, txDate: row.txDate };
        }
      }
    }

    const consolidatedNetMinor = subtractMinorUnits(
      consolidatedIncomeMinor,
      consolidatedExpenseMinor
    );
    const foreignCount = cashflowByCurrency.filter(
      (c) => c.currencyCode !== regional.reportingCurrencyCode
    ).length;

    return {
      rowResolution,
      consolidatedAvailable: missingHistoricalSample === null,
      consolidatedIncomeMinor,
      consolidatedExpenseMinor,
      consolidatedNetMinor,
      missingHistoricalSample,
      hasForeignActivity: hasMixedCurrencies || foreignCount > 0,
    };
  }, [cashflowByCurrency, fxRates, hasMixedCurrencies, items, regional.reportingCurrencyCode]);

  const periodLabel =
    periodMode === 'DAY'
      ? anchorDate === todayLocalDate()
        ? `Today · ${LocalDateFormatter.formatDate(anchorDate, regional.dateFormat)}`
        : LocalDateFormatter.formatDate(anchorDate, regional.dateFormat)
      : `${anchorDate.slice(0, 7)}`;

  const handleViewPillChange = (nextMode: LedgerPeriodMode) => {
    if (nextMode === 'CUSTOM') {
      navigation.navigate('CustomDateView', {
        initialFromDate: activeRange.startDate,
        initialToDate: activeRange.endDate,
        initialTypeTab: typeTab,
      });
      return;
    }
    setPeriodMode(nextMode);
  };

  const handleUndoDelete = async () => {
    if (!pendingUndoDelete) return;
    const txId = pendingUndoDelete.txId;
    setPendingUndoDelete(null);
    try {
      await getAppContainer().ledger.txUseCases.restoreSoftDeletedTransaction(txId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to restore transaction.');
    }
  };

  const hasActiveCriteria =
    debouncedSearch.trim().length > 0 || activeFilterCount > 0 || typeTab !== 'ALL';

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Transactions"
        subtitle={`${items.length} entries`}
        includeTopSafeArea
        rightSlot={
          <View style={styles.headerActions}>
            <IconButton
              testID="transactions-search-toggle"
              icon="search"
              accessibilityLabel="Search transactions"
              onPress={() => {
                if (searchOpen) {
                  setSearchInput('');
                  setDebouncedSearch('');
                }
                setSearchOpen((prev) => !prev);
              }}
            />
            <IconButton
              testID="transactions-filter-open"
              icon="sliders"
              accessibilityLabel={`Filters, ${activeFilterCount} active`}
              onPress={() => setFilterSheetOpen(true)}
            />
          </View>
        }
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { padding: tokens.spacing.md, paddingBottom: tokens.spacing.xxl + 56 },
        ]}
      >
        {searchOpen ? (
          <SearchField
            testID="transactions-search-input"
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search description, category, tag, account, amount..."
            accessibilityLabel="Search transactions"
            autoFocus
            onClear={() => setDebouncedSearch('')}
          />
        ) : null}

        <SegmentedControl
          testID="transactions-type-tabs"
          options={TYPE_TABS}
          value={typeTab}
          onChange={setTypeTab}
        />

        <FilterChipGroup
          testID="transactions-view-pills"
          options={VIEW_PILLS}
          value={periodMode}
          onChange={handleViewPillChange}
        />

        <View
          style={[
            styles.periodNav,
            {
              backgroundColor: tokens.colors.surface,
              borderColor: tokens.colors.border,
              borderRadius: tokens.radius.md,
            },
          ]}
        >
          <IconButton
            testID="transactions-period-prev"
            icon="chevronLeft"
            accessibilityLabel="Previous period"
            onPress={() => setAnchorDate((d) => shiftLedgerAnchorDate(periodMode, d, -1))}
          />
          <Text
            testID="transactions-period-label"
            style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 14 }}
          >
            {periodLabel}
          </Text>
          <IconButton
            testID="transactions-period-next"
            icon="chevronRight"
            accessibilityLabel="Next period"
            onPress={() => setAnchorDate((d) => shiftLedgerAnchorDate(periodMode, d, 1))}
          />
        </View>

        {activeFilterCount > 0 ? (
          <View style={styles.activeFilterStrip}>
            <Text style={{ color: tokens.colors.textSecondary, fontSize: 13, fontWeight: '600' }}>
              {activeFilterCount} active filter{activeFilterCount > 1 ? 's' : ''}
            </Text>
            <Pressable
              testID="transactions-clear-filters"
              accessibilityRole="button"
              onPress={() => setFilterSpec(EMPTY_TRANSACTION_FILTER_SPEC)}
            >
              <Text style={{ color: tokens.colors.primary, fontWeight: '700', fontSize: 13 }}>
                Clear All
              </Text>
            </Pressable>
          </View>
        ) : null}

        {historicalCashflowSummary.hasForeignActivity ? (
          <FxConversionBanner
            testID="transactions-fx-banner"
            mode={historicalCashflowSummary.consolidatedAvailable ? 'CONVERTED' : 'UNAVAILABLE'}
            freshness={historicalCashflowSummary.consolidatedAvailable ? 'MANUAL' : undefined}
            title={
              historicalCashflowSummary.consolidatedAvailable
                ? `Period KPIs consolidated in ${regional.reportingCurrencyCode} using tx-date snapshots`
                : `Missing historical FX rate for ${historicalCashflowSummary.missingHistoricalSample?.baseCurrency ?? 'foreign'} (${historicalCashflowSummary.missingHistoricalSample?.txDate ?? ''})`
            }
            metaText={
              historicalCashflowSummary.consolidatedAvailable
                ? 'Original currencies remain preserved per entry; historical snapshots never rewrite on rate refresh.'
                : 'Rule 3H-ExactDate: enter a manual rate for the exact transaction date or view per-currency subtotals below.'
            }
            onPressManualRate={
              historicalCashflowSummary.missingHistoricalSample
                ? () => setManualFxContext(historicalCashflowSummary.missingHistoricalSample)
                : undefined
            }
          />
        ) : null}

        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <MetricCard
              testID="transactions-kpi-income"
              label="Income"
              value={
                historicalCashflowSummary.consolidatedAvailable
                  ? fmtAmount(
                      historicalCashflowSummary.consolidatedIncomeMinor,
                      regional.reportingCurrencyCode
                    )
                  : 'Unavailable'
              }
              tone="income"
            />
          </View>
          <View style={styles.kpiCard}>
            <MetricCard
              testID="transactions-kpi-expense"
              label="Expense"
              value={
                historicalCashflowSummary.consolidatedAvailable
                  ? fmtAmount(
                      historicalCashflowSummary.consolidatedExpenseMinor,
                      regional.reportingCurrencyCode
                    )
                  : 'Unavailable'
              }
              tone="expense"
            />
          </View>
          <View style={styles.kpiCard}>
            <MetricCard
              testID="transactions-kpi-net"
              label="Net"
              value={
                historicalCashflowSummary.consolidatedAvailable
                  ? fmtAmount(
                      historicalCashflowSummary.consolidatedNetMinor,
                      regional.reportingCurrencyCode
                    )
                  : 'Unavailable'
              }
              tone="transfer"
            />
          </View>
        </View>

        {hasMixedCurrencies ? (
          <View style={styles.foreignCurrencyRow}>
            {cashflowByCurrency
              .filter((c) => c.currencyCode !== regional.reportingCurrencyCode)
              .map((c) => (
                <Text
                  key={c.currencyCode}
                  style={{ color: tokens.colors.textMuted, fontSize: 12, fontWeight: '600' }}
                >
                  {c.currencyCode}: +{fmtAmount(c.incomeMinor, c.currencyCode)} / -
                  {fmtAmount(c.expenseMinor, c.currencyCode)}
                </Text>
              ))}
          </View>
        ) : null}

        {errorMessage ? (
          <StateBanner kind="error" title="Error loading ledger" description={errorMessage} />
        ) : null}

        {hasLoaded && groupedSections.length === 0 ? (
          hasActiveCriteria ? (
            <EmptyState
              icon="search"
              title="No results for current filters"
              description="Try clearing your search text or filter selections."
              actionLabel="Clear Filters"
              onAction={() => {
                setSearchInput('');
                setDebouncedSearch('');
                setFilterSpec(EMPTY_TRANSACTION_FILTER_SPEC);
                setTypeTab('ALL');
              }}
            />
          ) : (
            <EmptyState
              icon="transactions"
              title="No transactions yet"
              description="Record an expense, income, or account transfer to start building this period's ledger."
              actionLabel="Add Transaction"
              onAction={() =>
                navigation.navigate('AddEditTransaction', {
                  initialType: typeTab === 'ALL' ? 'EXPENSE' : typeTab,
                })
              }
            />
          )
        ) : null}

        {groupedSections.map(([dateStr, groupRows]) => (
          <View key={dateStr} style={styles.dayGroup}>
            <SectionHeader
              title={LocalDateFormatter.formatDate(dateStr, regional.dateFormat)}
              subtitle={`${groupRows.length} ${groupRows.length === 1 ? 'entry' : 'entries'}`}
            />
            <ListCard padded={false}>
              {groupRows.map((row, index) => {
                const title = getDisplayTitleForTransaction(row);
                const categoryLabel = row.categoryName
                  ? `${row.categoryName}${row.categoryIsArchived ? ' (Archived)' : ''}` +
                    (row.subcategoryName ? ` / ${row.subcategoryName}` : '')
                  : row.toAccountName
                    ? `${row.accountName} -> ${row.toAccountName}`
                    : row.accountName;
                const timeStr = LocalDateFormatter.formatTime(row.txTime, regional.timeFormat);
                const subtitle = `${categoryLabel} · ${timeStr}`;
                const txKind: 'INCOME' | 'EXPENSE' | 'TRANSFER' =
                  row.txType === 'INCOME' || row.txType === 'REFUND'
                    ? 'INCOME'
                    : row.txType === 'TRANSFER'
                      ? 'TRANSFER'
                      : 'EXPENSE';
                const formatted = isMasked
                  ? '••••••'
                  : `${txKind === 'INCOME' ? '+' : txKind === 'EXPENSE' ? '-' : ''}${fmtAmount(row.amountMinor, row.currencyCode)}`;

                let convertedSubtitle: string | undefined;
                if (!isMasked) {
                  if (
                    row.txType === 'TRANSFER' &&
                    row.toAmountMinor &&
                    row.toCurrencyCode &&
                    row.currencyCode !== row.toCurrencyCode
                  ) {
                    convertedSubtitle = `-> ${fmtAmount(row.toAmountMinor, row.toCurrencyCode)}`;
                  } else if (row.currencyCode !== regional.reportingCurrencyCode) {
                    const resolved = historicalCashflowSummary.rowResolution.get(row.id);
                    convertedSubtitle = resolved?.available
                      ? `≈ ${fmtAmount(resolved.amountMinor, regional.reportingCurrencyCode)}`
                      : 'Rate unavailable';
                  }
                }

                return (
                  <View
                    key={row.id}
                    style={[
                      styles.txRowPadding,
                      index < groupRows.length - 1
                        ? { borderBottomWidth: 1, borderBottomColor: tokens.colors.border }
                        : null,
                    ]}
                  >
                    <TransactionRow
                      testID={`tx-row-${row.id}`}
                      title={title}
                      subtitle={subtitle}
                      formattedAmount={formatted}
                      convertedSubtitle={convertedSubtitle}
                      txKind={txKind}
                      icon={(row.categoryIconName as AppIconName | undefined) ?? undefined}
                      onPress={() =>
                        navigation.navigate('TransactionDetails', { transactionId: row.id })
                      }
                    />
                  </View>
                );
              })}
            </ListCard>
          </View>
        ))}
      </ScrollView>

      {pendingUndoDelete ? (
        <UndoSnackbar
          testID="transactions-undo-snackbar"
          visible
          message={pendingUndoDelete.message}
          onUndo={() => {
            handleUndoDelete().catch(() => undefined);
          }}
          onDismiss={() => setPendingUndoDelete(null)}
        />
      ) : null}

      <FloatingActionButton
        testID="transactions-add-fab"
        icon="plus"
        accessibilityLabel="Add Transaction"
        bottomOffsetDp={pendingUndoDelete ? 84 : 16}
        onPress={() =>
          navigation.navigate('AddEditTransaction', {
            initialType: typeTab === 'ALL' ? 'EXPENSE' : typeTab,
          })
        }
      />

      <FilterTransactionsSheet
        visible={filterSheetOpen}
        value={filterSpec}
        accounts={accounts}
        categories={categories}
        tags={tags}
        reportingCurrencyCode={regional.reportingCurrencyCode}
        dateFormat={regional.dateFormat}
        onApply={setFilterSpec}
        onReset={() => setFilterSpec(EMPTY_TRANSACTION_FILTER_SPEC)}
        onClose={() => setFilterSheetOpen(false)}
      />

      <ManualFxRateSheet
        testID="transactions-manual-fx-sheet"
        visible={Boolean(manualFxContext)}
        initialBaseCurrency={manualFxContext?.baseCurrency ?? 'USD'}
        initialQuoteCurrency={regional.reportingCurrencyCode}
        initialEffectiveDate={manualFxContext?.txDate}
        onSaved={() => {
          setManualFxContext(null);
          loadLedger().catch(() => undefined);
        }}
        onClose={() => setManualFxContext(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row', gap: 4 },
  content: { gap: 12 },
  periodNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: 6,
    minHeight: 48,
  },
  activeFilterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: { flex: 1 },
  foreignCurrencyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dayGroup: { gap: 6 },
  txRowPadding: { paddingHorizontal: 14, paddingVertical: 10 },
});
