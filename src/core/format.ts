import { localeManager } from './locale-manager.js';
import {
  dayOfYear,
  formatOffset,
  getParts,
  getWeekday,
  isoWeek,
  isoWeekYear,
} from './utils/date-utils.js';

/**
 * Locale data used for formatting. Every field is optional; English is used
 * for anything that is missing.
 */
export interface FormatLocale {
  months?: string[];
  monthsShort?: string[];
  weekdays?: string[];
  weekdaysShort?: string[];
  weekdaysMin?: string[];
  formats?: Partial<Record<'LT' | 'LTS' | 'L' | 'LL' | 'LLL' | 'LLLL', string>>;
  ordinal?: (n: number) => string;
  meridiem?: (hour: number, minute: number, isLower: boolean) => string;
}

export interface FormatOptions {
  /** Use UTC components instead of local ones. */
  utc?: boolean;
  /** Locale used for names; defaults to the current locale of the locale manager. */
  locale?: FormatLocale | null;
}

const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const EN_MONTHS_SHORT = [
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
const EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EN_WEEKDAYS_MIN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const EN_FORMATS = {
  LT: 'h:mm A',
  LTS: 'h:mm:ss A',
  L: 'MM/DD/YYYY',
  LL: 'MMMM D, YYYY',
  LLL: 'MMMM D, YYYY h:mm A',
  LLLL: 'dddd, MMMM D, YYYY h:mm A',
};

export function englishOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * All supported tokens. Alternation order matters: longer tokens must come
 * before their prefixes. `[...]` escapes literal text.
 */
const TOKEN_PATTERN =
  /\[([^\]]*)]|LTS|LT|LLLL|LLL|LL|L|YYYY|YY|Y|Qo|Q|MMMM|MMM|MM|Mo|M|DDDD|DDDo|DDD|Do|DD|D|dddd|ddd|dd|do|d|E|e|GGGG|gggg|WW|Wo|W|ww|wo|w|HH|H|hh|h|kk|k|mm|m|ss|s|SSS|SS|S|A|a|ZZ|Z|X|x/g;

const LONG_FORMAT_PATTERN = /\[[^\]]*]|LTS|LT|LLLL|LLL|LL|L/g;

const pad = (value: number, length: number = 2): string => {
  const sign = value < 0 ? '-' : '';
  return sign + String(Math.abs(value)).padStart(length, '0');
};

function pick(list: string[] | undefined, fallback: string[], index: number): string {
  const value = list?.[index];
  return value !== undefined && value !== '' ? value : fallback[index];
}

/** Returns the locale data of the current locale (if any locale plugin was installed). */
export function currentFormatLocale(): FormatLocale | undefined {
  return localeManager.getLocale() as FormatLocale | undefined;
}

/**
 * Formats `date` with a moment.js-compatible token template.
 * Unknown characters are copied verbatim; wrap literal text in `[ ]`.
 */
