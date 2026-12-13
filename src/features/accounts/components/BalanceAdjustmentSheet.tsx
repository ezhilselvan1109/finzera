import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  toMoneyMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import { MASKED_AMOUNT_PLACEHOLDER, usePrivacyMask } from '@core/session/usePrivacyMask';
import { formatMinorUnitsForInput, nowLocalTimeHHmm } from '@features/transactions/domain/TransactionPolicy';
import {
  AmountInput,
  AppButton,
  AppInput,
  BottomSheetModal,
  DatePickerField,
  KeyValueRow,
  StateBanner,
  StatusPill,
  TimePickerField,
} from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type { AccountRecord } from '../domain/AccountPolicy';

export interface BalanceAdjustmentSheetProps {
  readonly visible: boolean;
  readonly account: AccountRecord | null;
  readonly onSaved: () => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

export function BalanceAdjustmentSheet({
  visible,
  account,
  onSaved,
  onClose,
  testID = 'balance-adjustment-sheet',
}: BalanceAdjustmentSheetProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);
  const { isMasked } = usePrivacyMask();

  const [targetText, setTargetText] = useState('');
  const [txDate, setTxDate] = useState<LocalDate>(todayLocalDate());
  const [txTime, setTxTime] = useState<string>(nowLocalTimeHHmm());
  const [notes, setNotes] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isCard = account?.accountType === 'CREDIT_CARD';
  const currentMinor = account
    ? isCard
      ? account.outstandingMinor
      : account.currentBalanceMinor
    : toMoneyMinorUnits(0);

  useEffect(() => {
    if (!visible || !account) return;
    setTargetText(
      formatMinorUnitsForInput(
        isCard ? account.outstandingMinor : account.currentBalanceMinor,
        account.currencyCode
      )
    );
    setTxDate(todayLocalDate());
    setTxTime(nowLocalTimeHHmm());
    setNotes('');
    setErrorText(null);
    setSubmitting(false);
  }, [account, isCard, visible]);

  const preview = useMemo(() => {
    if (!account) {
      return { valid: false, deltaBig: 0n, targetMinor: null as MoneyMinorUnits | null, error: null as string | null };
    }
    const trimmed = targetText.trim();
    if (!trimmed) {
      return {
        valid: false,
        deltaBig: 0n,
        targetMinor: null,
        error: `Enter target ${isCard ? 'outstanding' : 'balance'}.`,
      };
    }
    try {
      const decimals = getCurrencyMinorUnitsDecimals(account.currencyCode);
      const parsedTarget = parseMajorAmountToMinorUnits(trimmed, decimals, false);
      const deltaBig = BigInt(parsedTarget) - BigInt(currentMinor);
      return {
        valid: deltaBig !== 0n,
        deltaBig,
        targetMinor: parsedTarget,
        error: deltaBig === 0n ? 'Target balance already matches current balance.' : null,
      };
    } catch (err) {
      return {
        valid: false,
        deltaBig: 0n,
        targetMinor: null,
        error: err instanceof Error ? err.message : 'Enter a valid amount.',
      };
    }
  }, [account, currentMinor, isCard, targetText]);

  if (!account) {
    return null;
  }

  const fmt = (minor: MoneyMinorUnits) =>
    MoneyFormatter.format(minor, {
      currencyCode: account.currencyCode,
      grouping: regional.numberGrouping,
      decimalSeparator: regional.decimalSeparator,
      symbolPlacement: regional.currencySymbolPlacement,
      masked: isMasked,
    });

  const deltaDisplay = (() => {
    if (isMasked) return MASKED_AMOUNT_PLACEHOLDER;
    if (preview.targetMinor === null) return '—';
    if (preview.deltaBig === 0n) return 'No change';
    const absMinor = toMoneyMinorUnits(
      Number(preview.deltaBig < 0n ? -preview.deltaBig : preview.deltaBig)
    );
    const sign = preview.deltaBig > 0n ? '+' : '-';
    const verb = isCard
      ? preview.deltaBig > 0n
        ? 'Outstanding increase'
        : 'Outstanding decrease'
      : preview.deltaBig > 0n
        ? 'Balance increase'
        : 'Balance decrease';
    return `${sign}${fmt(absMinor)} (${verb})`;
  })();

  const handleSubmit = async () => {
    if (submitting) return;
    if (!preview.valid || preview.targetMinor === null) {
      setErrorText(preview.error ?? 'Target balance already matches current balance.');
      return;
    }

    setErrorText(null);
    setSubmitting(true);
    try {
      await getAppContainer().ledger.txUseCases.recordAccountBalanceAdjustment({
        accountId: account.id,
        targetBalanceMinor: preview.targetMinor,
        txDate,
        txTime,
        notes,
      });
      onSaved();
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to record balance adjustment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      testID={testID}
      visible={visible}
      title={isCard ? 'Adjust Card Outstanding' : 'Adjust Account Balance'}
      subtitle={`${account.name} (${account.currencyCode}) · Excluded from Income/Expense reports`}
      onClose={onClose}
    >
      <View style={styles.body}>
        {errorText ? (
          <StateBanner kind="error" title="Adjustment error" description={errorText} />
        ) : null}

        <View
          style={[
            styles.previewBox,
            {
              backgroundColor: tokens.colors.surfaceAlt,
              borderColor: tokens.colors.border,
              borderRadius: tokens.radius.md,
            },
          ]}
        >
          <KeyValueRow
            label={isCard ? 'Current Outstanding' : 'Current Balance'}
            value={fmt(currentMinor)}
          />
          <View style={styles.deltaRow}>
            <Text style={{ color: tokens.colors.textSecondary, fontSize: 13, fontWeight: '600' }}>
              Calculated Adjustment
            </Text>
            <StatusPill
              label={deltaDisplay}
              tone={
                preview.deltaBig === 0n
                  ? 'neutral'
                  : (isCard ? preview.deltaBig < 0n : preview.deltaBig > 0n)
                    ? 'success'
                    : 'warning'
              }
            />
          </View>
        </View>

        <AmountInput
          testID={`${testID}-target-amount`}
          label={isCard ? `Actual Outstanding (${account.currencyCode}) *` : `Actual Balance (${account.currencyCode}) *`}
          currencyCode={account.currencyCode}
          value={targetText}
          onChangeText={setTargetText}
          error={errorText && !preview.valid ? preview.error ?? undefined : undefined}
        />

        <DatePickerField
          testID={`${testID}-date`}
          label="Adjustment Date *"
          value={txDate}
          onChange={setTxDate}
          dateFormat={regional.dateFormat}
        />

        <TimePickerField
          testID={`${testID}-time`}
          label="Adjustment Time *"
          value={txTime}
          onChange={setTxTime}
          timeFormat={regional.timeFormat}
        />

        <AppInput
          testID={`${testID}-note`}
          label="Reason Note (Optional)"
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g., Statement reconciliation, cash count difference"
          multiline
          maxLength={500}
        />

        <View style={styles.actionsRow}>
          <View style={styles.actionCol}>
            <AppButton
              testID={`${testID}-cancel`}
              title="Cancel"
              variant="secondary"
              disabled={submitting}
              onPress={onClose}
            />
          </View>
          <View style={styles.actionCol}>
            <AppButton
              testID={`${testID}-submit`}
              title="Confirm Adjustment"
              loading={submitting}
              disabled={submitting}
              onPress={() => {
                handleSubmit().catch(() => undefined);
              }}
            />
          </View>
        </View>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  previewBox: { borderWidth: 1, padding: 12, gap: 6 },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  actionCol: { flex: 1 },
});
