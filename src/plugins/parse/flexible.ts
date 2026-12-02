import type { KairosPlugin } from '../../core/types/plugin.js';
import { makeValidDate, setYearMonthClamped } from '../../core/utils/date-utils.js';
import { parseISO8601 } from '../../core/utils/iso.js';

/** Local date from components; Invalid Date when a component overflowed (e.g. Feb 30). */
function ymd(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): Date {
  return makeValidDate(false, year, month, day, hour, minute, second) ?? new Date(NaN);
}

/** Numeric day-first date (any of / . - as separator, used consistently) with optional time. */
const EUROPEAN_NUMERIC =
  /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/** Now shifted by calendar days (keeps the wall-clock time across DST changes). */
function shiftDays(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

/** Now shifted by calendar months, clamping the day (Jan 31 - 1 month = Dec 31, Mar 31 - 1 month = Feb 29). */
function shiftMonths(months: number): Date {
  const d = new Date();
  setYearMonthClamped(d, false, d.getFullYear(), d.getMonth() + months);
  return d;
}

export class FlexibleParser {
  // Common date formats
  private static readonly FORMATS = [
    // ISO 8601 variations
    {
      regex: /^(\d{4})-(\d{2})-(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[1]!, +m[2]! - 1, +m[3]!),
    },
    {
      regex: /^(\d{4})\/(\d{2})\/(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[1]!, +m[2]! - 1, +m[3]!),
    },
    {
      regex: /^(\d{4})\.(\d{2})\.(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[1]!, +m[2]! - 1, +m[3]!),
    },

    // US format (MM/DD/YYYY)
    {
      regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[1]! - 1, +m[2]!),
      us: true,
    },

    // European format (DD/MM/YYYY or DD.MM.YYYY)
    {
      regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[2]! - 1, +m[1]!),
      european: true,
    },
    {
      regex: /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[2]! - 1, +m[1]!),
      european: true,
    },

    // BUG FIX (BUG-005): Clarified ambiguous date format handling
    // IMPORTANT: The dash-delimited format (XX-XX-XXXX) is inherently ambiguous:
    //   - DD-MM-YYYY (European) vs MM-DD-YYYY (US)
    //   - Use options.european flag to specify format preference
    //   - Default (no option): US format (MM-DD-YYYY)
    //   - Recommended: Use unambiguous formats (ISO: YYYY-MM-DD, European: DD.MM.YYYY, US: MM/DD/YYYY)
    // European format: DD-MM-YYYY (only used when options.european = true)
    {
      regex: /^(\d{1,2})-(\d{1,2})-(\d{4})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[2]! - 1, +m[1]!), // European: DD-MM-YYYY
      european: true,
    },
    // US format: MM-DD-YYYY (used when options.european = false or undefined)
    {
      regex: /^(\d{1,2})-(\d{1,2})-(\d{4})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[1]! - 1, +m[2]!), // US: MM-DD-YYYY
      us: true,
    },

    // With time
    {
      regex: /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!),
    },
    {
      regex: /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!),
    },
    {
      regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[1]! - 1, +m[2]!, +m[4]!, +m[5]!),
      us: true,
    },
    {
      regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[1]! - 1, +m[2]!, +m[4]!, +m[5]!, +m[6]!),
      us: true,
    },

    // European date format DD/MM/YYYY with time
    {
      regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[2]! - 1, +m[1]!, +m[4]!, +m[5]!),
      european: true,
    },
    {
      regex: /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[2]! - 1, +m[1]!, +m[4]!, +m[5]!, +m[6]!),
      european: true,
    },

    // European date format DD.MM.YYYY with time
    {
      regex: /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[2]! - 1, +m[1]!, +m[4]!, +m[5]!),
      european: true,
    },
    {
      regex: /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[3]!, +m[2]! - 1, +m[1]!, +m[4]!, +m[5]!, +m[6]!),
      european: true,
    },

    // Natural language
    { regex: /^today$/i, parse: () => new Date() },
    {
      regex: /^tomorrow$/i,
      parse: () => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        return d;
      },
    },
    {
      regex: /^yesterday$/i,
      parse: () => {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        return d;
      },
    },
    { regex: /^now$/i, parse: () => new Date() },

    // Relative time
    {
      regex: /^(\d+)\s+(second|seconds|sec|s)\s+ago$/i,
      parse: (m: RegExpMatchArray) => new Date(Date.now() - +m[1]! * 1000),
    },
    {
      regex: /^(\d+)\s+(minute|minutes|min|m)\s+ago$/i,
      parse: (m: RegExpMatchArray) => new Date(Date.now() - +m[1]! * 60000),
    },
    {
      regex: /^(\d+)\s+(hour|hours|hr|h)\s+ago$/i,
      parse: (m: RegExpMatchArray) => new Date(Date.now() - +m[1]! * 3600000),
    },
    {
      regex: /^(\d+)\s+(day|days|d)\s+ago$/i,
      parse: (m: RegExpMatchArray) => shiftDays(-m[1]!),
    },
    {
      regex: /^(\d+)\s+(week|weeks|w)\s+ago$/i,
      parse: (m: RegExpMatchArray) => shiftDays(-m[1]! * 7),
    },
    {
      regex: /^(\d+)\s+(month|months)\s+ago$/i,
      parse: (m: RegExpMatchArray) => shiftMonths(-m[1]!),
    },
    {
      regex: /^(\d+)\s+(year|years|yr|y)\s+ago$/i,
      parse: (m: RegExpMatchArray) => shiftMonths(-m[1]! * 12),
    },

    // Future relative time
    {
      regex: /^in\s+(\d+)\s+(second|seconds|sec|s)$/i,
      parse: (m: RegExpMatchArray) => new Date(Date.now() + +m[1]! * 1000),
    },
    {
      regex: /^in\s+(\d+)\s+(minute|minutes|min|m)$/i,
      parse: (m: RegExpMatchArray) => new Date(Date.now() + +m[1]! * 60000),
    },
    {
      regex: /^in\s+(\d+)\s+(hour|hours|hr|h)$/i,
      parse: (m: RegExpMatchArray) => new Date(Date.now() + +m[1]! * 3600000),
    },
    {
      regex: /^in\s+(\d+)\s+(day|days|d)$/i,
      parse: (m: RegExpMatchArray) => shiftDays(+m[1]!),
    },
    {
      regex: /^in\s+(\d+)\s+(week|weeks|w)$/i,
      parse: (m: RegExpMatchArray) => shiftDays(+m[1]! * 7),
    },
    {
      regex: /^in\s+(\d+)\s+(month|months)$/i,
      parse: (m: RegExpMatchArray) => shiftMonths(+m[1]!),
    },
    {
      regex: /^in\s+(\d+)\s+(year|years|yr|y)$/i,
      parse: (m: RegExpMatchArray) => shiftMonths(+m[1]! * 12),
    },

    // Month names
    {
      regex: /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(\d{4})$/i,
      parse: (m: RegExpMatchArray) => {
        const months: Record<string, number> = {
          jan: 0,
          feb: 1,
          mar: 2,
          apr: 3,
          may: 4,
          jun: 5,
          jul: 6,
          aug: 7,
          sep: 8,
          oct: 9,
          nov: 10,
          dec: 11,
        };
        return ymd(+m[3]!, months[m[1]!.toLowerCase()]!, +m[2]!);
      },
    },
    {
      regex:
        /^(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})$/i,
      parse: (m: RegExpMatchArray) => {
        const months: Record<string, number> = {
          january: 0,
          february: 1,
          march: 2,
          april: 3,
          may: 4,
          june: 5,
          july: 6,
          august: 7,
          september: 8,
          october: 9,
          november: 10,
          december: 11,
        };
        return ymd(+m[3]!, months[m[2]!.toLowerCase()]!, +m[1]!);
      },
    },

    // Special formats
    {
      regex: /^(\d{4})(\d{2})(\d{2})$/,
      parse: (m: RegExpMatchArray) => ymd(+m[1]!, +m[2]! - 1, +m[3]!),
    }, // YYYYMMDD
    {
      regex: /^(\d{8})$/,
      parse: (m: RegExpMatchArray) =>
        ymd(+m[1]!.slice(0, 4), +m[1]!.slice(4, 6) - 1, +m[1]!.slice(6, 8)),
    }, // YYYYMMDD as single number
  ];

  parse(input: string, options?: { european?: boolean; strict?: boolean }): Date | null {
    if (!input || typeof input !== 'string') {
      return null;
    }

    const trimmed = input.trim();

    // Try each format
    for (const format of FlexibleParser.FORMATS) {
      // Skip European formats if not in European mode, and US formats if in European mode
      if (format.european && !options?.european) {
        continue;
      }
      if (format.us && options?.european) {
        continue;
      }

      const match = trimmed.match(format.regex);
      if (match) {
        try {
          const date = format.parse(match);

          // Validate the date
          if (!isNaN(date.getTime())) {
            const year = date.getFullYear();
            const month = date.getMonth();
            const day = date.getDate();

            // Always check basic bounds
            if (year < 1900 || year > 2100) {
              continue;
            }

            // BUG FIX (BUG-HIGH-005): Reject dates that were clearly adjusted by Date constructor (invalid dates that rolled over)
            if (match.length >= 4 && /^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(trimmed)) {
              const parts = trimmed.split(/[/-]/).map((p) => parseInt(p, 10));

              // Check for obviously invalid month/day values that would cause rollover
              // Reject if any part is clearly invalid (> 31) OR both parts are > 12
              if (parts[0]! > 31 || parts[1]! > 31 || (parts[0]! > 12 && parts[1]! > 12)) {
                continue;
              }

              // Additional validation: Check if the created date rolled over to a different month/day
              // This catches invalid dates like Feb 30, Apr 31, etc.
              let expectedDay: number;
              let expectedMonth: number;

              if (options?.european) {
                // European format: DD-MM-YYYY
                expectedDay = parts[0]!;
                expectedMonth = parts[1]! - 1;
              } else {
                // US format: MM-DD-YYYY
                expectedMonth = parts[0]! - 1;
                expectedDay = parts[1]!;
              }

              // Verify the date components haven't changed due to rollover
              if (date.getDate() !== expectedDay || date.getMonth() !== expectedMonth) {
                // Date rolled over (e.g., Feb 30 became Mar 2), so it's invalid
                continue;
              }
            }

            // Additional validation in strict mode
            if (options?.strict) {
              if (month < 0 || month > 11) {
                continue;
              }
              if (day < 1 || day > 31) {
                continue;
              }
            }

            return date;
          }
        } catch (e) {
          // BUG FIX (BUG-003): Removed console.debug to keep production code clean
          // Parse errors are expected during flexible parsing as we try multiple formats
          // Continue to next format
          continue;
        }
      }
    }

    // Last resort: ISO 8601 (validated, so impossible dates like 2024-02-30 are rejected
    // instead of being rolled over by the native Date parser)
    if (!options?.strict) {
      const iso = parseISO8601(trimmed);
      if (iso && iso.getFullYear() > 1900 && iso.getFullYear() < 2200) {
        return iso;
      }
    }

    return null;
  }

  // Guess the format of a date string
  guessFormat(input: string): string | null {
    if (!input || typeof input !== 'string') {
      return null;
    }

    const trimmed = input.trim();

    for (const format of FlexibleParser.FORMATS) {
      if (trimmed.match(format.regex)) {
        // Return a descriptive format string
        const pattern = format.regex.source;
        if (pattern.includes('YYYY')) return 'YYYY-MM-DD';
        if (pattern.includes('MM') && pattern.includes('DD')) return 'MM/DD/YYYY';
        if (pattern.includes('today')) return 'natural';
        if (pattern.includes('ago')) return 'relative';
        return 'custom';
      }
    }

    return null;
  }
}

