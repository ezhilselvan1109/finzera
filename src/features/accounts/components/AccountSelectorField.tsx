import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePrivacyMask } from '@core/session/usePrivacyMask';
import { AppIcon, type AppIconName, BottomSheetModal, EmptyState } from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import type { AccountRecord, AccountType } from '../domain/AccountPolicy';

export interface AccountSelectorFieldProps {
  label: string;
  accounts: readonly AccountRecord[];
  selectedAccountId: string | null;
  onSelectAccount: (account: AccountRecord) => void;
  allowedTypes?: readonly AccountType[];
  errorText?: string;
  helperText?: string;
  disabled?: boolean;
  testID?: string;
}

export function AccountSelectorField({
  label,
  accounts,
  selectedAccountId,
  onSelectAccount,
  allowedTypes,
  errorText,
  helperText,
  disabled = false,
  testID,
}: AccountSelectorFieldProps) {
  const { tokens } = useAppTheme();
  const { isMasked } = usePrivacyMask();
  const [open, setOpen] = useState(false);

  // Enforce BR-FIN-010: archived accounts never appear in active creation pickers.
  const activeAccounts = useMemo(
    () =>
      accounts.filter(
        (acc) =>
          !acc.isArchived && (!allowedTypes || allowedTypes.includes(acc.accountType))
      ),
    [accounts, allowedTypes]
  );

  const selected = useMemo(
    () => accounts.find((acc) => acc.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId]
  );

  return (
    <View style={styles.wrapper}>
      <Text
        style={{
          color: tokens.colors.textSecondary,
          fontSize: tokens.typography.labelMd.fontSize,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>

      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}${selected ? `: ${selected.name}` : ': Select account'}`}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.field,
          {
            minHeight: tokens.minTouchTargetDp,
            backgroundColor: disabled ? tokens.colors.disabledBg : tokens.colors.inputBackground,
            borderColor: errorText ? tokens.colors.error : tokens.colors.border,
            borderRadius: tokens.radius.md,
          },
        ]}
      >
        <AppIcon
          name={(selected?.iconName as AppIconName | undefined) ?? 'wallet'}
          size={18}
          color={selected ? selected.colorHex : tokens.colors.textMuted}
        />
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: selected ? tokens.colors.textPrimary : tokens.colors.textMuted,
            fontSize: tokens.typography.bodyLg.fontSize,
            fontWeight: selected ? '600' : '400',
          }}
        >
          {selected ? `${selected.name} (${selected.currencyCode})` : 'Select account'}
        </Text>
        <AppIcon name="chevronDown" size={18} color={tokens.colors.textMuted} />
      </Pressable>

      {errorText ? (
        <Text style={{ color: tokens.colors.error, fontSize: tokens.typography.captionSm.fontSize }}>
          {errorText}
        </Text>
      ) : helperText ? (
        <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.captionSm.fontSize }}>
          {helperText}
        </Text>
      ) : null}

      <BottomSheetModal
        visible={open}
        title={label}
        subtitle="Active accounts and cards"
        onClose={() => setOpen(false)}
        testID={testID ? `${testID}-sheet` : undefined}
      >
        {activeAccounts.length === 0 ? (
          <EmptyState
            icon="bank"
            title="No active accounts available"
            description="Create an account first or restore an archived account."
          />
        ) : (
          <View style={styles.list}>
            {activeAccounts.map((acc) => {
              const isSelected = acc.id === selectedAccountId;
              const isCard = acc.accountType === 'CREDIT_CARD';
              const displayAmt = MoneyFormatter.format(
                isCard ? acc.outstandingMinor : acc.currentBalanceMinor,
                { currencyCode: acc.currencyCode, masked: isMasked }
              );
              return (
                <Pressable
                  key={acc.id}
                  testID={testID ? `${testID}-opt-${acc.id}` : undefined}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onSelectAccount(acc);
                    setOpen(false);
                  }}
                  style={[
                    styles.optRow,
                    {
                      minHeight: tokens.minTouchTargetDp,
                      borderRadius: tokens.radius.md,
                      borderColor: isSelected ? tokens.colors.primary : tokens.colors.border,
                      backgroundColor: isSelected ? tokens.colors.primarySoft : tokens.colors.surface,
                    },
                  ]}
                >
                  <AppIcon name={acc.iconName as AppIconName} size={18} color={acc.colorHex} />
                  <View style={styles.optText}>
                    <Text
                      style={{
                        color: tokens.colors.textPrimary,
                        fontSize: tokens.typography.bodyLg.fontSize,
                        fontWeight: '600',
                      }}
                    >
                      {acc.name}
                    </Text>
                    <Text
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.typography.captionSm.fontSize,
                      }}
                    >
                      {acc.currencyCode} · {isCard ? `Due ${displayAmt}` : displayAmt}
                    </Text>
                  </View>
                  {isSelected ? <AppIcon name="check" size={18} color={tokens.colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 10,
  },
  list: { gap: 8 },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  optText: { flex: 1, gap: 2 },
});
