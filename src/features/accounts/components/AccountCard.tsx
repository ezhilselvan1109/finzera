import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getCurrencyMinorUnitsDecimals } from '@core/domain/MoneyMinorUnits';
import { useSessionStore } from '@core/session/SessionStore';
import { AppIcon, type AppIconName, ProgressBar, StatusPill } from '@shared/components';
import { MoneyFormatter } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import {
  computeAvailableCreditMinor,
  computeCreditUtilizationPercent,
  isCreditCardOverLimit,
  type AccountRecord,
} from '../domain/AccountPolicy';

export interface AccountCardProps {
  account: AccountRecord;
  masked?: boolean;
  onPress?: () => void;
  testID?: string;
}

export function AccountCard({ account, masked = false, onPress, testID }: AccountCardProps) {
  const { tokens } = useAppTheme();
  const regional = useSessionStore((s) => s.preferences.regional);

  const fmt = (minor: number) =>
    MoneyFormatter.format(minor, {
      currencyCode: account.currencyCode,
      minorUnitsDecimals: account.currencyMinorUnits || getCurrencyMinorUnitsDecimals(account.currencyCode),
      grouping: regional.numberGrouping,
      decimalSeparator: regional.decimalSeparator,
      symbolPlacement: regional.currencySymbolPlacement,
      masked,
    });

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

  const channelLabel =
    account.accountType === 'CREDIT_CARD'
      ? 'Credit Card'
      : account.accountType === 'WALLET'
        ? 'Wallet / Cash'
        : 'Bank Account';

  const subtitleParts = [channelLabel, account.currencyCode];
  if (account.institutionName) {
    subtitleParts.push(account.institutionName);
  }
  if (account.last4Digits) {
    subtitleParts.push(`•••• ${account.last4Digits}`);
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${account.name}, ${channelLabel}, ${account.currencyCode}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        tokens.elevation.card,
        {
          backgroundColor: tokens.colors.surface,
          borderColor: overLimit ? tokens.colors.error : tokens.colors.border,
          borderRadius: tokens.radius.lg,
          opacity: account.isArchived ? 0.85 : 1,
          transform: [{ scale: pressed && onPress ? 0.99 : 1 }],
        },
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconBadge,
            {
              backgroundColor: `${account.colorHex}20`,
              borderRadius: tokens.radius.md,
            },
          ]}
        >
          <AppIcon name={account.iconName as AppIconName} size={20} color={account.colorHex} />
        </View>

        <View style={styles.infoCol}>
          <View style={styles.titleRow}>
            <Text
              numberOfLines={1}
              style={{
                flexShrink: 1,
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingMd.fontSize,
                fontWeight: '700',
              }}
            >
              {account.name}
            </Text>
            {account.isArchived ? <StatusPill label="(Archived)" tone="neutral" /> : null}
            {overLimit ? <StatusPill label="Over Limit" tone="danger" /> : null}
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: tokens.colors.textMuted,
              fontSize: tokens.typography.captionSm.fontSize,
            }}
          >
            {subtitleParts.join(' · ')}
          </Text>
        </View>

        <View style={styles.amountCol}>
          <Text
            style={{
              color: isCard ? tokens.colors.expense : tokens.colors.textPrimary,
              fontSize: tokens.typography.amountMd.fontSize,
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {fmt(isCard ? account.outstandingMinor : account.currentBalanceMinor)}
          </Text>
          <Text
            style={{
              color: tokens.colors.textMuted,
              fontSize: tokens.typography.overlineXs.fontSize,
            }}
          >
            {isCard ? 'OUTSTANDING' : 'BALANCE'}
          </Text>
        </View>
      </View>

      {isCard && account.creditLimitMinor !== null ? (
        <View style={styles.cardFooter}>
          <ProgressBar
            progressPercent={Math.min(100, utilizationPct)}
            label={`${utilizationPct}% utilized · Available ${fmt(availableCredit)}`}
            tone={overLimit || utilizationPct >= 90 ? 'danger' : utilizationPct >= 75 ? 'warning' : 'primary'}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  iconBadge: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  amountCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  cardFooter: {
    paddingTop: 2,
  },
});
