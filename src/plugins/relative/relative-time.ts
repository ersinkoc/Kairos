import type { KairosPlugin, KairosStatic, KairosInstance } from '../../core/types/plugin.js';

interface RelativeTimeOptions {
  locale?: string;
  numeric?: 'auto' | 'always';
  style?: 'long' | 'short' | 'narrow';
}

interface RelativeTimeLocale {
  future: string;
  past: string;
  s: string;
  m: string;
  mm: string;
  h: string;
  hh: string;
  d: string;
  dd: string;
  M: string;
  MM: string;
  y: string;
  yy: string;
}

const defaultLocale: RelativeTimeLocale = {
  future: 'in %s',
  past: '%s ago',
  s: 'a few seconds',
  m: 'a minute',
  mm: '%d minutes',
  h: 'an hour',
  hh: '%d hours',
  d: 'a day',
  dd: '%d days',
  M: 'a month',
  MM: '%d months',
  y: 'a year',
  yy: '%d years',
};

const locales: Record<string, RelativeTimeLocale> = {
  en: defaultLocale,
  'en-US': defaultLocale,
  'en-GB': defaultLocale,
  de: {
    future: 'in %s',
    past: 'vor %s',
    s: 'ein paar Sekunden',
    m: 'eine Minute',
    mm: '%d Minuten',
    h: 'eine Stunde',
    hh: '%d Stunden',
    d: 'ein Tag',
    dd: '%d Tage',
    M: 'ein Monat',
    MM: '%d Monate',
    y: 'ein Jahr',
    yy: '%d Jahre',
  },
  'de-DE': {
    future: 'in %s',
    past: 'vor %s',
    s: 'ein paar Sekunden',
    m: 'eine Minute',
    mm: '%d Minuten',
    h: 'eine Stunde',
    hh: '%d Stunden',
    d: 'ein Tag',
    dd: '%d Tage',
    M: 'ein Monat',
    MM: '%d Monate',
    y: 'ein Jahr',
    yy: '%d Jahre',
  },
  tr: {
    future: '%s içinde',
    past: '%s önce',
    s: 'birkaç saniye',
    m: 'bir dakika',
    mm: '%d dakika',
    h: 'bir saat',
    hh: '%d saat',
    d: 'bir gün',
    dd: '%d gün',
    M: 'bir ay',
    MM: '%d ay',
    y: 'bir yıl',
    yy: '%d yıl',
  },
  'tr-TR': {
    future: '%s içinde',
    past: '%s önce',
    s: 'birkaç saniye',
    m: 'bir dakika',
    mm: '%d dakika',
    h: 'bir saat',
    hh: '%d saat',
    d: 'bir gün',
    dd: '%d gün',
    M: 'bir ay',
    MM: '%d ay',
    y: 'bir yıl',
    yy: '%d yıl',
  },
  ja: {
    future: '%s後',
    past: '%s前',
    s: '数秒',
    m: '1分',
    mm: '%d分',
    h: '1時間',
    hh: '%d時間',
    d: '1日',
    dd: '%d日',
    M: '1ヶ月',
    MM: '%dヶ月',
    y: '1年',
    yy: '%d年',
  },
  'ja-JP': {
    future: '%s後',
    past: '%s前',
    s: '数秒',
    m: '1分',
    mm: '%d分',
    h: '1時間',
    hh: '%d時間',
    d: '1日',
    dd: '%d日',
    M: '1ヶ月',
    MM: '%dヶ月',
    y: '1年',
    yy: '%d年',
  },
};

/** Own entries only, so names such as `toString` are not resolved through Object.prototype. */
function findLocale(name: string): RelativeTimeLocale | undefined {
  return Object.prototype.hasOwnProperty.call(locales, name) ? locales[name] : undefined;
}

class RelativeTimeCalculator {
  private locale: RelativeTimeLocale;

  constructor(locale = 'en') {
    this.locale = findLocale(locale) || findLocale(locale.split('-')[0]!) || defaultLocale;
  }

  format(diff: number, withoutSuffix = false): string {
    const abs = Math.abs(diff);
    // Every unit is rounded from the exact difference. Rounding from the
    // already-rounded smaller unit pushed values just under a half step up a
    // unit (89.5 minutes read "2 hours", 2h29m30s "3 hours").
    const seconds = Math.round(abs / 1000);
    const minutes = Math.round(abs / 60000);
    const hours = Math.round(abs / 3600000);
    const days = Math.round(abs / 86400000);
    const months = Math.round(abs / (86400000 * 30.436875)); // Average month length
    const years = Math.round(abs / (86400000 * 365.25)); // Account for leap years

    // Singular forms cover everything that rounds to one unit, so the plural
    // forms always show at least 2.
    let result: string;

    if (seconds < 45) {
      result = this.locale.s;
    } else if (minutes < 2) {
      result = this.locale.m;
    } else if (minutes < 45) {
      result = this.locale.mm.replace('%d', minutes.toString());
    } else if (hours < 2) {
      result = this.locale.h;
    } else if (hours < 22) {
      result = this.locale.hh.replace('%d', hours.toString());
    } else if (days < 2) {
      result = this.locale.d;
    } else if (days < 26) {
      result = this.locale.dd.replace('%d', days.toString());
    } else if (months < 2) {
      result = this.locale.M;
    } else if (days < 320) {
      result = this.locale.MM.replace('%d', months.toString());
    } else if (years < 2) {
      result = this.locale.y;
    } else {
      result = this.locale.yy.replace('%d', years.toString());
    }

    if (withoutSuffix) {
      return result;
    }

    const template = diff > 0 ? this.locale.future : this.locale.past;
    return template.replace('%s', result);
  }

