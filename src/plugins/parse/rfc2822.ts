import type { KairosPlugin } from '../../core/types/plugin.js';

export class RFC2822Parser {
  // RFC 2822 regex pattern
  static readonly RFC2822_REGEX =
    /^(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s)?(\d{1,2})\s(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s(\d{2,4})\s(\d{2}):(\d{2})(?::(\d{2}))?\s(?:(UT|GMT|[ECMP][SD]T|[A-Z])|([+-]\d{4}))$/;

  private static readonly MONTHS: Record<string, number> = {
    Jan: 0,
    Feb: 1,
    Mar: 2,
    Apr: 3,
    May: 4,
    Jun: 5,
    Jul: 6,
    Aug: 7,
    Sep: 8,
    Oct: 9,
    Nov: 10,
    Dec: 11,
  };

  private static readonly WEEKDAYS: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  private static readonly TIMEZONE_OFFSETS: Record<string, number> = {
    UT: 0,
    GMT: 0,
    EST: -5,
    EDT: -4,
    CST: -6,
    CDT: -5,
    MST: -7,
    MDT: -6,
    PST: -8,
    PDT: -7,
    // Military zones: RFC 822 defined them with the wrong sign, so RFC 5322 4.3 says to
    // read every one of them as -0000 (UTC, no zone information).
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    E: 0,
    F: 0,
    G: 0,
    H: 0,
    I: 0,
    K: 0,
    L: 0,
    M: 0,
    N: 0,
    O: 0,
    P: 0,
    Q: 0,
    R: 0,
    S: 0,
    T: 0,
    U: 0,
    V: 0,
    W: 0,
    X: 0,
    Y: 0,
    Z: 0, // Zulu time (UTC)
  };

  parse(input: string): Date | null {
    if (!input || typeof input !== 'string') {
      return null;
    }

    const trimmed = input.trim();
    const match = trimmed.match(RFC2822Parser.RFC2822_REGEX);

    if (!match) {
      return null;
    }

    const [, weekday, day, month, year, hour, minute, second, timezone, offset] = match;

    // day, month, year, hour and minute are required groups of RFC2822_REGEX
    const parsedYear = parseInt(year!, 10);
    const fullYear =
      parsedYear < 100 ? (parsedYear < 50 ? 2000 + parsedYear : 1900 + parsedYear) : parsedYear;

    const parsedDay = parseInt(day!, 10);
    const parsedHour = parseInt(hour!, 10);
    const parsedMinute = parseInt(minute!, 10);
    const parsedSecond = second ? parseInt(second, 10) : 0;

    // Validate ranges
    if (parsedDay < 1 || parsedDay > 31) return null;
    if (parsedHour > 23) return null;
    if (parsedMinute > 59) return null;
    if (parsedSecond > 59) return null;

    // The wall-clock time is in the zone given by the string, never in the host's zone:
    // build it as UTC, then subtract the stated offset.
    const date = new Date(
      Date.UTC(
        fullYear,
        RFC2822Parser.MONTHS[month!],
        parsedDay,
        parsedHour,
        parsedMinute,
        parsedSecond,
        0
      )
    );

    // Check if date was adjusted (e.g., day 32 became Feb 1)
    if (
      date.getUTCDate() !== parsedDay ||
      date.getUTCMonth() !== RFC2822Parser.MONTHS[month!] ||
      date.getUTCFullYear() !== fullYear
    ) {
      return null;
    }

    // Handle timezone offset
    let totalOffsetMinutes = 0;
    if (timezone) {
      const zoneHours = RFC2822Parser.TIMEZONE_OFFSETS[timezone];
      if (zoneHours === undefined) return null; // e.g. 'J', which is not a zone
      totalOffsetMinutes = zoneHours * 60;
    } else if (offset) {
      const sign = offset[0] === '+' ? 1 : -1;
      const offsetHours = parseInt(offset.slice(1, 3), 10);
      const offsetMinutes = parseInt(offset.slice(3, 5), 10);
      if (offsetHours > 23 || offsetMinutes > 59) return null;
      totalOffsetMinutes = sign * (offsetHours * 60 + offsetMinutes);
    }

    // RFC 5322 3.3: the day-of-week must be the day implied by the date.
    if (weekday && date.getUTCDay() !== RFC2822Parser.WEEKDAYS[weekday]) {
      return null;
    }

    date.setTime(date.getTime() - totalOffsetMinutes * 60000);

    return date;
  }

  format(date: Date): string {
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];

    const weekday = weekdays[date.getDay()];
    const day = date.getDate();
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');
    const second = String(date.getSeconds()).padStart(2, '0');

    // Get timezone offset
    const offset = -date.getTimezoneOffset();
    const offsetHours = Math.floor(Math.abs(offset) / 60);
    const offsetMinutes = Math.abs(offset) % 60;
    const offsetSign = offset >= 0 ? '+' : '-';
    const offsetString = `${offsetSign}${String(offsetHours).padStart(2, '0')}${String(offsetMinutes).padStart(2, '0')}`;

    return `${weekday}, ${day} ${month} ${year} ${hour}:${minute}:${second} ${offsetString}`;
  }
}

const parser = new RFC2822Parser();

export default {
  name: 'parse-rfc2822',
  version: '1.0.0',
  size: 2048,
  install(kairos, utils) {
    // Add parsing support
    kairos.parseRFC2822 = (input: string) => {
      const parsed = parser.parse(input);
      if (parsed) {
        const instance = kairos(parsed);
        instance._isRFC2822 = true;
        return instance;
      }
      return null;
    };

    // Add validation support
    kairos.isValidRFC2822 = (input: string): boolean => {
      return parser.parse(input) !== null;
    };

    // Add formatting support
    kairos.formatRFC2822 = (input: any): string => {
      const date = kairos(input);
      return parser.format(date.toDate());
    };

    // Add loose parsing support
    kairos.parseRFC2822Loose = (input: string) => {
      // Normalize spacing and format variations
      const normalized = input
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/,\s*/g, ', ')
        .replace(/\s*([+-]\d{4})/, ' $1');

      const parsed = parser.parse(normalized);
      if (parsed) {
        const instance = kairos(parsed);
        instance._isRFC2822 = true;
        return instance;
      }
      return null;
    };

    // Add formatting support
    kairos.extend({
      toRFC2822(): string {
        return parser.format(this.toDate());
      },

      isRFC2822(): boolean {
        // Check if this date was created from RFC2822 parsing
        return (this as any)._isRFC2822 === true;
      },
    });

    // Register with main parse chain
    const originalParse = kairos.parse || ((input: string) => kairos(input));
    // Extra arguments (e.g. flexible's { european }) are passed on down the chain.
    kairos.parse = (input: string, ...rest: any[]) => {
      // Only try RFC2822 for strings that might match the pattern
      if (typeof input === 'string' && /^[A-Za-z]{3},?\s+\d{1,2}\s+[A-Za-z]{3}/.test(input)) {
        const rfc2822Result = parser.parse(input);
        if (rfc2822Result) {
          const instance = kairos(rfc2822Result);
          instance._isRFC2822 = true;
          return instance;
        }
        // An RFC 2822 date with a wrong weekday, offset or day is invalid; the fallback
        // (native Date) parser would accept it.
        if (RFC2822Parser.RFC2822_REGEX.test(input.trim())) {
          if (kairos.strict()) {
            utils.throwError(`Invalid date string: ${input}`, 'INVALID_DATE');
          }
          return kairos(new Date(NaN));
        }
      }
      // Fall back to original parser
      return originalParse(input, ...rest);
    };
  },
} as KairosPlugin;
