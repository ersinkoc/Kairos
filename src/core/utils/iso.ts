import { makeDate, makeValidDate, daysInMonth, isLeapYear, isoWeeksInYear } from './date-utils.js';

/**
 * ISO 8601 (extended format) parser shared by the core and the `parse-iso` plugin.
 *
 * Supported date parts:
 *   - calendar dates  `YYYY-MM-DD`
 *   - week dates      `YYYY-Www` / `YYYY-Www-D`
 *   - ordinal dates   `YYYY-DDD`
 * optionally followed by `T` (or a single space) and a time:
 *   `HH:mm`, `HH:mm:ss`, `HH:mm:ss.f` (1-9 fractional digits, truncated to ms)
 *   and an optional designator `Z`, `±HH`, `±HHmm` or `±HH:mm`.
 *
 * Strings without a designator are local time (or UTC when `assumeUtc` is set);
 * strings with a designator always denote an exact instant.
 */

const ISO_PATTERN =
  /^(\d{4})-(?:(\d{2})-(\d{2})|W(\d{2})(?:-([1-7]))?|(\d{3}))(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?(Z|[+-]\d{2}(?::?\d{2})?)?)?$/i;

/** Quick shape test: does the string start like an ISO 8601 date? */
const ISO_SHAPE = /^\d{4}-(?:\d{2}-\d{2}|W\d{2}|\d{3}(?![\d-]))/i;

export interface ISOParseOptions {
  /** Interpret strings without an offset designator as UTC instead of local time. */
  assumeUtc?: boolean;
}

/**
 * Parses an ISO 8601 string.
 *
 * @returns a `Date` on success, `null` when the string is ISO-shaped but
 *   invalid (e.g. `2024-02-30`, `2024-01-01T25:00`), and `undefined` when the
 *   string does not look like ISO 8601 at all (so callers may try other formats).
 */
export function parseISO8601(
  input: string,
  options: ISOParseOptions = {}
): Date | null | undefined {
  const value = input.trim();
  if (!ISO_SHAPE.test(value)) {
    return undefined;
  }

  const match = ISO_PATTERN.exec(value);
  if (!match) {
    return null;
  }

  const [
    ,
    yearStr,
    monthStr,
    dayStr,
    weekStr,
    weekdayStr,
    ordinalStr,
    hourStr,
    minuteStr,
    secondStr,
    fractionStr,
    designator,
  ] = match;

  const year = Number(yearStr);
  let month: number;
  let day: number;

  if (monthStr !== undefined) {
    month = Number(monthStr) - 1;
    day = Number(dayStr);
    if (month < 0 || month > 11 || day < 1 || day > daysInMonth(year, month)) {
      return null;
    }
  } else if (weekStr !== undefined) {
    const week = Number(weekStr);
    const weekday = weekdayStr !== undefined ? Number(weekdayStr) : 1;
    if (week < 1 || week > isoWeeksInYear(year)) {
      return null;
    }
    // Monday of ISO week 1 is the Monday on or before January 4.
    const jan4 = makeDate(true, year, 0, 4);
    const jan4Weekday = (jan4.getUTCDay() + 6) % 7;
    const target = makeDate(true, year, 0, 4 - jan4Weekday + (week - 1) * 7 + (weekday - 1));
    const targetYear = target.getUTCFullYear();
    month = target.getUTCMonth();
    day = target.getUTCDate();
    return buildDate(
      targetYear,
      month,
      day,
      hourStr,
      minuteStr,
      secondStr,
      fractionStr,
      designator,
      options
    );
  } else {
    const ordinal = Number(ordinalStr);
    if (ordinal < 1 || ordinal > (isLeapYear(year) ? 366 : 365)) {
      return null;
    }
    const target = makeDate(true, year, 0, ordinal);
    month = target.getUTCMonth();
    day = target.getUTCDate();
  }

  return buildDate(
    year,
    month,
    day,
    hourStr,
    minuteStr,
    secondStr,
    fractionStr,
    designator,
    options
  );
}

function buildDate(
  year: number,
  month: number,
  day: number,
  hourStr: string | undefined,
  minuteStr: string | undefined,
  secondStr: string | undefined,
  fractionStr: string | undefined,
  designator: string | undefined,
  options: ISOParseOptions
): Date | null {
  let hour = hourStr !== undefined ? Number(hourStr) : 0;
  const minute = minuteStr !== undefined ? Number(minuteStr) : 0;
  const second = secondStr !== undefined ? Number(secondStr) : 0;
  const millisecond =
    fractionStr !== undefined ? Number(fractionStr.padEnd(3, '0').slice(0, 3)) : 0;

  // ISO 8601 allows 24:00[:00[.000]] to denote the end of a day.
  let endOfDay = false;
  if (hour === 24 && minute === 0 && second === 0 && millisecond === 0) {
    hour = 0;
    endOfDay = true;
  }

  let offsetMinutes: number | undefined;
  if (designator !== undefined) {
    if (designator.toUpperCase() === 'Z') {
      offsetMinutes = 0;
    } else {
      const sign = designator[0] === '-' ? -1 : 1;
      const digits = designator.slice(1).replace(':', '');
      const offsetHours = Number(digits.slice(0, 2));
      const offsetMins = digits.length > 2 ? Number(digits.slice(2, 4)) : 0;
      if (offsetHours > 23 || offsetMins > 59) {
        return null;
      }
      offsetMinutes = sign * (offsetHours * 60 + offsetMins);
    }
  }

  const utc = offsetMinutes !== undefined || options.assumeUtc === true;
  const date = makeValidDate(utc, year, month, day, hour, minute, second, millisecond);
  if (!date) {
    return null;
  }

  if (endOfDay) {
    if (utc) {
      date.setUTCDate(date.getUTCDate() + 1);
    } else {
      date.setDate(date.getDate() + 1);
    }
  }

  if (offsetMinutes) {
    date.setTime(date.getTime() - offsetMinutes * 60000);
  }

  return date;
}
