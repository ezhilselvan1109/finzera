import { Input } from 'heroui-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppIcon } from './AppIcon';

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  autoFocus?: boolean;
  onClear?: () => void;
  testID?: string;
}

export function SearchField({
  value,
  onChangeText,
  placeholder = 'Search...',
  accessibilityLabel = 'Search',
  autoFocus = false,
  onClear,
  testID,
}: SearchFieldProps) {
  const { tokens } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          minHeight: 48,
          borderRadius: tokens.radius.md,
          borderColor: tokens.colors.border,
          backgroundColor: tokens.colors.inputBackground,
          paddingLeft: tokens.spacing.mdCompact,
          paddingRight: 4,
        },
      ]}
    >
      <AppIcon name="search" size={18} color={tokens.colors.textMuted} />
      <Input
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={tokens.colors.textDisabled}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        maxLength={100}
        style={[
          styles.input,
          {
            color: tokens.colors.textPrimary,
            fontSize: tokens.typography.bodyLg.fontSize,
            backgroundColor: 'transparent',
            borderWidth: 0,
            paddingHorizontal: 0,
          },
        ]}
      />
      {value.length > 0 ? (
        <Pressable
          testID={testID ? `${testID}-clear` : undefined}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => {
            onChangeText('');
            onClear?.();
          }}
          style={styles.clearBtn}
        >
          <AppIcon name="close" size={18} color={tokens.colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 46,
    paddingVertical: 8,
  },
  clearBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
