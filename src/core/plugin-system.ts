import type {
  KairosPlugin,
  KairosPluginInput,
  KairosStatic,
  KairosInstance,
  KairosInput,
  KairosConfig,
  ExtensionMethods,
  StaticMethods,
  PluginUtils,
} from './types/plugin.js';
import type { DateLike } from './types/base.js';
import { LRUCache, memoize } from './utils/cache.js';
import { globalPoolManager } from './utils/object-pool.js';
import { globalMemoryMonitor, type MemoryThresholds } from './utils/memory-monitor.js';
import { throwError } from './utils/validators.js';
import { parseISO8601 } from './utils/iso.js';
import {
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MS_PER_SECOND,
  addCalendarDays,
  getParts,
  getWeekday,
  makeDate,
  makeValidDate,
  setYearMonthClamped,
  daysInMonth,
} from './utils/date-utils.js';
import { formatDate } from './format.js';
import { localeManager } from './locale-manager.js';

// Type guards
const isKairosInstance = (obj: unknown): obj is KairosInstance => {
  return obj !== null && typeof obj === 'object' && '_date' in obj && obj._date instanceof Date;
};

const hasToDateMethod = (obj: unknown): obj is { toDate(): Date } => {
  return (
    obj !== null && typeof obj === 'object' && 'toDate' in obj && typeof obj.toDate === 'function'
  );
};

const globalCache = new LRUCache<string, unknown>(1000);

const REGEX_CACHE = {
  european: /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/,
  usFormat: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
} as const;

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

