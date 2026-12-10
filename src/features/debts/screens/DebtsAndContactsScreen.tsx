import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { AddContactSheet } from '@features/contacts/components/AddContactSheet';
import type { ContactListSummary } from '@features/contacts/domain/ContactPolicy';
import type { RootStackParamList } from '@navigation/types';
import {
  AppSwitch,
  EmptyState,
  FilterChipGroup,
  FloatingActionButton,
  GradientHeader,
  IconButton,
  KeyValueRow,
  ListCard,
  PageSurface,
  ProgressBar,
  SearchField,
  SegmentedControl,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AddDebtSheet } from '../components/AddDebtSheet';
import type { DebtRecord, DebtStatus } from '../domain/DebtPolicy';
import type { DebtTotalByCurrency } from '../use-cases/DebtUseCases';

type Props = NativeStackScreenProps<RootStackParamList, 'DebtsAndContacts'>;
type MainSegment = 'LENDING' | 'BORROWING' | 'CONTACTS';
type DebtStatusFilter = 'ALL' | DebtStatus;

const MAIN_SEGMENTS: readonly { value: MainSegment; label: string }[] = [
  { value: 'LENDING', label: 'Lending' },
  { value: 'BORROWING', label: 'Borrowing' },
  { value: 'CONTACTS', label: 'Contacts' },
];

const STATUS_CHIPS: readonly { value: DebtStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'OPEN', label: 'Open' },
  { value: 'PARTIALLY_REPAID', label: 'Partial' },
  { value: 'SETTLED', label: 'Settled' },
];

