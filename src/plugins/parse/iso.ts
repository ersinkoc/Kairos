import type { KairosPlugin } from '../../core/types/plugin.js';
import { parseISO8601 } from '../../core/utils/iso.js';

export class ISOParser {
  static readonly ISO_REGEX =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?(?:Z|([+-]\d{2})(?::?(\d{2}))?)?)?$/i;
  static readonly DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
  // private static readonly _TIME_REGEX = /^(\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?$/;

  /**
   * Parses ISO 8601 calendar, week (`2024-W03-2`) and ordinal (`2024-015`)
   * dates with optional time, fractional seconds (1-9 digits) and offset.
   * Returns null for anything that is not a valid ISO 8601 string.
   */
  parse(input: string): Date | null {
    if (!input || typeof input !== 'string') {
      return null;
    }
    return parseISO8601(input) ?? null;
  }

  /**
   * Formats a date as ISO 8601. With time, the result is the UTC instant
   * (`...Z`); without time it is the calendar date in local time (or UTC when
   * `utc` is true).
   */
  format(date: Date, includeTime: boolean = true, utc: boolean = false): string {
    if (isNaN(date.getTime())) {
      return 'Invalid Date';
    }
    if (includeTime) {
      return date.toISOString();
    }
    const year = (utc ? date.getUTCFullYear() : date.getFullYear()).toString().padStart(4, '0');
    const month = ((utc ? date.getUTCMonth() : date.getMonth()) + 1).toString().padStart(2, '0');
    const day = (utc ? date.getUTCDate() : date.getDate()).toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Validate ISO format
  isValid(input: string): boolean {
    return this.parse(input) !== null;
  }
}

export default {
  name: 'parse-iso',
  version: '1.0.0',
  size: 1024,
  patterns: [ISOParser.ISO_REGEX, ISOParser.DATE_ONLY_REGEX],
  install(kairos, _utils) {
    const parser = new ISOParser();

    // Add parsing capability to static methods
    kairos.addStatic?.({
      parseISO(input: string): any {
        const parsed = parser.parse(input);
        return parsed ? kairos(parsed) : null;
      },

      isValidISO(input: string): boolean {
        return parser.isValid(input);
      },
    });

    // Add instance methods
    kairos.extend({
      toISO(includeTime: boolean = true): string {
        return parser.format(this.toDate(), includeTime, (this as any)._isUTC === true);
      },
    });
  },
} as KairosPlugin;