export function formatDate(date: Date, template: string, options: FormatOptions = {}): string {
  if (!(date instanceof Date) || isNaN(date.getTime())) {
    return 'Invalid Date';
  }

  const utc = options.utc === true;
  const locale = options.locale === undefined ? currentFormatLocale() : options.locale || undefined;

  // Expand localized long-date tokens (LT, L, LL, ...) first.
  let expanded = template;
  if (template.includes('L')) {
    const longFormats = locale?.formats;
    expanded = template.replace(LONG_FORMAT_PATTERN, (token) =>
      token.startsWith('[')
        ? token
        : (longFormats?.[token as keyof typeof EN_FORMATS] ??
          EN_FORMATS[token as keyof typeof EN_FORMATS])
    );
  }

  const parts = getParts(date, utc);
  const weekday = getWeekday(date, utc);
  const ordinal = (n: number): string => {
    const value = locale?.ordinal?.(n);
    return value !== undefined && value !== '' ? value : englishOrdinal(n);
  };
  const meridiem = (isLower: boolean): string => {
    const value = locale?.meridiem?.(parts.hour, parts.minute, isLower);
    if (value !== undefined && value !== '') return value;
    const suffix = parts.hour < 12 ? 'AM' : 'PM';
    return isLower ? suffix.toLowerCase() : suffix;
  };
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const offset = utc ? 0 : -date.getTimezoneOffset();

  const render = (token: string): string => {
    switch (token) {
      case 'YYYY':
        return parts.year >= 0 && parts.year <= 9999 ? pad(parts.year, 4) : String(parts.year);
      case 'YY':
        return pad(((parts.year % 100) + 100) % 100);
      case 'Y':
        return String(parts.year);
      case 'Q':
        return String(Math.floor(parts.month / 3) + 1);
      case 'Qo':
        return ordinal(Math.floor(parts.month / 3) + 1);
      case 'MMMM':
        return pick(locale?.months, EN_MONTHS, parts.month);
      case 'MMM':
        return pick(locale?.monthsShort, EN_MONTHS_SHORT, parts.month);
      case 'MM':
        return pad(parts.month + 1);
      case 'Mo':
        return ordinal(parts.month + 1);
      case 'M':
        return String(parts.month + 1);
      case 'DDDD':
        return pad(dayOfYear(date, utc), 3);
      case 'DDDo':
        return ordinal(dayOfYear(date, utc));
      case 'DDD':
        return String(dayOfYear(date, utc));
      case 'Do':
        return ordinal(parts.day);
      case 'DD':
        return pad(parts.day);
      case 'D':
        return String(parts.day);
      case 'dddd':
        return pick(locale?.weekdays, EN_WEEKDAYS, weekday);
      case 'ddd':
        return pick(locale?.weekdaysShort, EN_WEEKDAYS_SHORT, weekday);
      case 'dd':
        return pick(locale?.weekdaysMin, EN_WEEKDAYS_MIN, weekday);
      case 'do':
        return ordinal(weekday);
      case 'd':
      case 'e':
        return String(weekday);
      case 'E':
        return String(weekday === 0 ? 7 : weekday);
      case 'GGGG':
      case 'gggg':
        return pad(isoWeekYear(date, utc), 4);
      case 'WW':
      case 'ww':
        return pad(isoWeek(date, utc));
      case 'Wo':
      case 'wo':
        return ordinal(isoWeek(date, utc));
      case 'W':
      case 'w':
        return String(isoWeek(date, utc));
      case 'HH':
        return pad(parts.hour);
      case 'H':
        return String(parts.hour);
      case 'hh':
        return pad(hour12);
      case 'h':
        return String(hour12);
      case 'kk':
        return pad(parts.hour === 0 ? 24 : parts.hour);
      case 'k':
        return String(parts.hour === 0 ? 24 : parts.hour);
      case 'mm':
        return pad(parts.minute);
      case 'm':
        return String(parts.minute);
      case 'ss':
        return pad(parts.second);
      case 's':
        return String(parts.second);
      case 'SSS':
        return pad(parts.millisecond, 3);
      case 'SS':
        return pad(Math.floor(parts.millisecond / 10));
      case 'S':
        return String(Math.floor(parts.millisecond / 100));
      case 'A':
        return meridiem(false);
      case 'a':
        return meridiem(true);
      case 'Z':
        return formatOffset(offset, ':');
      case 'ZZ':
        return formatOffset(offset, '');
      case 'X':
        return String(Math.floor(date.getTime() / 1000));
      case 'x':
        return String(date.getTime());
      default:
        return token;
    }
  };

  let out = '';
  for (const part of compile(expanded)) {
    out += part.literal ? part.text : render(part.text);
  }
  return out;
}

interface TemplatePart {
  literal: boolean;
  text: string;
}

const compiledTemplates = new Map<string, TemplatePart[]>();

/** Splits a template into literal text and tokens once; results are cached. */
function compile(template: string): TemplatePart[] {
  let parts = compiledTemplates.get(template);
  if (parts) {
    return parts;
  }
  parts = [];
  let last = 0;
  TOKEN_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_PATTERN.exec(template)) !== null) {
    if (match.index > last) {
      parts.push({ literal: true, text: template.slice(last, match.index) });
    }
    parts.push(
      match[1] !== undefined
        ? { literal: true, text: match[1] }
        : { literal: false, text: match[0] }
    );
    last = match.index + match[0].length;
  }
  if (last < template.length) {
    parts.push({ literal: true, text: template.slice(last) });
  }
  if (compiledTemplates.size >= 500) {
    compiledTemplates.clear();
  }
  compiledTemplates.set(template, parts);
  return parts;
}