export function DebtsAndContactsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [segment, setSegment] = useState<MainSegment>(
    route.params?.initialTab ?? 'LENDING'
  );
  const [statusFilter, setStatusFilter] = useState<DebtStatusFilter>('ALL');
  const [contactSearch, setContactSearch] = useState('');
  const [showArchivedContacts, setShowArchivedContacts] = useState(false);

  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [currencyTotals, setCurrencyTotals] = useState<DebtTotalByCurrency[]>([]);
  const [contacts, setContacts] = useState<ContactListSummary[]>([]);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [addDebtOpen, setAddDebtOpen] = useState(false);
  const [addContactOpen, setAddContactOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const ledger = getAppContainer().ledger;
      const [allDebts, allContacts, allAccounts] = await Promise.all([
        ledger.debtUseCases.listDebts(),
        ledger.contactUseCases.listContacts({ includeArchived: true }),
        ledger.accountUseCases.listAccounts({ includeArchived: false }),
      ]);
      setDebts(allDebts);
      setCurrencyTotals(ledger.debtUseCases.summarizeOpenByCurrency(allDebts));
      setContacts(allContacts);
      setAccounts(allAccounts);
      setHasLoaded(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load debts and contacts.'
      );
      setHasLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, focusTick]);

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

  const filteredDebts = useMemo(() => {
    if (segment === 'CONTACTS') return [];
    return debts.filter((d) => {
      if (d.direction !== segment) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      return true;
    });
  }, [debts, segment, statusFilter]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!showArchivedContacts && c.contact.isArchived) return false;
      if (
        q &&
        !c.contact.name.toLowerCase().includes(q) &&
        !(c.contact.phone ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [contactSearch, contacts, showArchivedContacts]);

  const rawContactList = useMemo(() => contacts.map((c) => c.contact), [contacts]);

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="debts-contacts-header"
        title="Debts & Contacts"
        subtitle="Lending, borrowing & repayment tracking"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
        rightSlot={
          <IconButton
            testID="debts-header-add-btn"
            icon="plus"
            accessibilityLabel={segment === 'CONTACTS' ? 'Add contact' : 'Record debt'}
            onPress={() => {
              if (segment === 'CONTACTS') {
                setAddContactOpen(true);
              } else {
                setAddDebtOpen(true);
              }
            }}
          />
        }
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        {currencyTotals.length > 0 ? (
          <ListCard>
            {currencyTotals.map((t) => (
              <View key={t.currencyCode} style={styles.summaryBlock}>
                <KeyValueRow
                  label={`Open Receivable (${t.currencyCode})`}
                  value={formatAmount(t.lentOpenMinor, t.currencyCode)}
                  valueColor={tokens.colors.income}
                  numeric
                />
                <KeyValueRow
                  label={`Open Payable (${t.currencyCode})`}
                  value={formatAmount(t.borrowedOpenMinor, t.currencyCode)}
                  valueColor={tokens.colors.expense}
                  numeric
                />
              </View>
            ))}
          </ListCard>
        ) : null}

        <SegmentedControl
          testID="debts-main-segments"
          options={MAIN_SEGMENTS}
          value={segment}
          onChange={setSegment}
        />

        {errorMessage ? (
          <StateBanner kind="error" title="Error loading debts" description={errorMessage} />
        ) : null}

        {segment === 'CONTACTS' ? (
          <>
            <SearchField
              testID="contacts-search-input"
              value={contactSearch}
              onChangeText={setContactSearch}
              placeholder="Search contacts by name or phone..."
            />
            <AppSwitch
              label="Show Archived Contacts"
              value={showArchivedContacts}
              onValueChange={setShowArchivedContacts}
            />

            {hasLoaded && filteredContacts.length === 0 ? (
              <EmptyState
                testID="contacts-empty-state"
                icon="users"
                title="No contacts found"
                description="Add people you lend to or borrow from to track balances cleanly."
                actionLabel="Add Contact"
                onAction={() => setAddContactOpen(true)}
              />
            ) : null}

            <View style={styles.listGap}>
              {filteredContacts.map((item) => (
                <Pressable
                  key={item.contact.id}
                  accessibilityRole="button"
                  onPress={() =>
                    navigation.navigate('ContactDetails', { contactId: item.contact.id })
                  }
                >
                  <ListCard>
                    <View style={styles.rowBetween}>
                      <View style={styles.col}>
                        <Text style={{ color: tokens.colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
                          {item.contact.name}
                        </Text>
                        <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                          {item.contact.phone ?? item.contact.email ?? `${item.totalDebtCount} debt record(s)`}
                        </Text>
                      </View>
                      {item.contact.isArchived ? (
                        <StatusPill label="Archived" tone="neutral" />
                      ) : (
                        <StatusPill
                          label={`${item.activeDebtCount} active`}
                          tone={item.activeDebtCount > 0 ? 'info' : 'neutral'}
                        />
                      )}
                    </View>
                    {item.currencyPositions.map((pos) => (
                      <Text
                        key={pos.currencyCode}
                        style={{ color: tokens.colors.textSecondary, fontSize: 12, marginTop: 4 }}
                      >
                        {pos.currencyCode}: Lent {formatAmount(pos.openLentMinor, pos.currencyCode)} · Borrowed{' '}
                        {formatAmount(pos.openBorrowedMinor, pos.currencyCode)}
                      </Text>
                    ))}
                  </ListCard>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <>
            <FilterChipGroup
              testID="debts-status-chips"
              options={STATUS_CHIPS}
              value={statusFilter}
              onChange={setStatusFilter}
            />

            {hasLoaded && filteredDebts.length === 0 ? (
              <EmptyState
                testID="debts-empty-state"
                icon="users"
                title={`No ${segment === 'LENDING' ? 'lending' : 'borrowing'} entries`}
                description="Record money lent or borrowed; principal and repayments post directly to your linked account without distorting income/expense reports."
                actionLabel={segment === 'LENDING' ? 'Record Money Lent' : 'Record Borrowing'}
                onAction={() => setAddDebtOpen(true)}
              />
            ) : null}

            <View style={styles.listGap}>
              {filteredDebts.map((debt) => {
                const repaidMinor = debt.principalMinor - debt.remainingMinor;
                const progressPct = Math.round((repaidMinor * 100) / debt.principalMinor);

                return (
                  <Pressable
                    key={debt.id}
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('DebtDetails', { debtId: debt.id })}
                  >
                    <ListCard>
                      <View style={styles.rowBetween}>
                        <View style={styles.col}>
                          <Text style={{ color: tokens.colors.textPrimary, fontSize: 16, fontWeight: '700' }}>
                            {debt.contactName}
                            {debt.contactIsArchived ? ' (Archived)' : ''}
                          </Text>
                          <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                            {debt.accountName} · {LocalDateFormatter.formatDate(debt.debtDate, regional.dateFormat)}
                            {debt.dueDate
                              ? ` · Due ${LocalDateFormatter.formatDate(debt.dueDate, regional.dateFormat)}`
                              : ''}
                          </Text>
                        </View>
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
                      <View style={styles.amountsRow}>
                        <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
                          {formatAmount(debt.remainingMinor, debt.currencyCode)} left
                        </Text>
                        <Text style={{ color: tokens.colors.textMuted, fontSize: 12 }}>
                          of {formatAmount(debt.principalMinor, debt.currencyCode)}
                        </Text>
                      </View>
                      <ProgressBar
                        progressPercent={progressPct}
                        tone={debt.status === 'SETTLED' ? 'success' : 'primary'}
                      />
                    </ListCard>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </PageSurface>

      <FloatingActionButton
        testID="debts-fab-add"
        accessibilityLabel={segment === 'CONTACTS' ? 'Add contact' : 'Add debt'}
        onPress={() => {
          if (segment === 'CONTACTS') {
            setAddContactOpen(true);
          } else {
            setAddDebtOpen(true);
          }
        }}
      />

      <AddContactSheet
        visible={addContactOpen}
        onSaved={() => {
          void loadData();
        }}
        onClose={() => setAddContactOpen(false)}
      />

      <AddDebtSheet
        visible={addDebtOpen}
        contacts={rawContactList}
        accounts={accounts}
        presetDirection={segment === 'BORROWING' ? 'BORROWING' : 'LENDING'}
        onSaved={() => {
          void loadData();
        }}
        onClose={() => setAddDebtOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 96 },
  summaryBlock: { gap: 2, marginBottom: 4 },
  listGap: { gap: 10 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  col: { flex: 1, gap: 2 },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 8,
    marginBottom: 6,
  },
});
