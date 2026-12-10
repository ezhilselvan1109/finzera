import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LocalDate, WeekStartDay } from '@core/domain/LocalDate';
import { useAppTheme } from '@theme/theme';
import {
  getWeekdayHeaders,
  type CalendarDayPresence,
  type CalendarMonthGrid as CalendarMonthGridModel,
} from '../domain/CalendarPolicy';

export interface CalendarMonthGridProps {
  readonly grid: CalendarMonthGridModel;
  readonly weekStartsOn: WeekStartDay;
  readonly selectedDate: LocalDate;
  readonly todayDate: LocalDate;
  readonly presenceByDate: ReadonlyMap<LocalDate, CalendarDayPresence>;
  readonly onSelectDate: (date: LocalDate) => void;
  readonly testID?: string;
}

export function CalendarMonthGrid({
  grid,
  weekStartsOn,
  selectedDate,
  todayDate,
  presenceByDate,
  onSelectDate,
  testID,
}: CalendarMonthGridProps) {
  const { tokens } = useAppTheme();
  const headers = getWeekdayHeaders(weekStartsOn);

  const rows: (typeof grid.cells)[number][][] = [];
  for (let i = 0; i < grid.cells.length; i += 7) {
    rows.push(grid.cells.slice(i, i + 7));
  }

  return (
    <View testID={testID} style={styles.wrapper}>
      <View style={styles.row}>
        {headers.map((h) => (
          <View key={h} style={styles.headerCell}>
            <Text
              style={{
                color: tokens.colors.textMuted,
                fontSize: 11,
                fontWeight: '700',
              }}
            >
              {h}
            </Text>
          </View>
        ))}
      </View>

      {rows.map((week, rIdx) => (
        <View key={rIdx} style={styles.row}>
          {week.map((cell) => {
            const isSelected = cell.date === selectedDate;
            const isToday = cell.date === todayDate;
            const presence = presenceByDate.get(cell.date);
            const dots: string[] = [];
            if (presence?.hasIncome) dots.push(tokens.colors.income);
            if (presence?.hasExpense) dots.push(tokens.colors.expense);
            if (presence?.hasTransfer) dots.push(tokens.colors.transfer);
            if (presence?.hasScheduledOrDebt) dots.push(tokens.colors.primary);

            return (
              <Pressable
                key={cell.date}
                testID={`calendar-cell-${cell.date}`}
                accessibilityRole="button"
                accessibilityLabel={`${cell.date}, ${dots.length} indicator${dots.length === 1 ? '' : 's'}`}
                accessibilityState={{ selected: isSelected }}
                onPress={() => onSelectDate(cell.date)}
                style={[
                  styles.dayCell,
                  {
                    backgroundColor: isSelected
                      ? tokens.colors.primary
                      : isToday
                        ? tokens.colors.primarySoft
                        : 'transparent',
                    borderRadius: tokens.radius.md,
                    borderColor: isToday && !isSelected ? tokens.colors.primary : 'transparent',
                    borderWidth: isToday && !isSelected ? 1 : 0,
                    opacity: cell.inCurrentMonth ? 1 : 0.4,
                  },
                ]}
              >
                <Text
                  style={{
                    color: isSelected
                      ? tokens.colors.primaryText
                      : isToday
                        ? tokens.colors.primary
                        : tokens.colors.textPrimary,
                    fontSize: 13,
                    fontWeight: isSelected || isToday ? '700' : '500',
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {cell.dayOfMonth}
                </Text>
                <View style={styles.dotsRow}>
                  {dots.slice(0, 4).map((color, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.dot,
                        { backgroundColor: isSelected ? tokens.colors.primaryText : color },
                      ]}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  headerCell: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  dayCell: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    height: 6,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
