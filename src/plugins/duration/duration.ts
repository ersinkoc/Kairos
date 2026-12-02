import type { KairosPlugin } from '../../core/types/plugin.js';

/**
 * Object representation of duration components.
 */
export interface DurationObject {
  /** Number of years */
  years?: number;
  /** Number of months */
  months?: number;
  /** Number of weeks */
  weeks?: number;
  /** Number of days */
  days?: number;
  /** Number of hours */
  hours?: number;
  /** Number of minutes */
  minutes?: number;
  /** Number of seconds */
  seconds?: number;
  /** Number of milliseconds */
  milliseconds?: number;
}

// BUG FIX (BUG-L05, BUG-CQ01): Define duration conversion constants
// NOTE: These are approximations for year and month calculations
// - Average year: 365.25 days (accounts for leap years)
// - Average month: 30.44 days (365.25 / 12)
// For exact date arithmetic, use date manipulation methods instead
const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const MS_PER_WEEK = 7 * MS_PER_DAY;
const MS_PER_MONTH_AVG = 30.44 * MS_PER_DAY; // Approximation
const MS_PER_YEAR_AVG = 365.25 * MS_PER_DAY; // Approximation

/**
 * Duration class for representing and manipulating time spans.
 * Supports ISO 8601 duration format parsing and human-readable output.
 *
 * @example
 * ```typescript
 * import kairos from 'kairos';
 * import durationPlugin from 'kairos/plugins/duration';
 *
 * kairos.use(durationPlugin);
 *
 * // Create durations
 * const dur1 = kairos.duration(5000); // 5 seconds
 * const dur2 = kairos.duration('P1Y2M3DT4H5M6S'); // ISO 8601
 * const dur3 = kairos.duration({ hours: 2, minutes: 30 }); // Object
 *
 * // Use with dates
 * const date = kairos('2024-01-01');
 * const later = date.addDuration(dur3);
 * ```
 */
export class Duration {
  private ms: number = 0;
  private _years: number = 0;
  private _months: number = 0;
  private _weeks: number = 0;
  private _days: number = 0;
  private _hours: number = 0;
  private _minutes: number = 0;
  private _seconds: number = 0;
  private _milliseconds: number = 0;

  /**
   * Creates a new Duration instance.
   *
   * @param input - Duration input, can be:
   *   - `number`: Milliseconds
   *   - `string`: ISO 8601 duration (P1Y2M3DT4H5M6S) or simple format ("2 hours")
   *   - `DurationObject`: Object with component properties
   *
   * @example
   * ```typescript
   * new Duration(5000);                      // 5 seconds from milliseconds
   * new Duration('P1Y2M3DT4H5M6S');          // ISO 8601 format
   * new Duration('2 hours');                 // Simple format
   * new Duration({ hours: 2, minutes: 30 }); // Object format
   * ```
   */
  constructor(input: number | DurationObject | string) {
    if (typeof input === 'number') {
      // BUG FIX (BUG-HIGH-002): Validate number input - reject NaN, Infinity, and values exceeding safe integer bounds
      if (!Number.isFinite(input)) {
        throw new Error(
          `Duration value must be a finite number. Received: ${input}. ` +
            'NaN, Infinity, and -Infinity are not valid duration values.'
        );
      }
      // Check for integer overflow - durations exceeding MAX_SAFE_INTEGER may lose precision
      if (Math.abs(input) > Number.MAX_SAFE_INTEGER) {
        throw new Error(
          `Duration value exceeds safe integer bounds. ` +
            `Received: ${input}, Maximum allowed: ±${Number.MAX_SAFE_INTEGER} milliseconds. ` +
            `This represents approximately ${Math.floor(Number.MAX_SAFE_INTEGER / (365.25 * 24 * 60 * 60 * 1000))} years.`
        );
      }
      this.ms = input;
      this._milliseconds = input;
    } else if (typeof input === 'string') {
      const parsed = this.parseStringToObject(input);
      this.setFromObject(parsed);
    } else {
      this.setFromObject(input);
    }
  }

  private setFromObject(obj: DurationObject): void {
    this._years = obj.years || 0;
    this._months = obj.months || 0;
    this._weeks = obj.weeks || 0;
    this._days = obj.days || 0;
    this._hours = obj.hours || 0;
    this._minutes = obj.minutes || 0;
    this._seconds = obj.seconds || 0;
    this._milliseconds = obj.milliseconds || 0;
    this.ms = this.parseObject(obj);
  }

