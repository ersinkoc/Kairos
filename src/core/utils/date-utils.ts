/**
 * Low-level, time-zone-aware date helpers shared by the core and the plugins.
 *
 * Every helper takes a `utc` flag: when true the UTC accessors of `Date` are
 * used, otherwise the local (machine time zone) accessors are used. Nothing in
 * here mutates its arguments unless the function name says so (`set*`).
 */

export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60 * MS_PER_SECOND;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;
export const MS_PER_DAY = 24 * MS_PER_HOUR;
export const MS_PER_WEEK = 7 * MS_PER_DAY;

export interface DateParts {
  year: number;
  /** 0-based month (0 = January) */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

/**
 * Builds a date from components. Unlike `new Date(y, m, d)` this does not map
 * years 0-99 to 1900-1999.
 */
export function makeDate(
  utc: boolean,
  year: number,
  month: number,
  day: number = 1,
  hour: number = 0,
  minute: number = 0,
  second: number = 0,
  millisecond: number = 0
): Date {
  if (utc) {
    const d = new Date(Date.UTC(2000, 0, 1, hour, minute, second, millisecond));
    d.setUTCFullYear(year, month, day);
    return d;
  }
  const d = new Date(2000, 0, 1, hour, minute, second, millisecond);
  d.setFullYear(year, month, day);
  // Re-apply the wall-clock time: the first assignment happened on 2000-01-01,
  // whose UTC offset may differ from the target day's offset.
  d.setHours(hour, minute, second, millisecond);
  return d;
}

/**
 * Like `makeDate`, but returns null when any component overflowed
 * (e.g. February 30 or hour 25) instead of silently rolling over.
 */
export function makeValidDate(
  utc: boolean,
  year: number,
  month: number,
  day: number,
  hour: number = 0,
  minute: number = 0,
  second: number = 0,
  millisecond: number = 0
): Date | null {
  const values = [year, month, day, hour, minute, second, millisecond];
  if (!values.every((v) => Number.isInteger(v))) {
    return null;
  }
  if (
    month < 0 ||
    month > 11 ||
    day < 1 ||
    day > daysInMonth(year, month) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59 ||
    millisecond < 0 ||
    millisecond > 999
  ) {
    return null;
  }
  const date = makeDate(utc, year, month, day, hour, minute, second, millisecond);
  return isNaN(date.getTime()) ? null : date;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Days in a month; `month` is 0-based. */
export function daysInMonth(year: number, month: number): number {
  const normalizedYear = year + Math.floor(month / 12);
  const normalizedMonth = ((month % 12) + 12) % 12;
  const lengths = [
    31,
    isLeapYear(normalizedYear) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  return lengths[normalizedMonth]!;
}

export function getParts(date: Date, utc: boolean): DateParts {
  return utc
    ? {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth(),
        day: date.getUTCDate(),
        hour: date.getUTCHours(),
        minute: date.getUTCMinutes(),
        second: date.getUTCSeconds(),
        millisecond: date.getUTCMilliseconds(),
      }
    : {
        year: date.getFullYear(),
        month: date.getMonth(),
        day: date.getDate(),
        hour: date.getHours(),
        minute: date.getMinutes(),
        second: date.getSeconds(),
        millisecond: date.getMilliseconds(),
      };
}

export function getWeekday(date: Date, utc: boolean): number {
  return utc ? date.getUTCDay() : date.getDay();
}

/**
 * The `isWeekend()` instance method (Saturday or Sunday in the instance's
 * mode), shared by the calendar and business-workday plugins so both agree.
 */
export function isWeekendMethod(this: { day(): number }): boolean {
  const day = this.day();
  return day === 0 || day === 6;
}

/**
 * Moves `date` (in place) to the given calendar month, clamping the day of
 * month to the last day of the target month (Jan 31 + 1 month = Feb 28/29).
 * The wall-clock time is preserved.
 */
export function setYearMonthClamped(date: Date, utc: boolean, year: number, month: number): void {
  const parts = getParts(date, utc);
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const day = Math.min(parts.day, daysInMonth(targetYear, targetMonth));
  const result = makeDate(
    utc,
    targetYear,
    targetMonth,
    day,
    parts.hour,
    parts.minute,
    parts.second,
    parts.millisecond
  );
  date.setTime(result.getTime());
}

/** Adds calendar days (in place), keeping the wall-clock time across DST changes. */
export function addCalendarDays(date: Date, utc: boolean, days: number): void {
  if (utc) {
    date.setUTCDate(date.getUTCDate() + days);
  } else {
    date.setDate(date.getDate() + days);
  }
}

/**
 * Number of calendar days from `a` to `b` (b - a), ignoring the time of day and
 * immune to DST transitions (a 23- or 25-hour day still counts as one day).
 */
export function calendarDaysBetween(a: Date, b: Date, utc: boolean = false): number {
  return dayNumber(getParts(b, utc)) - dayNumber(getParts(a, utc));
}

/** Days from 0001-01-01 to the given calendar date (proleptic Gregorian). */
function dayNumber(parts: { year: number; month: number; day: number }): number {
  const y = parts.year - 1;
  let days = y * 365 + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
  for (let m = 0; m < parts.month; m++) {
    days += daysInMonth(parts.year, m);
  }
  return days + parts.day - 1;
}

/**
 * A local-time date whose wall-clock fields equal those `date` has in the given
 * mode (`date` itself in local mode). Lets helpers that work on local calendar
 * dates (holidays, business days) answer for UTC-mode instances.
 */
export function wallClockDate(date: Date, utc: boolean): Date {
  if (!utc) return date;
  const p = getParts(date, true);
  return makeDate(false, p.year, p.month, p.day, p.hour, p.minute, p.second, p.millisecond);
}

/** ISO-8601 week number (weeks start on Monday, week 1 contains January 4). */
export function isoWeek(date: Date, utc: boolean = false): number {
  const { year, month, day } = getParts(date, utc);
  // Work on a UTC calendar date so DST can never affect the result.
  const target = new Date(Date.UTC(2000, month, day));
  target.setUTCFullYear(year, month, day);
  const dayNumber = (target.getUTCDay() + 6) % 7; // Monday = 0
  target.setUTCDate(target.getUTCDate() - dayNumber + 3); // Thursday of this week
  const weekYear = target.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(2000, 0, 4));
  firstThursday.setUTCFullYear(weekYear, 0, 4);
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / MS_PER_WEEK);
}

/** The year the ISO-8601 week of `date` belongs to. */
export function isoWeekYear(date: Date, utc: boolean = false): number {
  const { year, month, day } = getParts(date, utc);
  const target = new Date(Date.UTC(2000, month, day));
  target.setUTCFullYear(year, month, day);
  target.setUTCDate(target.getUTCDate() - ((target.getUTCDay() + 6) % 7) + 3);
  return target.getUTCFullYear();
}

/** Number of ISO weeks (52 or 53) in an ISO week-numbering year. */
export function isoWeeksInYear(year: number): number {
  const dec28 = new Date(Date.UTC(2000, 11, 28));
  dec28.setUTCFullYear(year, 11, 28);
  return isoWeek(dec28, true);
}

/** Day of year, 1-366. */
export function dayOfYear(date: Date, utc: boolean = false): number {
  const parts = getParts(date, utc);
  return dayNumber(parts) - dayNumber({ year: parts.year, month: 0, day: 1 }) + 1;
}

/** Formats a UTC offset in minutes as `+HH:mm` (or `+HHmm` when `separator` is ''). */
export function formatOffset(offsetMinutes: number, separator: string = ':'): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(Math.round(offsetMinutes));
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return `${sign}${String(hours).padStart(2, '0')}${separator}${String(minutes).padStart(2, '0')}`;
}
