import { Chip } from 'heroui-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LocalDateFormatter, type TimeFormatOption } from '@shared/utils/uiFormatters';
import { useAppTheme } from '@theme/theme';
import { AppButton } from './AppButton';
import { AppIcon } from './AppIcon';
import { BottomSheetModal } from './BottomSheetModal';

export interface TimePickerFieldProps {
  label: string;
  value: string;
  onChange: (nextTimeHHmm: string) => void;
  timeFormat?: TimeFormatOption;
  testID?: string;
}

const MINUTE_PRESETS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

function parseHHmm(raw: string): { hour: number; minute: number } {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw.trim());
  if (!m) {
    return { hour: 12, minute: 0 };
  }
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

function formatHHmm(hour: number, minute: number): string {
  return `${String(((hour % 24) + 24) % 24).padStart(2, '0')}:${String(((minute % 60) + 60) % 60).padStart(2, '0')}`;
}

export function TimePickerField({
  label,
  value,
  onChange,
  timeFormat = '12h',
  testID,
}: TimePickerFieldProps) {
  const { tokens, herouiAdapter } = useAppTheme();
  const [open, setOpen] = useState(false);

  const { hour, minute } = useMemo(() => parseHHmm(value), [value]);
  const formattedLabel = useMemo(() => {
    try {
      return LocalDateFormatter.formatTime(formatHHmm(hour, minute), timeFormat);
    } catch {
      return value;
    }
  }, [hour, minute, timeFormat, value]);

  const stepMinutes = (deltaMinutes: number) => {
    const total = (hour * 60 + minute + deltaMinutes + 1440) % 1440;
    onChange(formatHHmm(Math.floor(total / 60), total % 60));
  };

  const setNow = () => {
    const now = new Date();
    onChange(formatHHmm(now.getHours(), now.getMinutes()));
    setOpen(false);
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
          accessibilityLabel={`Minus 15 minutes for ${label}`}
          onPress={() => stepMinutes(-15)}
          style={styles.stepBtn}
        >
          <AppIcon name="chevronLeft" size={18} color={tokens.colors.textPrimary} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Choose ${label}: ${formattedLabel}`}
          onPress={() => setOpen(true)}
          style={styles.center}
        >
          <AppIcon name="clock" size={16} color={herouiAdapter.accentText} />
          <Text
            style={{
              color: tokens.colors.textPrimary,
              fontSize: tokens.typography.bodyLg.fontSize,
              fontWeight: '600',
            }}
          >
            {formattedLabel}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Plus 15 minutes for ${label}`}
          onPress={() => stepMinutes(15)}
          style={styles.stepBtn}
        >
          <AppIcon name="chevronRight" size={18} color={tokens.colors.textPrimary} />
        </Pressable>
      </View>

      <BottomSheetModal
        visible={open}
        title={label}
        subtitle={`Selected: ${formattedLabel}`}
        onClose={() => setOpen(false)}
      >
        <View style={{ gap: tokens.spacing.md }}>
          <View>
            <Text style={{ color: tokens.colors.textSecondary, fontWeight: '600', marginBottom: 8 }}>
              Hour
            </Text>
            <View style={styles.grid}>
              {Array.from({ length: 24 }, (_, h) => {
                const active = h === hour;
                const chipLabel =
                  timeFormat === '24h'
                    ? String(h).padStart(2, '0')
                    : `${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? 'p' : 'a'}`;
                return (
                  <Chip
                    key={h}
                    variant={active ? 'soft' : 'secondary'}
                    color={active ? 'accent' : 'default'}
                    size="sm"
                    background={null}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => onChange(formatHHmm(h, minute))}
                    style={[
                      styles.cell,
                      {
                        borderRadius: tokens.radius.sm,
                        borderColor: active ? herouiAdapter.accentText : tokens.colors.border,
                        backgroundColor: active ? tokens.colors.primarySoft : tokens.colors.surface,
                      },
                    ]}
                  >
                    <Chip.Label
                      style={{
                        color: active ? herouiAdapter.accentText : tokens.colors.textPrimary,
                        fontSize: 12,
                        fontWeight: active ? '700' : '500',
                      }}
                    >
                      {chipLabel}
                    </Chip.Label>
                  </Chip>
                );
              })}
            </View>
          </View>

          <View>
            <Text style={{ color: tokens.colors.textSecondary, fontWeight: '600', marginBottom: 8 }}>
              Minute
            </Text>
            <View style={styles.grid}>
              {MINUTE_PRESETS.map((mmStr) => {
                const mVal = Number(mmStr);
                const active = mVal === minute;
                return (
                  <Chip
                    key={mmStr}
                    variant={active ? 'soft' : 'secondary'}
                    color={active ? 'accent' : 'default'}
                    size="sm"
                    background={null}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onChange(formatHHmm(hour, mVal));
                      setOpen(false);
                    }}
                    style={[
                      styles.cell,
                      {
                        borderRadius: tokens.radius.sm,
                        borderColor: active ? herouiAdapter.accentText : tokens.colors.border,
                        backgroundColor: active ? tokens.colors.primarySoft : tokens.colors.surface,
                      },
                    ]}
                  >
                    <Chip.Label
                      style={{
                        color: active ? herouiAdapter.accentText : tokens.colors.textPrimary,
                        fontSize: 13,
                        fontWeight: active ? '700' : '500',
                      }}
                    >
                      :{mmStr}
                    </Chip.Label>
                  </Chip>
                );
              })}
            </View>
          </View>

          <View style={styles.sheetActions}>
            <View style={styles.halfBtn}>
              <AppButton title="Set Now" variant="secondary" onPress={setNow} />
            </View>
            <View style={styles.halfBtn}>
              <AppButton title="Done" onPress={() => setOpen(false)} />
            </View>
          </View>
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  stepBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  center: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: {
    minWidth: 48,
    minHeight: 42,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  sheetActions: { flexDirection: 'row', gap: 10 },
  halfBtn: { flex: 1 },
});