// Shapes the native Date parser accepts but silently rolls over when the day does not exist
// in the month (2024/02/30, Feb 30 2024 and 30 Feb 2024 all become March 1).
const NATIVE_YEAR_FIRST = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/;
const NATIVE_MONTH_FIRST =
  /^(?:([a-z]+)\.?,?\s+)?([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/i;
const NATIVE_DAY_FIRST = /^(?:([a-z]+)\.?,?\s+)?(\d{1,2})\s+([a-z]+)\.?,?\s+(\d{4})(?!\d)/i;

function monthFromName(name: string): number {
  const lower = name.toLowerCase();
  return lower.length >= 3 ? MONTH_NAMES.findIndex((m) => m.startsWith(lower)) : -1;
}

const WEEKDAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function weekdayFromName(name: string | undefined): number {
  const lower = name?.toLowerCase() ?? '';
  return lower.length >= 3 ? WEEKDAY_NAMES.findIndex((d) => d.startsWith(lower)) : -1;
}

/**
 * True when a string for the native parser names a calendar day that does not exist, or a
 * weekday that contradicts its date (the native parser ignores both).
 */
function namesImpossibleDay(input: string): boolean {
  let year: number;
  let month: number;
  let day: number;
  let weekday = -1;
  let match: RegExpExecArray | null;
  if ((match = NATIVE_YEAR_FIRST.exec(input))) {
    [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  } else if ((match = NATIVE_MONTH_FIRST.exec(input)) && monthFromName(match[2]!) >= 0) {
    [year, month, day] = [Number(match[4]), monthFromName(match[2]!), Number(match[3])];
    weekday = weekdayFromName(match[1]);
  } else if ((match = NATIVE_DAY_FIRST.exec(input)) && monthFromName(match[3]!) >= 0) {
    [year, month, day] = [Number(match[4]), monthFromName(match[3]!), Number(match[2])];
    weekday = weekdayFromName(match[1]);
  } else {
    return false;
  }
  if (month < 0 || month > 11 || day < 1 || day > daysInMonth(year, month)) {
    return true;
  }
  // The weekday belongs to the calendar date as written, so compute it without any zone.
  return weekday >= 0 && weekday !== makeDate(true, year, month, day).getUTCDay();
}

// Cache of successfully parsed local-time strings (timestamps only, never shared Date objects).
const parseCache = new LRUCache<string, number>(5000);

const UNIT_ALIASES: Record<string, NormalizedUnit> = {
  y: 'year',
  year: 'year',
  years: 'year',
  Q: 'quarter',
  quarter: 'quarter',
  quarters: 'quarter',
  M: 'month',
  month: 'month',
  months: 'month',
  w: 'week',
  week: 'week',
  weeks: 'week',
  isoWeek: 'isoWeek',
  isoWeeks: 'isoWeek',
  W: 'isoWeek',
  d: 'day',
  day: 'day',
  days: 'day',
  date: 'day',
  dates: 'day',
  D: 'day',
  h: 'hour',
  hour: 'hour',
  hours: 'hour',
  m: 'minute',
  minute: 'minute',
  minutes: 'minute',
  s: 'second',
  second: 'second',
  seconds: 'second',
  ms: 'millisecond',
  millisecond: 'millisecond',
  milliseconds: 'millisecond',
};

type NormalizedUnit =
  | 'year'
  | 'quarter'
  | 'month'
  | 'week'
  | 'isoWeek'
  | 'day'
  | 'hour'
  | 'minute'
  | 'second'
  | 'millisecond';

const FIXED_UNIT_MS: Partial<Record<NormalizedUnit, number>> = {
  hour: MS_PER_HOUR,
  minute: MS_PER_MINUTE,
  second: MS_PER_SECOND,
  millisecond: 1,
};

function normalizeUnit(unit: string): NormalizedUnit {
  // Own keys only: names such as `toString` or `constructor` must not resolve through Object.prototype.
  const normalized =
    typeof unit === 'string' && Object.prototype.hasOwnProperty.call(UNIT_ALIASES, unit)
      ? UNIT_ALIASES[unit]
      : undefined;
  if (!normalized) {
    throwError(`Unknown unit: ${String(unit)}`, 'INVALID_UNIT');
  }
  return normalized;
}

// moment.js compatible month difference (fractional), see diff().
function monthDiff(a: KairosCore, b: KairosCore): number {
  const pa = getParts(a.toDate(), a._isUTC);
  const pb = getParts(b.toDate(), a._isUTC);
  if (pa.day < pb.day) {
    return -monthDiff(b, a);
  }
  const wholeMonthDiff = (pb.year - pa.year) * 12 + (pb.month - pa.month);
  const anchor = a.add(wholeMonthDiff, 'month').valueOf();
  let adjust: number;
  if (b.valueOf() - anchor < 0) {
    const anchor2 = a.add(wholeMonthDiff - 1, 'month').valueOf();
    adjust = (b.valueOf() - anchor) / (anchor - anchor2);
  } else {
    const anchor2 = a.add(wholeMonthDiff + 1, 'month').valueOf();
    adjust = (b.valueOf() - anchor) / (anchor2 - anchor);
  }
  return -(wholeMonthDiff + adjust) || 0;
}

const absFloor = (n: number): number => (n < 0 ? Math.ceil(n) || 0 : Math.floor(n));

/**
 * Core Kairos class providing immutable date manipulation methods.
 * All methods return new instances rather than modifying the current instance.
 *
 * @example
 * ```typescript
 * import kairos from '@oxog/kairos';
 *
 * const date = kairos('2024-01-15');
 * const nextWeek = date.add(1, 'week');
 * const formatted = date.format('YYYY-MM-DD HH:mm:ss');
 * ```
 */
export class KairosCore {
  private _date: Date;
  /** True when the instance is in UTC mode (getters, setters and format use UTC). */
  _isUTC: boolean = false;

  private static config: KairosConfig = {
    locale: 'en',
    strict: false,
    suppressDeprecationWarnings: false,
  };

  // Memory management
  private static _memoryMonitorEnabled = false;
  private static _objectPoolEnabled = true;

  static enableMemoryMonitoring(thresholds?: MemoryThresholds): void {
    if (!this._memoryMonitorEnabled) {
      if (thresholds) {
        globalMemoryMonitor.updateThresholds(thresholds);
      }

      globalMemoryMonitor.start();
      this._memoryMonitorEnabled = true;

      globalMemoryMonitor.on('emergency', (alert) => {
        console.error(`Kairos memory emergency: ${alert.message}`);
        globalMemoryMonitor.forceGC();
      });

      globalMemoryMonitor.on('critical', (alert) => {
        console.warn(`Kairos memory critical: ${alert.message}`);
      });

      globalMemoryMonitor.on('memory-leak-detected', (info) => {
        console.error(
          `Kairos memory leak detected: growth ratio ${(info.growthRatio * 100).toFixed(1)}%`
        );
      });
    }
  }

  static disableMemoryMonitoring(): void {
    if (this._memoryMonitorEnabled) {
      globalMemoryMonitor.stop();
      globalMemoryMonitor.removeAllListeners('emergency');
      globalMemoryMonitor.removeAllListeners('critical');
      globalMemoryMonitor.removeAllListeners('memory-leak-detected');
      this._memoryMonitorEnabled = false;
    }
  }

  static isMemoryMonitoringEnabled(): boolean {
    return this._memoryMonitorEnabled;
  }

  static enableObjectPooling(): void {
    this._objectPoolEnabled = true;
    globalPoolManager.preWarmAll({
      date: 20,
      array: 10,
      map: 5,
      set: 5,
    });
  }

  static disableObjectPooling(): void {
    this._objectPoolEnabled = false;
    globalPoolManager.clearAll();
  }

  static isObjectPoolingEnabled(): boolean {
    return this._objectPoolEnabled;
  }

  static getMemoryStats() {
    return globalMemoryMonitor.getStats();
  }

  static getObjectPoolStats() {
    return globalPoolManager.getAllStats();
  }

  /**
   * Enables or disables strict parsing: in strict mode unparseable strings
   * throw an `INVALID_DATE` error instead of producing an invalid instance.
   */
  static setStrict(strict: boolean): void {
    this.config.strict = strict;
  }

  static isStrict(): boolean {
    return this.config.strict === true;
  }

  /**
   * Creates a new Kairos instance.
   *
   * @param input - The input to parse into a date. Can be:
   *   - (no argument): current date/time
   *   - `Date`: copy of the Date
   *   - `number`: timestamp in milliseconds since the Unix epoch
   *   - `string`: ISO 8601 (calendar, week or ordinal dates, optional time and offset),
   *     `DD.MM.YYYY`, `MM/DD/YYYY`, or anything the native `Date` parser accepts
   *   - `number[]`: `[year, monthIndex (0-11), day, hour, minute, second, ms]`
   *   - `{ year, month (1-12), day, hour, minute, second, millisecond }`
   *   - `KairosInstance` (or any object with `toDate()`)
   *   - `null` or explicit `undefined`: invalid date
   */
  constructor(input?: KairosInput | typeof NO_ARG, utc: boolean = false) {
    if (utc) {
      this._isUTC = true;
    } else if (input instanceof KairosCore && input._isUTC) {
      this._isUTC = true;
    }
    this._date = this.parseInput(input, this._isUTC);
  }

  private parseInput(input: KairosInput | typeof NO_ARG | undefined, utc: boolean): Date {
    if (input === NO_ARG) {
      return new Date();
    }

    if (input === null || input === undefined) {
      return new Date(NaN);
    }

    if (input instanceof Date) {
      return new Date(input.getTime());
    }

    if (typeof input === 'number') {
      return new Date(Number.isFinite(input) ? input : NaN);
    }

    if (typeof input === 'string') {
      return this.parseString(input, utc);
    }

    if (Array.isArray(input)) {
      return this.parseArray(input, utc);
    }

    if (typeof input === 'object') {
      if (isKairosInstance(input)) {
        return new Date(input._date.getTime());
      }

      if (hasToDateMethod(input)) {
        const value = input.toDate();
        return value instanceof Date ? new Date(value.getTime()) : new Date(NaN);
      }

      const like = input as DateLike & { date?: unknown };
      if (like.date instanceof Date) {
        return new Date(like.date.getTime());
      }

      if (
        like.year !== undefined ||
        like.month !== undefined ||
        like.day !== undefined ||
        typeof like.date === 'number'
      ) {
        return this.parseObject(like, utc);
      }
    }

    return new Date(NaN);
  }

  private parseString(raw: string, utc: boolean): Date {
    const input = raw.trim();
    const cacheKey = (utc ? 'u:' : 'l:') + input;
    const cached = parseCache.get(cacheKey);
    if (cached !== undefined) {
      return new Date(cached);
    }

    let result: Date | null | undefined;

    if (input.length === 0 || input.toLowerCase() === 'invalid') {
      result = null;
    } else {
      result = parseISO8601(input, { assumeUtc: utc });

      if (result === undefined) {
        const eu = REGEX_CACHE.european.exec(input);
        const us = eu ? null : REGEX_CACHE.usFormat.exec(input);
        if (eu) {
          result = makeValidDate(utc, Number(eu[3]), Number(eu[2]) - 1, Number(eu[1]));
        } else if (us) {
          result = makeValidDate(utc, Number(us[3]), Number(us[1]) - 1, Number(us[2]));
        } else if (!namesImpossibleDay(input)) {
          const native = new Date(input);
          result = isNaN(native.getTime()) ? null : native;
        }
      }
    }

    if (!result) {
      if (KairosCore.config.strict) {
        throwError(`Invalid date string: ${raw}`, 'INVALID_DATE');
      }
      return new Date(NaN);
    }

    parseCache.set(cacheKey, result.getTime());
    return result;
  }

  private parseArray(values: unknown[], utc: boolean): Date {
    if (
      values.length === 0 ||
      values.length > 7 ||
      !values.every((v) => typeof v === 'number' && Number.isInteger(v))
    ) {
      return new Date(NaN);
    }
    const [year, month = 0, day = 1, hour = 0, minute = 0, second = 0, ms = 0] = values as number[];
    // values.length >= 1, checked above
    return makeValidDate(utc, year!, month, day, hour, minute, second, ms) ?? new Date(NaN);
  }

  private parseObject(like: DateLike & { date?: unknown }, utc: boolean): Date {
    const now = new Date();
    const fields = {
      year: like.year ?? (utc ? now.getUTCFullYear() : now.getFullYear()),
      month: like.month ?? 1,
      day: like.day ?? (typeof like.date === 'number' ? like.date : 1),
      hour: like.hour ?? 0,
      minute: like.minute ?? 0,
      second: like.second ?? 0,
      millisecond: like.millisecond ?? 0,
    };
    if (!Object.values(fields).every((v) => typeof v === 'number')) {
      return new Date(NaN);
    }
    return (
      makeValidDate(
        utc,
        fields.year,
        fields.month - 1,
        fields.day,
        fields.hour,
        fields.minute,
        fields.second,
        fields.millisecond
      ) ?? new Date(NaN)
    );
  }

  /** Timestamp in milliseconds since the Unix epoch (NaN for invalid instances). */
  valueOf(): number {
    return this._date.getTime();
  }

  toString(): string {
    return this._date.toString();
  }

  /**
   * ISO 8601 string in UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`).
   * Throws a RangeError for invalid instances, like `Date#toISOString`.
   */
  toISOString(): string {
    return this._date.toISOString();
  }

  /** JSON representation: the ISO string, or `null` for invalid instances. */
  toJSON(): string | null {
    return this.isValid() ? this._date.toISOString() : null;
  }

  /** UTC offset in minutes (0 for UTC-mode instances). */
  offset(): number {
    if (this._isUTC) {
      return 0;
    }
    return -this._date.getTimezoneOffset();
  }

  /** A new native Date with the same timestamp. */
  toDate(): Date {
    return new Date(this._date.getTime());
  }

  /** A new instance with the same timestamp and mode. */
  clone(): KairosInstance {
    const instance = new KairosCore(this._date);
    instance._isUTC = this._isUTC;
    return instance as KairosInstance;
  }

  private get parts() {
    return getParts(this._date, this._isUTC);
  }

  private withParts(
    update: Partial<ReturnType<typeof getParts>>,
    clampDay = false
  ): KairosInstance {
    const clone = this.clone() as unknown as KairosCore;
    if (!this.isValid()) {
      return clone as KairosInstance;
    }
    const merged = { ...this.parts, ...update };
    if (clampDay && update.day === undefined) {
      const year = merged.year + Math.floor(merged.month / 12);
      const month = ((merged.month % 12) + 12) % 12;
      merged.day = Math.min(merged.day, daysInMonth(year, month));
    }
    const values = Object.values(merged);
    if (!values.every((v) => Number.isFinite(v))) {
      clone._date = new Date(NaN);
      return clone as KairosInstance;
    }
    clone._date = makeDate(
      this._isUTC,
      merged.year,
      merged.month,
      merged.day,
      merged.hour,
      merged.minute,
      merged.second,
      merged.millisecond
    );
    return clone as KairosInstance;
  }

  /** Gets the year, or returns a copy with the year set (Feb 29 clamps to Feb 28). */
  year(value?: number): number | KairosInstance {
    if (value === undefined) {
      return this.parts.year;
    }
    return this.withParts({ year: value }, true);
  }

  /** Gets the month (1-12), or returns a copy with the month set (day clamps to month end). */
  month(value?: number): number | KairosInstance {
    if (value === undefined) {
      return this.parts.month + 1;
    }
    return this.withParts({ month: value - 1 }, true);
  }

  /** Gets the day of month, or returns a copy with it set (overflow rolls into next month). */
  date(value?: number): number | KairosInstance {
    if (value === undefined) {
      return this.parts.day;
    }
    return this.withParts({ day: value });
  }

  /** Day of the week (0 = Sunday ... 6 = Saturday). */
  day(): number {
    return getWeekday(this._date, this._isUTC);
  }

  hour(value?: number): number | KairosInstance {
    if (value === undefined) {
      return this.parts.hour;
    }
    return this.withParts({ hour: value });
  }

  minute(value?: number): number | KairosInstance {
    if (value === undefined) {
      return this.parts.minute;
    }
    return this.withParts({ minute: value });
  }

  second(value?: number): number | KairosInstance {
    if (value === undefined) {
      return this.parts.second;
    }
    return this.withParts({ second: value });
  }

  millisecond(value?: number): number | KairosInstance {
    if (value === undefined) {
      return this.parts.millisecond;
    }
    return this.withParts({ millisecond: value });
  }

  /**
   * Adds an amount of time.
   *
   * - years/quarters/months are calendar units: the day of month is clamped
   *   (Jan 31 + 1 month = Feb 29 in a leap year) and fractional amounts are rounded.
   * - weeks/days are calendar units too: the wall-clock time is kept across DST
   *   changes. Fractional days add the remainder as elapsed time.
   * - hours/minutes/seconds/milliseconds are exact elapsed time, so DST
   *   transitions never add or drop an hour.
   *
   * Non-finite amounts produce an invalid instance; unknown units throw.
   */
  add(amount: number, unit: string): KairosInstance {
    const normalizedUnit = normalizeUnit(unit);
    const clone = this.clone() as unknown as KairosCore;
    if (!this.isValid()) {
      return clone as KairosInstance;
    }
    if (typeof amount !== 'number' || !Number.isFinite(amount)) {
      clone._date = new Date(NaN);
      return clone as KairosInstance;
    }

    const date = clone._date;
    const utc = this._isUTC;

    switch (normalizedUnit) {
      case 'year':
      case 'quarter':
      case 'month': {
        // Round half away from zero so that subtract(x) mirrors add(x).
        const rounded = amount < 0 ? -Math.round(-amount) : Math.round(amount);
        const months =
          rounded * (normalizedUnit === 'year' ? 12 : normalizedUnit === 'quarter' ? 3 : 1);
        const parts = getParts(date, utc);
        setYearMonthClamped(date, utc, parts.year, parts.month + months);
        break;
      }
      case 'week':
      case 'isoWeek':
      case 'day': {
        const days = normalizedUnit === 'day' ? amount : amount * 7;
        const wholeDays = Math.trunc(days);
        addCalendarDays(date, utc, wholeDays);
        const remainder = days - wholeDays;
        if (remainder !== 0) {
          date.setTime(date.getTime() + Math.round(remainder * MS_PER_DAY));
        }
        break;
      }
      default:
        date.setTime(date.getTime() + Math.round(amount * FIXED_UNIT_MS[normalizedUnit]!));
    }

    return clone as KairosInstance;
  }

  /** Subtracts an amount of time (see `add`). */
  subtract(amount: number, unit: string): KairosInstance {
    return this.add(-amount, unit);
  }

  /**
   * Start of a unit: year, quarter, month, week (Sunday), isoWeek (Monday),
   * day, hour, minute or second. Unknown units throw.
   */
  startOf(unit: string): KairosInstance {
    const normalizedUnit = normalizeUnit(unit);
    if (!this.isValid()) {
      return this.clone();
    }
    const p = this.parts;
    switch (normalizedUnit) {
      case 'year':
        return this.atParts(p.year, 0, 1, 0, 0, 0, 0);
      case 'quarter':
        return this.atParts(p.year, p.month - (p.month % 3), 1, 0, 0, 0, 0);
      case 'month':
        return this.atParts(p.year, p.month, 1, 0, 0, 0, 0);
      case 'week':
        return this.atParts(p.year, p.month, p.day - this.day(), 0, 0, 0, 0);
      case 'isoWeek':
        return this.atParts(p.year, p.month, p.day - ((this.day() + 6) % 7), 0, 0, 0, 0);
      case 'day':
        return this.atParts(p.year, p.month, p.day, 0, 0, 0, 0);
      // Sub-day units subtract elapsed time so the result stays inside the same
      // occurrence of an hour that repeats when clocks fall back.
      case 'hour':
        return this.minusMs(p.minute * MS_PER_MINUTE + p.second * MS_PER_SECOND + p.millisecond);
      case 'minute':
        return this.minusMs(p.second * MS_PER_SECOND + p.millisecond);
      case 'second':
        return this.minusMs(p.millisecond);
      default:
        return this.clone();
    }
  }

  private minusMs(ms: number): KairosInstance {
    const clone = this.clone() as unknown as KairosCore;
    clone._date = new Date(this._date.getTime() - ms);
    return clone as KairosInstance;
  }

  /** End of a unit (the last millisecond of it); see `startOf`. */
  endOf(unit: string): KairosInstance {
    const normalizedUnit = normalizeUnit(unit);
    if (!this.isValid() || normalizedUnit === 'millisecond') {
      return this.clone();
    }
    const step: Record<string, [number, string]> = {
      year: [1, 'year'],
      quarter: [3, 'month'],
      month: [1, 'month'],
      week: [1, 'week'],
      isoWeek: [1, 'week'],
      day: [1, 'day'],
      hour: [1, 'hour'],
      minute: [1, 'minute'],
      second: [1, 'second'],
    };
    const [amount, addUnit] = step[normalizedUnit]!;
    const start = this.startOf(normalizedUnit) as unknown as KairosCore;
    let next: KairosCore;
    if (normalizedUnit === 'hour' || normalizedUnit === 'minute' || normalizedUnit === 'second') {
      next = start.add(amount, addUnit) as unknown as KairosCore;
    } else {
      // Calendar units: compute the next start from calendar components so that
      // DST changes inside the unit do not shift the boundary.
      const p = start.parts;
      const nextParts =
        addUnit === 'year'
          ? [p.year + 1, 0, 1]
          : addUnit === 'month'
            ? [p.year, p.month + amount, 1]
            : addUnit === 'week'
              ? [p.year, p.month, p.day + 7]
              : [p.year, p.month, p.day + 1];
      next = start.atParts(nextParts[0]!, nextParts[1]!, nextParts[2]!, 0, 0, 0, 0) as any;
    }
    const clone = this.clone() as unknown as KairosCore;
    clone._date = new Date(next.valueOf() - 1);
    return clone as KairosInstance;
  }

  private atParts(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    millisecond: number
  ): KairosInstance {
    const clone = this.clone() as unknown as KairosCore;
    clone._date = makeDate(this._isUTC, year, month, day, hour, minute, second, millisecond);
    return clone as KairosInstance;
  }

  /** True unless the instance holds an Invalid Date. */
  isValid(): boolean {
    return !isNaN(this._date.getTime());
  }

  private toComparable(other: KairosInput): KairosCore {
    if (other instanceof KairosCore) {
      return other;
    }
    return new KairosCore(other === undefined ? NO_ARG : other, this._isUTC);
  }

  /**
   * True if this date is before `other`. With a unit, compares at that
   * granularity (e.g. `isBefore(x, 'day')` is true only for an earlier day).
   */
  isBefore(other: KairosInput, unit?: string): boolean {
    const that = this.toComparable(other);
    if (!this.isValid() || !that.isValid()) return false;
    if (!unit || normalizeUnit(unit) === 'millisecond') {
      return this.valueOf() < that.valueOf();
    }
    return this.endOf(unit).valueOf() < that.valueOf();
  }

  /** True if this date is after `other` (optionally at a unit granularity). */
  isAfter(other: KairosInput, unit?: string): boolean {
    const that = this.toComparable(other);
    if (!this.isValid() || !that.isValid()) return false;
    if (!unit || normalizeUnit(unit) === 'millisecond') {
      return this.valueOf() > that.valueOf();
    }
    return that.valueOf() < this.startOf(unit).valueOf();
  }

  /** True if both dates are equal (optionally: fall in the same unit, e.g. 'month'). */
  isSame(other: KairosInput, unit?: string): boolean {
    const that = this.toComparable(other);
    if (!this.isValid() || !that.isValid()) return false;
    if (!unit || normalizeUnit(unit) === 'millisecond') {
      return this.valueOf() === that.valueOf();
    }
    const value = that.valueOf();
    return this.startOf(unit).valueOf() <= value && value <= this.endOf(unit).valueOf();
  }

  isSameOrBefore(other: KairosInput, unit?: string): boolean {
    return this.isSame(other, unit) || this.isBefore(other, unit);
  }

  isSameOrAfter(other: KairosInput, unit?: string): boolean {
    return this.isSame(other, unit) || this.isAfter(other, unit);
  }

  /**
   * True if this date lies between `start` and `end`. `inclusivity` is one of
   * '()' (default, exclusive), '[]', '[)' or '(]'.
   */
  isBetween(
    start: KairosInput,
    end: KairosInput,
    unit?: string | null,
    inclusivity: '()' | '[]' | '[)' | '(]' = '()'
  ): boolean {
    const from = this.toComparable(start);
    const to = this.toComparable(end);
    if (!this.isValid() || !from.isValid() || !to.isValid()) return false;
    const u = unit || undefined;
    const f = from as unknown as KairosInstance;
    const t = to as unknown as KairosInstance;
    const afterStart = inclusivity[0] === '(' ? this.isAfter(f, u) : !this.isBefore(f, u);
    const beforeEnd = inclusivity[1] === ')' ? this.isBefore(t, u) : !this.isAfter(t, u);
    return afterStart && beforeEnd;
  }

  /**
   * Difference `this - other` in the given unit (default milliseconds).
   * Results are truncated toward zero unless `asFloat` is true. Month, quarter
   * and year differences are calendar-aware (Jan 31 -> Feb 29 is one month);
   * day and week differences ignore DST offset changes. Returns NaN if either
   * date is invalid.
   */
  diff(other: KairosInput, unit: string = 'millisecond', asFloat: boolean = false): number {
    const that = this.toComparable(other);
    if (!this.isValid() || !that.isValid()) {
      return NaN;
    }
    const normalizedUnit = normalizeUnit(unit);
    let output: number;
    switch (normalizedUnit) {
      case 'year':
        output = monthDiff(this, that) / 12;
        break;
      case 'quarter':
        output = monthDiff(this, that) / 3;
        break;
      case 'month':
        output = monthDiff(this, that);
        break;
      case 'week':
      case 'isoWeek':
      case 'day': {
        const zoneDelta = (that.offset() - this.offset()) * MS_PER_MINUTE;
        const days = (this.valueOf() - that.valueOf() - zoneDelta) / MS_PER_DAY;
        output = normalizedUnit === 'day' ? days : days / 7;
        break;
      }
      default:
        output = (this.valueOf() - that.valueOf()) / FIXED_UNIT_MS[normalizedUnit]!;
    }
    return asFloat ? output : absFloor(output);
  }

  /**
   * Formats the date. Supports the moment.js token set (YYYY, YY, M, MM, MMM,
   * MMMM, D, DD, Do, d, dd, ddd, dddd, H, HH, h, hh, m, mm, s, ss, SSS, A, a,
   * Z, ZZ, X, x, Q, W, DDD, DDDD, LT, LTS, L, LL, LLL, LLLL); text inside
   * `[brackets]` is copied literally. Month and weekday names come from the
   * current locale (English when no locale plugin is installed).
   * Invalid instances format as 'Invalid Date'.
   */
  format(template: string = 'YYYY-MM-DD'): string {
    return formatDate(this._date, template, { utc: this._isUTC });
  }

  /** @deprecated kept for plugins that relied on it; use the exported unit aliases instead. */
  protected normalizeUnit(unit: string): string {
    return normalizeUnit(unit);
  }
}

/** Property names that must never be installed through `extend`/`addStatic`. */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Options for `kairos.extend(methods, options)`. */
export interface ExtendOptions {
  /**
   * Default implementations: they are not installed over a method that core or
   * another plugin already defines, and a later plugin replaces them silently.
   */
  fallback?: boolean;
}

/** Node's `process`, typed here because the library builds without Node types. */
declare const process: { env: Record<string, string | undefined> };

/**
 * Warnings are for development: on unless NODE_ENV is 'production'.
 *
 * `process.env.NODE_ENV` is written out literally so bundlers (webpack
 * DefinePlugin, Vite, esbuild `define`, Rollup replace) substitute it in browser
 * builds. Without a substitution there is no `process` in a browser and the
 * access throws: that stays silent, as before (e.g. the CDN bundles).
 */
function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/**
 * Plugin system for extending Kairos functionality.
 * Manages plugin installation, dependency resolution, and method extension.
 */
export class PluginSystem {
  static plugins = new Map<string, KairosPlugin>();
  private static installedPlugins = new Set<string>();
  private static extensionMethods: ExtensionMethods = {};
  private static staticMethods: StaticMethods = {};
  /** Name of the plugin whose install() is running (undefined for direct extend calls). */
  private static installing: string | undefined;
  /** Who defined each extension method, and whether it is only a fallback. */
  private static methodOwners = new Map<
    string,
    { plugin: string | undefined; fallback: boolean }
  >();
  private static warnedCollisions = new Set<string>();

  /**
   * Installs one or more plugins. Accepts plugin objects or module namespace
   * objects whose `default` export is a plugin (what `require()` returns for
   * the ESM build), so `kairos.use(require('@oxog/kairos/plugins/...'))` works.
   */
  static use(plugin: KairosPluginInput | KairosPluginInput[]): KairosStatic {
    const plugins = Array.isArray(plugin) ? plugin : [plugin];

    for (const p of plugins) {
      this.installPlugin(PluginSystem.unwrap(p));
    }

    return kairos as KairosStatic;
  }

  private static unwrap(candidate: unknown): KairosPlugin {
    let plugin = candidate as any;
    if (
      plugin &&
      typeof plugin.install !== 'function' &&
      plugin.default &&
      typeof plugin.default.install === 'function'
    ) {
      plugin = plugin.default;
    }
    if (!plugin || typeof plugin.install !== 'function' || typeof plugin.name !== 'string') {
      throwError(
        'Invalid plugin: expected an object with a string "name" and an "install" function',
        'INVALID_PLUGIN'
      );
    }
    return plugin as KairosPlugin;
  }

  private static installPlugin(plugin: KairosPlugin): void {
    if (this.installedPlugins.has(plugin.name)) {
      return;
    }

    if (plugin.dependencies) {
      for (const dep of plugin.dependencies) {
        if (!this.installedPlugins.has(dep)) {
          throwError(
            `Plugin ${plugin.name} depends on ${dep} which is not installed`,
            'MISSING_DEPENDENCY'
          );
        }
      }
    }

    const utils: PluginUtils = {
      cache: globalCache as any,
      memoize,
      validateInput: (input: any, type: string) => {
        switch (type) {
          case 'date':
            return input instanceof Date && !isNaN(input.getTime());
          case 'number':
            return typeof input === 'number' && !isNaN(input);
          case 'string':
            return typeof input === 'string';
          default:
            return false;
        }
      },
      throwError,
    };

    const previous = this.installing;
    this.installing = plugin.name;
    try {
      plugin.install(kairos as KairosStatic, utils);
    } finally {
      this.installing = previous;
    }

    // Only mark as installed once install() succeeded, so a failed install can be retried.
    this.plugins.set(plugin.name, plugin);
    this.installedPlugins.add(plugin.name);
  }

  /**
   * Adds instance methods. When two plugins define the same method, the plugin
   * installed last wins (as before) and, outside production, a warning naming
   * both plugins is logged once. Methods added with `{ fallback: true }` never
   * replace an existing method and are replaced without a warning.
   */
  static extend(methods: ExtensionMethods, options: ExtendOptions = {}): void {
    const fallback = options.fallback === true;
    for (const [name, method] of Object.entries(methods)) {
      if (FORBIDDEN_KEYS.has(name)) continue;
      const owner = this.methodOwners.get(name);
      const existing = (KairosCore.prototype as any)[name] as unknown;
      if (existing !== undefined && existing !== method) {
        if (fallback && !owner?.fallback) continue;
        if (owner && !owner.fallback && this.installing && owner.plugin !== this.installing) {
          this.warnCollision(name, owner.plugin, this.installing);
        }
      }
      this.extensionMethods[name] = method;
      (KairosCore.prototype as any)[name] = method;
      this.methodOwners.set(name, { plugin: this.installing, fallback });
    }
  }

  private static warnCollision(name: string, previous: string | undefined, next: string): void {
    const key = `${name}\u0000${previous ?? ''}\u0000${next}`;
    if (this.warnedCollisions.has(key) || !isDevelopment()) return;
    this.warnedCollisions.add(key);
    const by = previous === undefined ? 'kairos.extend()' : `plugin "${previous}"`;
    console.warn(
      `Kairos: plugin "${next}" replaces the instance method ${name}() defined by ${by}; ` +
        'the plugin installed last wins.'
    );
  }

  static addStatic(methods: StaticMethods): void {
    for (const [name, method] of Object.entries(methods)) {
      if (FORBIDDEN_KEYS.has(name)) continue;
      this.staticMethods[name] = method;
      (kairos as any)[name] = method;
    }
  }

  static getPlugin(name: string): KairosPlugin | undefined {
    return this.plugins.get(name);
  }

  static isInstalled(name: string): boolean {
    return this.installedPlugins.has(name);
  }

  static getInstalledPlugins(): string[] {
    return Array.from(this.installedPlugins);
  }
}

// Internal sentinel value to distinguish "no argument" from "explicit undefined"
const NO_ARG = Symbol('NO_ARG');

/**
 * Main Kairos function for creating date instances.
 *
 * @example
 * ```typescript
 * const now = kairos();
 * const specific = kairos('2024-01-15');
 * const fromDate = kairos(new Date());
 * const fromTimestamp = kairos(1640995200000);
 * ```
 */
function kairos(input?: KairosInput): KairosInstance {
  if (arguments.length === 0) {
    return new KairosCore(NO_ARG) as KairosInstance;
  }
  return new KairosCore(input) as KairosInstance;
}

(kairos as any).use = PluginSystem.use.bind(PluginSystem);
(kairos as any).extend = PluginSystem.extend.bind(PluginSystem);
(kairos as any).addStatic = PluginSystem.addStatic.bind(PluginSystem);
(kairos as any).plugins = PluginSystem.plugins;

/**
 * Creates an instance in UTC mode: strings without an offset and
 * array/object inputs are read as UTC, and getters/setters/format use UTC.
 */
(kairos as any).utc = function (input?: KairosInput) {
  if (arguments.length === 0) {
    return new KairosCore(NO_ARG, true);
  }
  return new KairosCore(input, true);
};

/** Creates an instance from a Unix timestamp in seconds (number or numeric string). */
(kairos as any).unix = (timestamp: number | string) => {
  const seconds =
    typeof timestamp === 'number'
      ? timestamp
      : typeof timestamp === 'string' && /^-?\d+(\.\d+)?$/.test(timestamp.trim())
        ? Number(timestamp)
        : NaN;
  return new KairosCore(seconds * 1000);
};

/** True if the value is a Kairos instance. */
(kairos as any).isKairos = (value: unknown): boolean => value instanceof KairosCore;

/**
 * Gets the current locale code, or switches to a registered locale
 * (returns `kairos` for chaining; throws for unknown locales).
 */
(kairos as any).locale = function (name?: string): any {
  if (name === undefined) {
    return localeManager.getCurrentLocale();
  }
  if (localeManager.setLocale(name)) {
    (kairos as any).currentLocale = name;
    return kairos;
  }
  throwError(`Locale '${name}' not found`, 'INVALID_LOCALE');
};

/** Alias of `kairos.locale(name)`. */
(kairos as any).setLocale = (name: string): any => (kairos as any).locale(name);

/** Codes of all registered locales. */
(kairos as any).getAvailableLocales = (): string[] => localeManager.getAvailableLocales();

/** Enables/disables strict parsing (unparseable strings throw instead of becoming invalid). */
(kairos as any).strict = (enabled?: boolean): boolean => {
  if (enabled !== undefined) {
    KairosCore.setStrict(enabled);
  }
  return KairosCore.isStrict();
};

export default kairos as KairosStatic;