  formatNative(diff: number, locale = 'en', options: RelativeTimeOptions = {}): string {
    // Use native Intl.RelativeTimeFormat if available
    if (typeof Intl !== 'undefined' && Intl.RelativeTimeFormat) {
      const rtf = new Intl.RelativeTimeFormat(locale, {
        numeric: options.numeric || 'auto',
        style: options.style || 'long',
      });

      const abs = Math.abs(diff);
      const seconds = abs / 1000;
      const minutes = seconds / 60;
      const hours = minutes / 60;
      const days = hours / 24;
      const weeks = days / 7;
      const months = days / 30.436875;
      const years = days / 365.25;

      const sign = diff > 0 ? 1 : -1;

      if (years >= 1) {
        return rtf.format(sign * Math.round(years), 'year');
      }
      if (months >= 1) {
        return rtf.format(sign * Math.round(months), 'month');
      }
      if (weeks >= 1) {
        return rtf.format(sign * Math.round(weeks), 'week');
      }
      if (days >= 1) {
        return rtf.format(sign * Math.round(days), 'day');
      }
      if (hours >= 1) {
        return rtf.format(sign * Math.round(hours), 'hour');
      }
      if (minutes >= 1) {
        return rtf.format(sign * Math.round(minutes), 'minute');
      }
      return rtf.format(sign * Math.round(seconds), 'second');
    }

    // Fallback to custom implementation
    return this.format(diff);
  }
}

type CalendarFormatKey = 'sameDay' | 'nextDay' | 'nextWeek' | 'lastDay' | 'lastWeek' | 'sameElse';

const CALENDAR_FORMATS: Record<CalendarFormatKey, string> = {
  sameDay: '[Today at] LT',
  nextDay: '[Tomorrow at] LT',
  nextWeek: 'dddd [at] LT',
  lastDay: '[Yesterday at] LT',
  lastWeek: '[Last] dddd [at] LT',
  sameElse: 'L',
};

const relativeTimePlugin: KairosPlugin = {
  name: 'relativeTime',

  install(kairos: KairosStatic) {
    // References may be any kairos input (instance, Date, string, timestamp), as for calendar().
    const toTimestamp = (other: any): number =>
      other !== null && typeof other === 'object' && typeof other.isValid === 'function'
        ? (other as KairosInstance).valueOf()
        : kairos(other).valueOf();
    // An invalid date on either side formats as 'Invalid Date' (like format() and calendar()).
    const relative = (diff: number, withoutSuffix: boolean): string =>
      Number.isFinite(diff)
        ? new RelativeTimeCalculator().format(diff, withoutSuffix)
        : 'Invalid Date';

    // Add instance methods
    kairos.extend({
      fromNow(withoutSuffix = false): string {
        return relative(this.valueOf() - Date.now(), withoutSuffix);
      },

      from(other: any, withoutSuffix = false): string {
        return relative(this.valueOf() - toTimestamp(other), withoutSuffix);
      },

      toNow(withoutSuffix = false): string {
        return relative(Date.now() - this.valueOf(), withoutSuffix);
      },

      to(other: any, withoutSuffix = false): string {
        return relative(toTimestamp(other) - this.valueOf(), withoutSuffix);
      },

      humanize(withSuffix = false): string {
        const calculator = new RelativeTimeCalculator();
        const value = this.valueOf();
        return calculator.format(value, !withSuffix);
      },

      /**
       * Calendar time relative to `reference` (default: now), e.g.
       * "Today at 2:30 PM", "Yesterday at 9:00 AM", "Last Monday at 10:00 AM",
       * "Friday at 8:00 PM" or "06/15/2024". Override any of the formats
       * (sameDay, nextDay, nextWeek, lastDay, lastWeek, sameElse) with
       * format templates (literal text in [brackets]).
       */
      calendar(reference?: any, formats?: Partial<Record<CalendarFormatKey, string>>): string {
        if (!this.isValid()) {
          return 'Invalid Date';
        }
        const ref = reference === undefined || reference === null ? kairos() : kairos(reference);
        const days = this.startOf('day').diff(ref.startOf('day'), 'day', true);
        const key: CalendarFormatKey =
          days < -6
            ? 'sameElse'
            : days < -1
              ? 'lastWeek'
              : days < 0
                ? 'lastDay'
                : days < 1
                  ? 'sameDay'
                  : days < 2
                    ? 'nextDay'
                    : days < 7
                      ? 'nextWeek'
                      : 'sameElse';
        return this.format({ ...CALENDAR_FORMATS, ...(formats || {}) }[key]);
      },

      // Native Intl.RelativeTimeFormat support
      fromNowNative(locale = 'en', options?: RelativeTimeOptions): string {
        const now = Date.now();
        const thisTime = this.valueOf();
        const diff = thisTime - now;
        const calculator = new RelativeTimeCalculator();
        return calculator.formatNative(diff, locale, options);
      },

      toNowNative(locale = 'en', options?: RelativeTimeOptions): string {
        const now = Date.now();
        const thisTime = this.valueOf();
        const diff = now - thisTime;
        const calculator = new RelativeTimeCalculator();
        return calculator.formatNative(diff, locale, options);
      },
    });

    // Add static methods
    kairos.addStatic({
      relativeTime: {
        registerLocale(name: string, locale: RelativeTimeLocale): void {
          locales[name] = locale;
        },

        getLocale(name: string): RelativeTimeLocale | undefined {
          return findLocale(name);
        },

        calculator(locale?: string): RelativeTimeCalculator {
          return new RelativeTimeCalculator(locale);
        },
      },
    });
  },
};

export default relativeTimePlugin;
export { RelativeTimeCalculator };
export type { RelativeTimeLocale, RelativeTimeOptions };
