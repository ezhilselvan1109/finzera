import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addDaysToLocalDate, parseLocalDate, type LocalDate } from '@core/domain/LocalDate';
import { LocalDateFormatter, type DateFormatOption } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AppIcon } from './AppIcon';

export interface DatePickerFieldProps {
  label: string;
  value: LocalDate;
  onChange: (nextDate: LocalDate) => void;
  dateFormat?: DateFormatOption;
  minDate?: LocalDate;
  maxDate?: LocalDate;
  testID?: string;
}

export function DatePickerField({
  label,
  value,
  onChange,
  dateFormat = 'DD/MM/YYYY',
  minDate,
  maxDate,
  testID,
}: DatePickerFieldProps) {
  const { tokens } = useAppTheme();
  const valid = parseLocalDate(value);

  const stepDay = (delta: number) => {
    const candidate = addDaysToLocalDate(valid, delta);
    if (minDate && candidate < minDate) return;
    if (maxDate && candidate > maxDate) return;
    onChange(candidate);
  };

  return (
    <View testID={testID} style={styles.wrapper}>
      <Text
        style={{
          color: tokens.colors.textSecondary,
          fontSize: tokens.typography.labelMd.fontSize,
          fontWeight: tokens.typography.labelMd.fontWeight,
          marginBottom: tokens.spacing.xs,
        }}
      >
        {label}
      </Text>
      <View
        style={[
          styles.row,
          {
            minHeight: 48,
            backgroundColor: tokens.colors.inputBackground,
            borderColor: tokens.colors.border,
            borderRadius: tokens.radius.md,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Previous day for ${label}`}
          onPress={() => stepDay(-1)}
          style={styles.stepBtn}
        >
          <AppIcon name="chevronLeft" size={18} color={tokens.colors.textPrimary} />
        </Pressable>

        <View style={styles.center}>
          <AppIcon name="calendar" size={16} color={tokens.colors.primary} />
          <Text
            style={{
              color: tokens.colors.textPrimary,
              fontSize: tokens.typography.bodyLg.fontSize,
              fontWeight: '600',
            }}
          >
            {LocalDateFormatter.formatDate(valid, dateFormat)}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Next day for ${label}`}
          onPress={() => stepDay(1)}
          style={styles.stepBtn}
        >
          <AppIcon name="chevronRight" size={18} color={tokens.colors.textPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  stepBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
