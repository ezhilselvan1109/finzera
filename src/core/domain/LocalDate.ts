import { ValidationError } from '../errors/AppError';

const LOCAL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PERIOD_MONTH_RE = /^\d{4}-\d{2}$/;
const UTC_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const MS_PER_DAY = 86_400_000;

export type LocalDate = string & { readonly __brand: 'LocalDate' };
export type PeriodMonth = string & { readonly __brand: 'PeriodMonth' };
export type UtcIsoTimestamp = string & { readonly __brand: 'UtcIsoTimestamp' };
export type WeekStartDay = 'MON' | 'SUN';

function parseDateParts(raw: string): { year: number; month: number; day: number } {
  if (!LOCAL_DATE_RE.test(raw)) {
    throw new ValidationError(`Invalid local date format (expected YYYY-MM-DD): ${raw}`);
  }
  const [year, month, day] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    throw new ValidationError(`Non-existent calendar date: ${raw}`);
  }
  return { year, month, day };
}

function formatUtcDate(dt: Date): LocalDate {
  const yyyy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}` as LocalDate;
}

export function parseLocalDate(raw: string): LocalDate {
  parseDateParts(raw);
  return raw as LocalDate;
}

export function parsePeriodMonth(raw: string): PeriodMonth {
  if (!PERIOD_MONTH_RE.test(raw)) {
    throw new ValidationError(`Invalid period month format (expected YYYY-MM): ${raw}`);
  }
  const month = Number(raw.slice(5, 7));
  if (month < 1 || month > 12) {
    throw new ValidationError(`Month out of bounds: ${raw}`);
  }
  return raw as PeriodMonth;
}

export function parseUtcIsoTimestamp(raw: string): UtcIsoTimestamp {
  if (!UTC_ISO_RE.test(raw)) {
    throw new ValidationError(`Invalid UTC ISO-8601 timestamp: ${raw}`);
  }
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) {
    throw new ValidationError(`Unparseable UTC timestamp: ${raw}`);
  }
  return raw as UtcIsoTimestamp;
}

export function nowUtcIso(now = new Date()): UtcIsoTimestamp {
  return now.toISOString() as UtcIsoTimestamp;
}

export function todayLocalDate(now = new Date()): LocalDate {
  const yyyy = String(now.getFullYear()).padStart(4, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}` as LocalDate;
}

export function getDaysInMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new ValidationError(`Invalid year/month (${year}, ${month}).`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDaysToLocalDate(date: LocalDate, days: number): LocalDate {
  if (!Number.isSafeInteger(days)) {
    throw new ValidationError(`Days offset must be a safe integer (got ${days}).`);
  }
  const { year, month, day } = parseDateParts(date);
  const utcMs = Date.UTC(year, month - 1, day) + days * MS_PER_DAY;
  return formatUtcDate(new Date(utcMs));
}

/**
 * Adds calendar months while clamping end-of-month cleanly (e.g., Jan 31 + 1 month -> Feb 28/29).
 * Supplying `anchorDay` restores original billing/schedule anchor on subsequent months (e.g., Feb 28 -> Mar 31).
 */
export function addMonthsToLocalDate(
  date: LocalDate,
  months: number,
  anchorDay?: number
): LocalDate {
  if (!Number.isSafeInteger(months)) {
    throw new ValidationError(`Months offset must be a safe integer (got ${months}).`);
  }
  if (anchorDay !== undefined && (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31)) {
    throw new ValidationError(`Anchor day must be between 1 and 31 (got ${anchorDay}).`);
  }
  const { year, month, day } = parseDateParts(date);
  const totalZeroMonths = year * 12 + (month - 1) + months;
  if (totalZeroMonths < 0) {
    throw new ValidationError('Resulting date falls before year 0000.');
  }
  const nextYear = Math.floor(totalZeroMonths / 12);
  const nextMonth = (totalZeroMonths % 12) + 1;
  const maxDay = getDaysInMonth(nextYear, nextMonth);
  const desiredDay = anchorDay ?? day;
  const clampedDay = Math.min(desiredDay, maxDay);
  const yyyy = String(nextYear).padStart(4, '0');
  const mm = String(nextMonth).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}` as LocalDate;
}

export function getMonthBounds(periodMonth: PeriodMonth): { start: LocalDate; end: LocalDate } {
  const valid = parsePeriodMonth(periodMonth);
  const year = Number(valid.slice(0, 4));
  const month = Number(valid.slice(5, 7));
  const lastDay = getDaysInMonth(year, month);
  const dd = String(lastDay).padStart(2, '0');
  return {
    start: `${valid}-01` as LocalDate,
    end: `${valid}-${dd}` as LocalDate,
  };
}

export function getWeekBounds(
  date: LocalDate,
  weekStart: WeekStartDay = 'MON'
): { start: LocalDate; end: LocalDate } {
  const { year, month, day } = parseDateParts(date);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  const offsetFromStart =
    weekStart === 'SUN' ? dayOfWeek : (dayOfWeek + 6) % 7;
  const start = addDaysToLocalDate(date, -offsetFromStart);
  const end = addDaysToLocalDate(start, 6);
  return { start, end };
}

export function compareLocalDates(a: LocalDate, b: LocalDate): -1 | 0 | 1 {
  const validA = parseLocalDate(a);
  const validB = parseLocalDate(b);
  if (validA < validB) return -1;
  if (validA > validB) return 1;
  return 0;
}

export function daysBetweenLocalDates(start: LocalDate, end: LocalDate): number {
  const pA = parseDateParts(start);
  const pB = parseDateParts(end);
  const utcA = Date.UTC(pA.year, pA.month - 1, pA.day);
  const utcB = Date.UTC(pB.year, pB.month - 1, pB.day);
  return Math.round((utcB - utcA) / MS_PER_DAY);
}
