import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { toMoneyMinorUnits } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import { AddDebtSheet } from '@features/debts/components/AddDebtSheet';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  ConfirmationModal,
  EmptyState,
  GradientHeader,
  IconButton,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AddContactSheet } from '../components/AddContactSheet';
import type { ContactDetailsSnapshot } from '../use-cases/ContactUseCases';

type Props = NativeStackScreenProps<RootStackParamList, 'ContactDetails'>;

export function ContactDetailsScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const { contactId } = route.params;
  const focusTick = useSessionStore((s) => s.focusTick);
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;

  const [details, setDetails] = useState<ContactDetailsSnapshot | null>(null);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [addDebtOpen, setAddDebtOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [mutating, setMutating] = useState(false);

  const loadDetails = useCallback(async () => {
    try {
      setErrorMessage(null);
      const ledger = getAppContainer().ledger;
      const [snap, accs] = await Promise.all([
        ledger.contactUseCases.getContactDetails(contactId),
        ledger.accountUseCases.listAccounts({ includeArchived: false }),
      ]);
      setDetails(snap);
      setAccounts(accs);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load contact details.'
      );
    }
  }, [contactId]);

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
      const nextArchived = !details.contact.isArchived;
      await getAppContainer().ledger.contactUseCases.setContactArchived(
        details.contact.id,
        nextArchived
      );
      setStatusMessage(
        nextArchived ? 'Contact archived.' : 'Contact restored to active pickers.'
      );
      await loadDetails();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to update contact archive state.'
      );
    } finally {
      setMutating(false);
    }
  };

  const handleDelete = async () => {
    if (!details || mutating) return;
    try {
      setMutating(true);
      setErrorMessage(null);
      await getAppContainer().ledger.contactUseCases.deleteContact(details.contact.id);
      setDeleteModalOpen(false);
      navigation.goBack();
    } catch (error) {
      setDeleteModalOpen(false);
      setErrorMessage(
        error instanceof Error ? error.message : 'Contact cannot be deleted.'
      );
      setMutating(false);
    }
  };

  const contact = details?.contact;

  return (
    <View style={[styles.container, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        testID="contact-details-header"
        title={contact?.name ?? 'Contact Details'}
        subtitle={contact?.isArchived ? 'Archived contact' : 'Local contact ledger'}
        onBack={() => navigation.goBack()}
        includeTopSafeArea
        rightSlot={
          contact ? (
            <IconButton
              testID="contact-edit-btn"
              icon="edit"
              accessibilityLabel="Edit contact"
              onPress={() => setEditSheetOpen(true)}
            />
          ) : undefined
        }
      />

      <PageSurface overlapHeader={false} contentContainerStyle={styles.scrollContent}>
        {statusMessage ? <StateBanner kind="success" title={statusMessage} /> : null}
        {errorMessage ? (
          <StateBanner kind="error" title="Contact action failed" description={errorMessage} />
        ) : null}

        {details && contact ? (
          <>
            {contact.isArchived ? (
              <StateBanner
                kind="archived"
                title="Contact is archived"
                description="Archived contacts cannot receive new debts (BR-FIN-010) until restored."
              />
            ) : null}

            <ListCard>
              <SectionHeader title="Profile" />
              <KeyValueRow label="Name" value={contact.name} />
              <KeyValueRow label="Phone" value={contact.phone ?? '—'} />
              <KeyValueRow label="Email" value={contact.email ?? '—'} />
              {contact.notes ? <KeyValueRow label="Notes" value={contact.notes} /> : null}
            </ListCard>

            {details.currencyPositions.length > 0 ? (
              <ListCard>
                <SectionHeader title="Open Positions by Currency" />
                {details.currencyPositions.map((pos) => (
                  <View key={pos.currencyCode} style={styles.posRow}>
                    <KeyValueRow
                      label={`Lent (${pos.currencyCode})`}
                      value={formatAmount(pos.openLentMinor, pos.currencyCode)}
                      valueColor={tokens.colors.income}
                      numeric
                    />
                    <KeyValueRow
                      label={`Borrowed (${pos.currencyCode})`}
                      value={formatAmount(pos.openBorrowedMinor, pos.currencyCode)}
                      valueColor={tokens.colors.expense}
                      numeric
                    />
                  </View>
                ))}
              </ListCard>
            ) : null}

            <View style={styles.actionsRow}>
              <View style={styles.actionBtn}>
                <AppButton
                  title={contact.isArchived ? 'Restore' : 'Archive'}
                  variant="outline"
                  disabled={mutating}
                  onPress={handleToggleArchive}
                />
              </View>
              <View style={styles.actionBtn}>
                <AppButton
                  title="Delete"
                  variant="destructive"
                  disabled={mutating}
                  onPress={() => setDeleteModalOpen(true)}
                />
              </View>
            </View>

            {!contact.isArchived ? (
              <AppButton
                title="Record Debt With Contact"
                variant="primary"
                onPress={() => setAddDebtOpen(true)}
                fullWidth
              />
            ) : null}

            <SectionHeader
              title="Linked Debts"
              subtitle={`${details.debts.length} record${details.debts.length === 1 ? '' : 's'}`}
            />

            {details.debts.length === 0 ? (
              <EmptyState
                icon="users"
                title="No debts recorded yet"
                description="Lending or borrowing entries with this contact appear here."
              />
            ) : (
              <View style={styles.listGap}>
                {details.debts.map((debt) => (
                  <Pressable
                    key={debt.id}
                    accessibilityRole="button"
                    onPress={() => navigation.navigate('DebtDetails', { debtId: debt.id })}
                  >
                    <ListCard>
                      <View style={styles.debtTop}>
                        <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 15 }}>
                          {debt.direction === 'LENDING' ? 'Money Lent' : 'Money Borrowed'}
                        </Text>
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
                      <KeyValueRow
                        label="Remaining / Principal"
                        value={`${formatAmount(debt.remainingMinor, debt.currencyCode)} / ${formatAmount(debt.principalMinor, debt.currencyCode)}`}
                        numeric
                      />
                      <KeyValueRow
                        label="Debt Date"
                        value={LocalDateFormatter.formatDate(debt.debtDate, regional.dateFormat)}
                      />
                    </ListCard>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        ) : null}
      </PageSurface>

      <AddContactSheet
        visible={editSheetOpen}
        existingContact={contact}
        onSaved={() => {
          void loadDetails();
        }}
        onClose={() => setEditSheetOpen(false)}
      />

      {contact ? (
        <AddDebtSheet
          visible={addDebtOpen}
          contacts={[contact]}
          accounts={accounts}
          presetContactId={contact.id}
          onSaved={() => {
            void loadDetails();
          }}
          onClose={() => setAddDebtOpen(false)}
        />
      ) : null}

      <ConfirmationModal
        visible={deleteModalOpen}
        tone="danger"
        title="Delete Contact?"
        description="Deleting permanently removes this contact if they have zero linked debts. Contacts with debt history must be archived instead."
        confirmLabel="Delete Contact"
        loading={mutating}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={handleDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12, paddingBottom: 40 },
  posRow: { gap: 2, marginBottom: 6 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1 },
  listGap: { gap: 10 },
  debtTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
});
