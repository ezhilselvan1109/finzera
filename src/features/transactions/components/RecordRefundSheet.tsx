import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getAppContainer } from '@app/container';
import { todayLocalDate, type LocalDate } from '@core/domain/LocalDate';
import {
  getCurrencyMinorUnitsDecimals,
  parseMajorAmountToMinorUnits,
  type MoneyMinorUnits,
} from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import { usePrivacyMask } from '@core/session/usePrivacyMask';
import { AccountSelectorField } from '@features/accounts/components/AccountSelectorField';
import type { AccountRecord } from '@features/accounts/domain/AccountPolicy';
import {
  AmountInput,
  AppButton,
  AppIcon,
  type AppIconName,
  AppInput,
  AppSwitch,
  BottomSheetModal,
  DatePickerField,
  StateBanner,
  StatusPill,
  TimePickerField,
} from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  formatMinorUnitsForInput,
  nowLocalTimeHHmm,
  type TransactionRecord,
} from '../domain/TransactionPolicy';

export interface RecordRefundSheetProps {
  readonly visible: boolean;
  readonly parentTx: TransactionRecord | null;
  readonly remainingRefundableMinor: MoneyMinorUnits;
  readonly accounts: readonly AccountRecord[];
  readonly onSaved: () => void;
  readonly onClose: () => void;
  readonly testID?: string;
}

