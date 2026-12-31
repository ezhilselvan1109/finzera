import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { getCurrencyMinorUnitsDecimals } from '@core/domain/MoneyMinorUnits';
import { getCurrencySymbol } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';

export interface AmountInputProps {
  label: string;
  value: string;
  onChangeText: (raw: string) => void;
  currencyCode?: string;
  onPressCurrency?: () => void;
  variant?: 'inline' | 'hero';
  error?: string;
  editable?: boolean;
  testID?: string;
}

export function AmountInput({
  label,
  value,
  onChangeText,
  currencyCode = 'INR',
  onPressCurrency,
  variant = 'inline',
  error,
  editable = true,
  testID,
}: AmountInputProps) {
  const { tokens, herouiAdapter } = useAppTheme();
  const decimals = getCurrencyMinorUnitsDecimals(currencyCode);
  const symbol = getCurrencySymbol(currencyCode).trim();
  const hasError = Boolean(error && error.trim().length > 0);
  const isHero = variant === 'hero';

  const handleChange = (raw: string) => {
    const cleaned = raw.replace(decimals === 0 ? /[^0-9]/g : /[^0-9.]/g, '');
    if (decimals > 0) {
      const parts = cleaned.split('.');
      if (parts.length > 2) {
        return;
      }
      if (parts[1] && parts[1].length > decimals) {
        return;
      }
    }
    onChangeText(cleaned);
  };

  return (
    <View style={styles.wrapper}>
      <Text
        style={{
          color: hasError ? tokens.colors.error : tokens.colors.textSecondary,
          fontSize: tokens.typography.labelMd.fontSize,
          fontWeight: tokens.typography.labelMd.fontWeight,
          marginBottom: tokens.spacing.xs,
        }}
      >
        {label}
      </Text>

      <View
        style={[
          styles.box,
          {
            minHeight: isHero ? 88 : 52,
            borderRadius: tokens.radius.md,
            borderWidth: hasError ? 1.5 : 1,
            borderColor: hasError ? tokens.colors.error : tokens.colors.border,
            backgroundColor: editable ? tokens.colors.inputBackground : tokens.colors.surfaceAlt,
            paddingHorizontal: tokens.spacing.mdCompact,
          },
        ]}
      >
        <Pressable
          accessibilityRole={onPressCurrency ? 'button' : 'text'}
          accessibilityLabel={`Currency ${currencyCode}`}
          disabled={!onPressCurrency}
          onPress={onPressCurrency}
          style={[
            styles.currencyPill,
            {
              backgroundColor: tokens.colors.primarySoft,
              borderRadius: tokens.radius.sm,
              paddingHorizontal: tokens.spacing.sm,
              minHeight: 36,
            },
          ]}
        >
          <Text style={{ color: herouiAdapter.accentText, fontWeight: '700', fontSize: 14 }}>
            {symbol}
          </Text>
        </Pressable>

        <TextInput
          testID={testID}
          value={value}
          onChangeText={handleChange}
          placeholder={decimals === 0 ? '0' : `0.${'0'.repeat(decimals)}`}
          placeholderTextColor={tokens.colors.textDisabled}
          keyboardType={decimals === 0 ? 'number-pad' : 'decimal-pad'}
          editable={editable}
          accessibilityLabel={label}
          style={[
            styles.input,
            {
              color: tokens.colors.textPrimary,
              fontSize: isHero ? tokens.typography.displayHero.fontSize : tokens.typography.amountLg.fontSize,
              fontWeight: '700',
              textAlign: isHero ? 'center' : 'left',
            },
          ]}
        />
      </View>

      {hasError ? (
        <Text
          accessibilityRole="alert"
          style={{
            color: tokens.colors.error,
            fontSize: tokens.typography.captionSm.fontSize,
            marginTop: tokens.spacing.xs,
          }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  currencyPill: { alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, fontVariant: ['tabular-nums'], paddingVertical: 8 },
});