  private parseStringToObject(input: string): DurationObject {
    // ISO 8601 duration: [+-]P[n]Y[n]M[n]W[n]DT[n]H[n]M[n]S. A leading sign (as
    // emitted by toISOString for negative durations) applies to every component,
    // and every component may carry a decimal fraction ("PT1.5H", "P0,5D").
    const isoMatch = input.match(
      /^([+-])?P(?!$)(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?!$)(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/
    );

    if (isoMatch) {
      const [, sign, years, months, weeks, days, hours, minutes, seconds] = isoMatch;
      const factor = sign === '-' ? -1 : 1;
      const value = (part: string | undefined): number =>
        part ? factor * parseFloat(part.replace(',', '.')) : 0;
      return {
        years: value(years),
        months: value(months),
        weeks: value(weeks),
        days: value(days),
        hours: value(hours),
        minutes: value(minutes),
        seconds: value(seconds),
      };
    }

    // Parse simple formats like "2 hours", "30 minutes", "1 day"
    const simpleMatch = input.match(
      /^(\d+(?:\.\d+)?)\s*(years?|months?|weeks?|days?|hours?|minutes?|seconds?|milliseconds?|ms|y|M|w|d|h|m|s)$/i
    );

    if (simpleMatch) {
      const [, amount, unit] = simpleMatch;
      const obj: DurationObject = {};
      const normalizedUnit = this.normalizeUnit(unit!);
      obj[normalizedUnit as keyof DurationObject] = parseFloat(amount!);
      return obj;
    }

    // A plain number is a count of milliseconds.
    if (/^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*$/i.test(input)) {
      return { milliseconds: parseFloat(input) };
    }

    // Anything else used to become 0 ms (or its numeric prefix in ms, e.g. "2h30m" = 2 ms).
    throw new Error(
      `Invalid duration string: "${input}". Expected an ISO 8601 duration (e.g. "PT2H30M", ` +
        '"-P1D"), a simple form such as "2 hours", or a number of milliseconds.'
    );
  }

  private parseObject(obj: DurationObject): number {
    let milliseconds = 0;

    // BUG FIX (BUG-L05, BUG-CQ01): Use named constants instead of magic numbers
    // Improved readability and maintainability
    if (obj.years) milliseconds += obj.years * MS_PER_YEAR_AVG;
    if (obj.months) milliseconds += obj.months * MS_PER_MONTH_AVG;
    if (obj.weeks) milliseconds += obj.weeks * MS_PER_WEEK;
    if (obj.days) milliseconds += obj.days * MS_PER_DAY;
    if (obj.hours) milliseconds += obj.hours * MS_PER_HOUR;
    if (obj.minutes) milliseconds += obj.minutes * MS_PER_MINUTE;
    if (obj.seconds) milliseconds += obj.seconds * MS_PER_SECOND;
    if (obj.milliseconds) milliseconds += obj.milliseconds;

    // Round to avoid floating point precision errors
    const rounded = Math.round(milliseconds);

    // BUG FIX (BUG-HIGH-002): Validate result doesn't exceed safe integer bounds
    if (Math.abs(rounded) > Number.MAX_SAFE_INTEGER) {
      throw new Error(
        `Duration calculation exceeds safe integer bounds. ` +
          `Calculated: ${rounded}, Maximum allowed: ±${Number.MAX_SAFE_INTEGER} milliseconds. ` +
          `Consider using smaller duration values.`
      );
    }

    return rounded;
  }

  private normalizeUnit(unit: string): string {
    if (!unit || typeof unit !== 'string') {
      return 'milliseconds'; // Default to milliseconds for invalid input
    }

    const unitMap: Record<string, string> = {
      y: 'years',
      year: 'years',
      years: 'years',
      M: 'months',
      month: 'months',
      months: 'months',
      w: 'weeks',
      week: 'weeks',
      weeks: 'weeks',
      d: 'days',
      day: 'days',
      days: 'days',
      h: 'hours',
      hour: 'hours',
      hours: 'hours',
      m: 'minutes',
      minute: 'minutes',
      minutes: 'minutes',
      s: 'seconds',
      second: 'seconds',
      seconds: 'seconds',
      ms: 'milliseconds',
      millisecond: 'milliseconds',
      milliseconds: 'milliseconds',
    };
    return unitMap[unit.toLowerCase()] || unit;
  }

  // Getters
  asMilliseconds(): number {
    return this.ms;
  }

  asSeconds(): number {
    return this.ms / 1000;
  }

  asMinutes(): number {
    return this.ms / (1000 * 60);
  }

  asHours(): number {
    return this.ms / (1000 * 60 * 60);
  }

  asDays(): number {
    return this.ms / (1000 * 60 * 60 * 24);
  }

  asWeeks(): number {
    return this.ms / (1000 * 60 * 60 * 24 * 7);
  }

  asMonths(): number {
    return this.ms / (1000 * 60 * 60 * 24 * 30.44);
  }

  asYears(): number {
    return this.ms / (1000 * 60 * 60 * 24 * 365.25);
  }

  // Get individual components (return the originally parsed values)
  get years(): number {
    return this._years;
  }

  get months(): number {
    return this._months;
  }

  get weeks(): number {
    return this._weeks;
  }

  get days(): number {
    return this._days;
  }

  get hours(): number {
    return this._hours;
  }

  get minutes(): number {
    return this._minutes;
  }

  get seconds(): number {
    return this._seconds;
  }

  get milliseconds(): number {
    return this._milliseconds;
  }

  // Arithmetic operations
  add(amount: number | Duration | DurationObject | string): Duration {
    const other = amount instanceof Duration ? amount : new Duration(amount);
    return new Duration(this.ms + other.ms);
  }

  subtract(amount: number | Duration | DurationObject | string): Duration {
    const other = amount instanceof Duration ? amount : new Duration(amount);
    return new Duration(this.ms - other.ms);
  }

  multiply(factor: number): Duration {
    return new Duration(this.ms * factor);
  }

  divide(divisor: number): Duration {
    // Validate divisor to prevent division by zero and invalid operations
    if (divisor === 0) {
      throw new Error('Cannot divide duration by zero');
    }
    if (!Number.isFinite(divisor)) {
      throw new Error(`Divisor must be a finite number. Received: ${divisor}`);
    }
    return new Duration(this.ms / divisor);
  }

  negate(): Duration {
    return new Duration(-this.ms);
  }

  abs(): Duration {
    return new Duration(Math.abs(this.ms));
  }

  // Comparison
  equals(other: Duration): boolean {
    return this.ms === other.ms;
  }

  isGreaterThan(other: Duration): boolean {
    return this.ms > other.ms;
  }

  isLessThan(other: Duration): boolean {
    return this.ms < other.ms;
  }

  isZero(): boolean {
    return this.ms === 0;
  }

  isNegative(): boolean {
    return this.ms < 0;
  }

  isPositive(): boolean {
    return this.ms > 0;
  }

  // Formatting
  toString(): string {
    return this.toISOString();
  }

  toISOString(): string {
    const sign = this.ms < 0 ? '-' : '';

    // Each component takes what is left after the larger ones, so the string
    // parses back to the same length (years and months are the same averages
    // the parser uses: 365.25 and 30.44 days).
    let remaining = Math.abs(this.ms);
    const take = (unitMs: number): number => {
      const count = Math.floor(remaining / unitMs);
      remaining -= count * unitMs;
      return count;
    };
    const years = take(MS_PER_YEAR_AVG);
    const months = take(MS_PER_MONTH_AVG);
    const days = take(MS_PER_DAY);
    const hours = take(MS_PER_HOUR);
    const minutes = take(MS_PER_MINUTE);
    const seconds = take(MS_PER_SECOND);
    const milliseconds = remaining;

    let result = sign + 'P';

    if (years > 0) result += `${years}Y`;
    if (months > 0) result += `${months}M`;
    if (days > 0) result += `${days}D`;

    if (hours > 0 || minutes > 0 || seconds > 0 || milliseconds > 0) {
      result += 'T';
      if (hours > 0) result += `${hours}H`;
      if (minutes > 0) result += `${minutes}M`;
      if (seconds > 0 || milliseconds > 0) {
        // One division of whole milliseconds prints the exact decimal ("3.579");
        // seconds + ms / 1000 added binary noise ("3.5789999999999997").
        const totalSeconds = (seconds * 1000 + milliseconds) / 1000;
        result += `${totalSeconds}S`;
      }
    }

    return result === sign + 'P' ? 'P0D' : result;
  }

  toJSON(): string {
    return this.toISOString();
  }

  // Human readable format
  humanize(largest?: number): string {
    const abs = Math.abs(this.ms);
    const sign = this.ms < 0 ? '-' : '';

    const units = [
      { name: 'year', value: 1000 * 60 * 60 * 24 * 365.25 },
      { name: 'month', value: 1000 * 60 * 60 * 24 * 30.44 },
      { name: 'week', value: 1000 * 60 * 60 * 24 * 7 },
      { name: 'day', value: 1000 * 60 * 60 * 24 },
      { name: 'hour', value: 1000 * 60 * 60 },
      { name: 'minute', value: 1000 * 60 },
      { name: 'second', value: 1000 },
      { name: 'millisecond', value: 1 },
    ];

    const parts: string[] = [];
    let remaining = abs;

    for (const unit of units) {
      if (remaining >= unit.value) {
        const count = Math.floor(remaining / unit.value);
        parts.push(`${count} ${unit.name}${count !== 1 ? 's' : ''}`);
        remaining %= unit.value;

        if (largest && parts.length >= largest) {
          break;
        }
      }
    }

    if (parts.length === 0) {
      return '0 milliseconds';
    }

    const result = parts.join(', ');
    return sign + result;
  }

  // Convert to object
  toObject(): DurationObject {
    return {
      years: this.years,
      months: this.months,
      weeks: this.weeks,
      days: this.days,
      hours: this.hours,
      minutes: this.minutes,
      seconds: this.seconds,
      milliseconds: this.milliseconds,
    };
  }

  // Clone
  clone(): Duration {
    return new Duration(this.ms);
  }
}

export default {
  name: 'duration',
  version: '1.0.0',
  size: 4096,
  install(kairos, _utils) {
    // Add duration methods to instances
    kairos.extend({
      // Get duration from this date to another
      duration(other: any): Duration {
        const otherDate = kairos(other);
        const diff = (otherDate as any).valueOf() - (this as any).valueOf();
        return new Duration(diff);
      },

      // Get duration since this date
      durationSince(): Duration {
        const now = kairos();
        const diff = (now as any).valueOf() - (this as any).valueOf();
        return new Duration(diff);
      },

      // Get duration until this date
      durationUntil(): Duration {
        const now = kairos();
        const diff = (this as any).valueOf() - (now as any).valueOf();
        return new Duration(diff);
      },

      // Add duration to this date
      addDuration(duration: Duration | DurationObject | string): any {
        const dur = duration instanceof Duration ? duration : new Duration(duration);
        return this.add(dur.asMilliseconds(), 'milliseconds');
      },

      // Subtract duration from this date
      subtractDuration(duration: Duration | DurationObject | string): any {
        const dur = duration instanceof Duration ? duration : new Duration(duration);
        return this.subtract(dur.asMilliseconds(), 'milliseconds');
      },
    });

    // Plain humanized fallbacks; the relativeTime plugin's fromNow/toNow
    // ("2 hours ago", withoutSuffix, locales) win whatever the install order.
    kairos.extend(
      {
        // Human readable time ago
        fromNow(): string {
          return this.durationSince().humanize();
        },

        // Human readable time until
        toNow(): string {
          return this.durationUntil().humanize();
        },
      },
      { fallback: true }
    );

    // Add static methods
    kairos.addStatic?.({
      duration(input?: number | Duration | DurationObject | string): Duration {
        return new Duration(input || 0);
      },

      // Create duration from specific values
      durationFromObject(obj: DurationObject): Duration {
        return new Duration(obj);
      },

      // Parse ISO duration string
      parseDuration(str: string): Duration {
        return new Duration(str);
      },

      // Create duration between two dates
      durationBetween(start: any, end: any): Duration {
        const startDate = kairos(start);
        const endDate = kairos(end);
        const diff = endDate.valueOf() - startDate.valueOf();
        return new Duration(diff);
      },
    });
  },
} as KairosPlugin;