const parser = new FlexibleParser();

export default {
  name: 'parse-flexible',
  version: '1.0.0',
  size: 3072,
  install(kairos, utils) {
    // Add flexible parsing
    kairos.parseFlexible = (
      input: string,
      options?: { european?: boolean; strict?: boolean }
    ): any => {
      const parsed = parser.parse(input, options);
      return parsed ? kairos(parsed) : null;
    };

    kairos.guessDateFormat = (input: string) => {
      return parser.guessFormat(input);
    };

    // Natural language helpers
    kairos.today = () => kairos(new Date());
    kairos.tomorrow = () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return kairos(d);
    };
    kairos.yesterday = () => {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return kairos(d);
    };

    // Register with main parse chain
    const originalParse = kairos.parse || ((input: any) => kairos(input));
    kairos.parse = (input: any, options?: { european?: boolean; strict?: boolean }) => {
      if (typeof input === 'string') {
        // Try flexible parser
        const flexibleResult = parser.parse(input, options);
        if (flexibleResult) {
          return kairos(flexibleResult);
        }
        // The fallback parser reads D/M/YYYY in US order, so a day-first string the
        // flexible parser rejected (e.g. a year outside 1900-2100) is handled here.
        const european = options?.european ? EUROPEAN_NUMERIC.exec(input.trim()) : null;
        if (european) {
          const [, day, , month, year, hour, minute, second] = european;
          const date = ymd(
            +year!,
            +month! - 1,
            +day!,
            +(hour ?? 0),
            +(minute ?? 0),
            +(second ?? 0)
          );
          if (isNaN(date.getTime()) && kairos.strict()) {
            utils.throwError(`Invalid date string: ${input}`, 'INVALID_DATE');
          }
          return kairos(date);
        }
      }
      // Fall back to original parser
      return originalParse(input);
    };
  },
} as KairosPlugin;
