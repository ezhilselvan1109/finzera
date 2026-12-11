import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  toMoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import { AccountSelectorField } from '@features/accounts/components/AccountSelectorField';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import {
  AmountInput,
  AppButton,
  AppInput,
  BottomSheetModal,
  ConfirmationModal,
  DatePickerField,
  KeyValueRow,
  ProgressBar,
  SegmentedControl,
  StateBanner,
  StatusPill,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { LocalDateFormatter, MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type {
  GoalContributionDirection,
  GoalContributionRecord,
  SavingsGoalRecord,
} from '../domain/GoalPolicy';

export interface GoalDetailsSheetProps {
  readonly visible: boolean;
  readonly goal: SavingsGoalRecord | null;
  readonly contributions: readonly GoalContributionRecord[];
  readonly accounts: readonly AccountRecord[];
  readonly onUpdated: (goal: SavingsGoalRecord, contributions: readonly GoalContributionRecord[]) => void;
  readonly onEditGoal: (goal: SavingsGoalRecord) => void;
  readonly onDeleted: () => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

const DIRECTION_OPTIONS: readonly { value: GoalContributionDirection; label: string }[] = [
  { value: 'CONTRIBUTION', label: 'Contribute' },
  { value: 'WITHDRAWAL', label: 'Withdraw' },
];

type ContributionFormValues = {
  readonly direction: GoalContributionDirection;
  readonly amountInput: string;
  readonly accountId: string;
  readonly contributionDate: string;
  readonly note: string;
};

const contributionSchema = z.object({
  direction: z.enum(['CONTRIBUTION', 'WITHDRAWAL']),
  amountInput: z.string().trim().min(1, 'Enter amount.'),
  accountId: z.string(),
  contributionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(300),
});

export function GoalDetailsSheet({
  visible,
  goal,
  contributions,
  accounts,
  onUpdated,
  onEditGoal,
  onDeleted,
  onClose,
  testID = 'goal-details-sheet',
}: GoalDetailsSheetProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);
  const security = useSessionStore((s) => s.preferences.security);
  const hideSessionOverride = useSessionStore((s) => s.hideBalancesSessionOverride);
  const isMasked = hideSessionOverride ?? security.hideBalances;
  const today = todayLocalDate();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const matchingAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.isArchived &&
          a.accountType !== 'CREDIT_CARD' &&
          (!goal || !goal.linkedAccountId || a.currencyCode === goal.currencyCode)
      ),
    [accounts, goal]
  );

  const {
    values,
    errors,
    submitting,
    submitError,
    setField,
    setSubmitting,
    setSubmitError,
    validateAll,
    resetForm,
  } = useControlledForm<ContributionFormValues>(
    {
      direction: 'CONTRIBUTION',
      amountInput: '',
      accountId: '',
      contributionDate: today,
      note: '',
    },
    contributionSchema
  );

  useEffect(() => {
    if (!visible || !goal) return;
    resetForm({
      direction: 'CONTRIBUTION',
      amountInput: '',
      accountId: goal.linkedAccountId ?? '',
      contributionDate: today,
      note: '',
    });
  }, [goal, resetForm, today, visible]);

  if (!goal) {
    return null;
  }

  const fmt = (minor: number) =>
    MoneyFormatter.format(minor, {
      currencyCode: goal.currencyCode,
      grouping: regional.numberGrouping,
      decimalSeparator: regional.decimalSeparator,
      symbolPlacement: regional.currencySymbolPlacement,
      masked: isMasked,
    });

  const handleRecordEntry = async () => {
    if (submitting || !validateAll()) return;
    try {
      setSubmitting(true);
      setSubmitError(null);
      const decimals = getCurrencyMinorUnitsDecimals(goal.currencyCode);
      const amountMinor = toMoneyMinorUnits(
        parseMajorAmountToMinorUnits(values.amountInput, decimals, false)
      );
      if (amountMinor <= 0) {
        setSubmitError('Amount must be greater than zero.');
        setSubmitting(false);
        return;
      }

      const res = await getAppContainer().ledger.goalUseCases.recordContribution({
        goalId: goal.id,
        direction: values.direction,
        amountMinor,
        accountId: values.accountId ? values.accountId : null,
        contributionDate: values.contributionDate as LocalDate,
        note: values.note || null,
      });

      resetForm({
        direction: values.direction,
        amountInput: '',
        accountId: goal.linkedAccountId ?? '',
        contributionDate: today,
        note: '',
      });
      onUpdated(res.goal, res.contributions);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to record entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleArchive = async () => {
    try {
      setSubmitting(true);
      setSubmitError(null);
      const { goalUseCases } = getAppContainer().ledger;
      if (goal.status === 'ARCHIVED') {
        await goalUseCases.unarchiveGoal(goal.id);
      } else {
        await goalUseCases.archiveGoal(goal.id);
      }
      const next = await goalUseCases.getGoalDetails(goal.id);
      onUpdated(next.goal, next.contributions);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to update archive status.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      testID={testID}
      visible={visible}
      title={goal.name}
      onClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.statusRow}>
          <StatusPill
            label={goal.status}
            tone={
              goal.status === 'COMPLETED'
                ? 'success'
                : goal.status === 'ARCHIVED'
                  ? 'neutral'
                  : 'info'
            }
          />
          <Text style={{ color: tokens.colors.textSecondary, fontSize: 13 }}>
            Currency: {goal.currencyCode}
            {goal.linkedAccountName ? ` · ${goal.linkedAccountName}` : ' · Unlinked'}
          </Text>
        </View>

        <ProgressBar
          progressPercent={goal.progressPct}
          label={`${fmt(goal.savedMinor)} of ${fmt(goal.targetMinor)}`}
          tone={goal.status === 'COMPLETED' ? 'success' : 'primary'}
        />

        <KeyValueRow label="Remaining to Target" value={fmt(goal.remainingMinor)} />
        {goal.targetDate ? (
          <KeyValueRow
            label="Target Date"
            value={LocalDateFormatter.formatDate(goal.targetDate, regional.dateFormat)}
          />
        ) : null}

        {goal.status !== 'ARCHIVED' ? (
          <View
            style={[
              styles.actionBox,
              { borderColor: tokens.colors.border, borderRadius: tokens.radius.md },
            ]}
          >
            <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
              Record Progress
            </Text>

            {submitError ? (
              <StateBanner kind="error" title="Entry blocked" description={submitError} />
            ) : null}

            <SegmentedControl
              testID={`${testID}-direction`}
              options={DIRECTION_OPTIONS}
              value={values.direction}
              onChange={(d) => setField('direction', d)}
            />

            <AmountInput
              testID={`${testID}-amount-input`}
              label={`Amount (${goal.currencyCode})`}
              value={values.amountInput}
              onChangeText={(txt) => setField('amountInput', txt)}
              currencyCode={goal.currencyCode}
              error={errors.amountInput}
            />

            {matchingAccounts.length > 0 ? (
              <AccountSelectorField
                label="Associated Account (Optional)"
                accounts={matchingAccounts}
                allowedTypes={['BANK', 'WALLET']}
                selectedAccountId={values.accountId || null}
                onSelectAccount={(acc) => setField('accountId', acc.id)}
              />
            ) : null}

            <DatePickerField
              label="Date"
              value={values.contributionDate as LocalDate}
              onChange={(d) => setField('contributionDate', d)}
            />

            <AppInput
              label="Note (Optional)"
              value={values.note}
              onChangeText={(txt) => setField('note', txt)}
              placeholder="e.g., Monthly savings transfer"
              maxLength={300}
            />

            <AppButton
              testID={`${testID}-record-btn`}
              title={values.direction === 'CONTRIBUTION' ? 'Add Contribution' : 'Record Withdrawal'}
              loading={submitting}
              onPress={() => {
                void handleRecordEntry();
              }}
            />
          </View>
        ) : null}

        <View style={styles.historySection}>
          <Text style={{ color: tokens.colors.textPrimary, fontWeight: '700', fontSize: 14 }}>
            Contribution History ({contributions.length})
          </Text>
          {contributions.length === 0 ? (
            <Text style={{ color: tokens.colors.textMuted, fontSize: 13 }}>
              No contributions recorded yet.
            </Text>
          ) : (
            contributions.map((c) => (
              <KeyValueRow
                key={c.id}
                label={`${c.direction === 'CONTRIBUTION' ? '+' : '-'} ${LocalDateFormatter.formatDate(c.contributionDate, regional.dateFormat)}${c.note ? ` · ${c.note}` : ''}`}
                value={`${c.direction === 'CONTRIBUTION' ? '+' : '-'}${fmt(c.amountMinor)}`}
              />
            ))
          )}
        </View>

        <View style={styles.footerButtons}>
          <View style={styles.footerBtn}>
            <AppButton
              title="Edit Goal"
              variant="secondary"
              onPress={() => onEditGoal(goal)}
            />
          </View>
          <View style={styles.footerBtn}>
            <AppButton
              title={goal.status === 'ARCHIVED' ? 'Unarchive' : 'Archive'}
              variant="outline"
              onPress={() => {
                void handleToggleArchive();
              }}
            />
          </View>
        </View>

        <AppButton
          title="Delete Goal"
          variant="destructive"
          onPress={() => setConfirmDeleteOpen(true)}
        />
      </View>

      <ConfirmationModal
        visible={confirmDeleteOpen}
        tone="danger"
        title="Delete savings goal?"
        description="Removes this goal and its contribution history permanently. Account balances and transactions remain untouched."
        confirmLabel="Delete Goal"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          void getAppContainer()
            .ledger.goalUseCases.deleteGoal(goal.id)
            .then(() => {
              setConfirmDeleteOpen(false);
              onDeleted();
              onClose();
            });
        }}
      />
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionBox: { borderWidth: 1, padding: 12, gap: 10 },
  historySection: { gap: 6 },
  footerButtons: { flexDirection: 'row', gap: 8 },
  footerBtn: { flex: 1 },
});