export function RecordRefundSheet({
  visible,
  parentTx,
  remainingRefundableMinor,
  accounts,
  onSaved,
  onClose,
  testID = 'record-refund-sheet',
}: RecordRefundSheetProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);
  const { isMasked } = usePrivacyMask();

  const eligibleAccounts = useMemo(() => {
    if (!parentTx) return [];
    return accounts.filter(
      (a) => !a.isArchived && a.currencyCode === parentTx.currencyCode
    );
  }, [accounts, parentTx]);

  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState('');
  const [isFullReceiptRefund, setIsFullReceiptRefund] = useState(false);
  const [selectedSplitPair, setSelectedSplitPair] = useState<{
    categoryId: string;
    subcategoryId: string | null;
  } | null>(null);
  const [txDate, setTxDate] = useState<LocalDate>(todayLocalDate());
  const [txTime, setTxTime] = useState<string>(nowLocalTimeHHmm());
  const [notes, setNotes] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !parentTx) return;
    const today = todayLocalDate();
    const defaultDate = today < parentTx.txDate ? parentTx.txDate : today;
    const defaultAccount =
      eligibleAccounts.find((a) => a.id === parentTx.accountId) ?? eligibleAccounts[0] ?? null;

    setAmountText(
      remainingRefundableMinor > 0
        ? formatMinorUnitsForInput(remainingRefundableMinor, parentTx.currencyCode)
        : ''
    );
    setAccountId(defaultAccount?.id ?? '');
    setIsFullReceiptRefund(false);
    setSelectedSplitPair(
      parentTx.isSplit && parentTx.splits.length > 0
        ? {
            categoryId: parentTx.splits[0].categoryId,
            subcategoryId: parentTx.splits[0].subcategoryId,
          }
        : null
    );
    setTxDate(defaultDate);
    setTxTime(nowLocalTimeHHmm());
    setNotes('');
    setErrorText(null);
    setSubmitting(false);
  }, [eligibleAccounts, parentTx, remainingRefundableMinor, visible]);

  if (!parentTx) {
    return null;
  }

  const fmt = (minor: MoneyMinorUnits) =>
    MoneyFormatter.format(minor, {
      currencyCode: parentTx.currencyCode,
      grouping: regional.numberGrouping,
      decimalSeparator: regional.decimalSeparator,
      symbolPlacement: regional.currencySymbolPlacement,
      masked: isMasked,
    });

  const handleSubmit = async () => {
    if (submitting) return;
    setErrorText(null);
    try {
      const decimals = getCurrencyMinorUnitsDecimals(parentTx.currencyCode);
      const parsedAmount = parseMajorAmountToMinorUnits(amountText, decimals, false);
      if (parsedAmount <= 0) {
        setErrorText('Enter a refund amount greater than 0.');
        return;
      }
      if (parsedAmount > remainingRefundableMinor) {
        setErrorText(
          `Refund cannot exceed remaining refundable amount (${fmt(remainingRefundableMinor)}).`
        );
        return;
      }
      if (!accountId) {
        setErrorText(`Select an active ${parentTx.currencyCode} destination account.`);
        return;
      }
      if (parentTx.isSplit && !isFullReceiptRefund && !selectedSplitPair) {
        setErrorText('Select a target category from the split expense or toggle Full Receipt Refund.');
        return;
      }

      setSubmitting(true);
      await getAppContainer().ledger.txUseCases.createExpenseRefund({
        parentTransactionId: parentTx.id,
        amountMinor: parsedAmount,
        accountId,
        targetCategoryId: parentTx.isSplit && !isFullReceiptRefund ? selectedSplitPair?.categoryId : null,
        targetSubcategoryId:
          parentTx.isSplit && !isFullReceiptRefund ? selectedSplitPair?.subcategoryId ?? null : null,
        isFullReceiptRefund: parentTx.isSplit ? isFullReceiptRefund : false,
        txDate,
        txTime,
        notes,
      });
      onSaved();
      onClose();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to record refund.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      testID={testID}
      visible={visible}
      title="Record Expense Refund"
      subtitle={`Remaining refundable: ${fmt(remainingRefundableMinor)} · Original: ${fmt(parentTx.amountMinor)}`}
      onClose={onClose}
    >
      <View style={styles.body}>
        {errorText ? (
          <StateBanner kind="error" title="Refund validation" description={errorText} />
        ) : null}

        <AmountInput
          testID={`${testID}-amount`}
          label={`Refund Amount (${parentTx.currencyCode}) *`}
          currencyCode={parentTx.currencyCode}
          value={amountText}
          onChangeText={setAmountText}
        />

        <AccountSelectorField
          testID={`${testID}-account`}
          label={`Destination Account (${parentTx.currencyCode} only) *`}
          accounts={eligibleAccounts}
          selectedAccountId={accountId || null}
          onSelectAccount={(acc) => setAccountId(acc.id)}
          helperText="Any active account in the same currency may receive the refund."
        />

        {parentTx.isSplit && parentTx.splits.length > 0 ? (
          <View style={styles.splitTargetBox}>
            <AppSwitch
              testID={`${testID}-full-receipt-switch`}
              label="Full Receipt Refund"
              description={`Available when refunding the full remaining ${fmt(remainingRefundableMinor)}`}
              value={isFullReceiptRefund}
              onValueChange={setIsFullReceiptRefund}
            />

            {!isFullReceiptRefund ? (
              <View style={styles.splitCatList}>
                <Text
                  style={{
                    color: tokens.colors.textSecondary,
                    fontSize: tokens.typography.labelMd.fontSize,
                    fontWeight: '600',
                  }}
                >
                  Target Split Category *
                </Text>
                {parentTx.splits.map((split, idx) => {
                  const isSelected =
                    selectedSplitPair?.categoryId === split.categoryId &&
                    (selectedSplitPair?.subcategoryId ?? null) === (split.subcategoryId ?? null);
                  const catTitle =
                    `${split.categoryName ?? 'Category'}${split.categoryIsArchived ? ' (Archived)' : ''}` +
                    (split.subcategoryName ? ` / ${split.subcategoryName}` : '');
                  return (
                    <Pressable
                      key={split.id}
                      testID={`${testID}-split-cat-${idx}`}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isSelected }}
                      onPress={() =>
                        setSelectedSplitPair({
                          categoryId: split.categoryId,
                          subcategoryId: split.subcategoryId,
                        })
                      }
                      style={[
                        styles.splitOption,
                        {
                          borderRadius: tokens.radius.md,
                          borderWidth: isSelected ? 1.5 : 1,
                          borderColor: isSelected ? tokens.colors.primary : tokens.colors.border,
                          backgroundColor: isSelected
                            ? tokens.colors.primarySoft
                            : tokens.colors.inputBackground,
                        },
                      ]}
                    >
                      <AppIcon
                        name={(split.categoryIconName as AppIconName | undefined) ?? 'category'}
                        size={18}
                        color={split.categoryColorHex ?? tokens.colors.primary}
                      />
                      <Text
                        numberOfLines={1}
                        style={{
                          flex: 1,
                          color: tokens.colors.textPrimary,
                          fontWeight: isSelected ? '700' : '500',
                          fontSize: 14,
                        }}
                      >
                        {catTitle}
                      </Text>
                      <StatusPill label={fmt(split.amountMinor)} tone="neutral" />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        <DatePickerField
          testID={`${testID}-date`}
          label="Refund Date *"
          value={txDate}
          minDate={parentTx.txDate}
          onChange={setTxDate}
          dateFormat={regional.dateFormat}
        />

        <TimePickerField
          testID={`${testID}-time`}
          label="Refund Time *"
          value={txTime}
          onChange={setTxTime}
          timeFormat={regional.timeFormat}
        />

        <AppInput
          testID={`${testID}-notes`}
          label="Refund Note (Optional)"
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g., Returned damaged item"
          multiline
          maxLength={1000}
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
              title="Save Refund"
              loading={submitting}
              disabled={submitting || eligibleAccounts.length === 0}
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
  splitTargetBox: { gap: 10 },
  splitCatList: { gap: 8 },
  splitOption: {
    minHeight: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  actionCol: { flex: 1 },
});
