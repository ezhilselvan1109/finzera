import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SUPPORTED_CURRENCIES } from '@shared/constants/currencies';
import { useAppTheme } from '@theme/theme';
import { AppIcon } from './AppIcon';
import { AppInput } from './AppInput';
import { BottomSheetModal } from './BottomSheetModal';
import { EmptyState } from './EmptyState';

export interface CurrencyPickerSheetProps {
  visible: boolean;
  selectedCurrencyCode: string;
  onSelectCurrency: (currencyCode: string) => void;
  onClose: () => void;
  title?: string;
  testID?: string;
}

export function CurrencyPickerSheet({
  visible,
  selectedCurrencyCode,
  onSelectCurrency,
  onClose,
  title = 'Select Currency',
  testID,
}: CurrencyPickerSheetProps) {
  const { tokens } = useAppTheme();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORTED_CURRENCIES;
    return SUPPORTED_CURRENCIES.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.symbol.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <BottomSheetModal
      visible={visible}
      title={title}
      subtitle="ISO-4217 code and minor-unit precision"
      onClose={onClose}
      testID={testID}
    >
      <View style={styles.body}>
        <AppInput
          label="Search Currency"
          value={query}
          onChangeText={setQuery}
          placeholder="Search INR, USD, EUR, JPY..."
          leftAdornment={<AppIcon name="search" size={18} color={tokens.colors.textMuted} />}
          testID={testID ? `${testID}-search` : undefined}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon="search"
            title="No matching currency"
            description="Try searching by ISO code (e.g. INR, USD, EUR, JPY) or currency name."
          />
        ) : (
          <View style={styles.list}>
            {filtered.map((item) => {
              const selected = item.code === selectedCurrencyCode.toUpperCase();
              return (
                <Pressable
                  key={item.code}
                  testID={testID ? `${testID}-item-${item.code}` : undefined}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.code} ${item.name}`}
                  onPress={() => {
                    onSelectCurrency(item.code);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      minHeight: tokens.minTouchTargetDp,
                      borderRadius: tokens.radius.md,
                      borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                      backgroundColor: selected
                        ? tokens.colors.primarySoft
                        : pressed
                          ? tokens.colors.surfacePressed
                          : tokens.colors.surface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.symbolBadge,
                      {
                        backgroundColor: selected ? tokens.colors.primary : tokens.colors.surfaceAlt,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? tokens.colors.primaryText : tokens.colors.textPrimary,
                        fontSize: tokens.typography.labelMd.fontSize,
                        fontWeight: '700',
                      }}
                    >
                      {item.symbol}
                    </Text>
                  </View>

                  <View style={styles.textCol}>
                    <Text
                      style={{
                        color: tokens.colors.textPrimary,
                        fontSize: tokens.typography.bodyLg.fontSize,
                        fontWeight: selected ? '700' : '600',
                      }}
                    >
                      {item.code} — {item.name}
                    </Text>
                    <Text
                      style={{
                        color: tokens.colors.textMuted,
                        fontSize: tokens.typography.captionSm.fontSize,
                      }}
                    >
                      {item.minorUnits} decimal {item.minorUnits === 1 ? 'place' : 'places'}
                    </Text>
                  </View>

                  {selected ? <AppIcon name="check" size={18} color={tokens.colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  list: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 12,
  },
  symbolBadge: {
    minWidth: 40,
    height: 36,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1, gap: 2 },
});
