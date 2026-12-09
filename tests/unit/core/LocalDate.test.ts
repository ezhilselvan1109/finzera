import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  compareLocalDates,
  daysBetweenLocalDates,
  getDaysInMonth,
  getMonthBounds,
  getWeekBounds,
  nowUtcIso,
  parseLocalDate,
  parsePeriodMonth,
  parseUtcIsoTimestamp,
  todayLocalDate,
} from '@core/domain/LocalDate';
import { ValidationError } from '@core/errors/AppError';

describe('LocalDate', () => {
  it('validates real calendar dates including leap years and rejects nonexistent dates', () => {
    expect(parseLocalDate('2024-02-29')).toBe('2024-02-29');
    expect(parseLocalDate('2026-12-09')).toBe('2026-12-09');
    expect(() => parseLocalDate('2026-02-29')).toThrow(ValidationError);
    expect(() => parseLocalDate('2026-04-31')).toThrow(ValidationError);
    expect(() => parseLocalDate('2026-13-01')).toThrow(ValidationError);
    expect(() => parseLocalDate('09-12-2026')).toThrow(ValidationError);
  });

  it('validates period months and UTC ISO timestamps', () => {
    expect(parsePeriodMonth('2026-12')).toBe('2026-12');
    expect(() => parsePeriodMonth('2026-00')).toThrow(ValidationError);
    expect(() => parsePeriodMonth('2026-13')).toThrow(ValidationError);
    expect(parseUtcIsoTimestamp('2026-12-09T10:15:30.123Z')).toBe(
      '2026-12-09T10:15:30.123Z'
    );
    expect(() => parseUtcIsoTimestamp('2026-12-09T10:15:30+05:30')).toThrow(ValidationError);
    expect(nowUtcIso(new Date('2026-12-09T00:00:00.000Z'))).toBe('2026-12-09T00:00:00.000Z');
  });

  it('adds days and months cleanly with end-of-month clamping and anchor restoration', () => {
    const jan31 = parseLocalDate('2026-01-31');
    expect(addDaysToLocalDate(jan31, 1)).toBe('2026-02-01');
    expect(addDaysToLocalDate(jan31, -31)).toBe('2025-12-31');
    expect(addMonthsToLocalDate(jan31, 1)).toBe('2026-02-28');
    expect(addMonthsToLocalDate(parseLocalDate('2024-01-31'), 1)).toBe('2024-02-29');
    expect(addMonthsToLocalDate(parseLocalDate('2026-02-28'), 1, 31)).toBe('2026-03-31');
    expect(() => addDaysToLocalDate(jan31, 1.5)).toThrow(ValidationError);
    expect(() => addMonthsToLocalDate(jan31, 1, 32)).toThrow(ValidationError);
  });

  it('computes month bounds, Monday/Sunday week bounds, comparisons, and day diffs', () => {
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(getMonthBounds(parsePeriodMonth('2024-02'))).toEqual({
      start: '2024-02-01',
      end: '2024-02-29',
    });

    // 2026-12-09 is a Wednesday
    const wed = parseLocalDate('2026-12-09');
    expect(getWeekBounds(wed, 'MON')).toEqual({
      start: '2026-12-07',
      end: '2026-12-13',
    });
    expect(getWeekBounds(wed, 'SUN')).toEqual({
      start: '2026-12-06',
      end: '2026-12-12',
    });

    const dec15 = parseLocalDate('2026-12-15');
    expect(compareLocalDates(wed, dec15)).toBe(-1);
    expect(compareLocalDates(dec15, wed)).toBe(1);
    expect(compareLocalDates(wed, wed)).toBe(0);
    expect(daysBetweenLocalDates(wed, dec15)).toBe(6);

    const localSample = new Date(2026, 11, 9, 23, 59, 0);
    expect(todayLocalDate(localSample)).toBe('2026-12-09');
  });
});
