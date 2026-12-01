import { describe, expect, test } from 'vitest';
import kairos from '../../../src/core/plugin-system.js';
import formatTokens, { TokenFormatter } from '../../../src/plugins/format/tokens.js';

// Local time, so the results do not depend on the machine's time zone (npm run test:tz).
const date = new Date(2024, 2, 5, 14, 7, 9, 123); // Tuesday, March 5, 2024 14:07:09.123
const midnight = new Date(2024, 0, 1, 0, 0, 0, 0); // Monday, January 1, 2024 00:00
const T = TokenFormatter.TOKENS;
const token = (name: string, value: Date, locale?: unknown): string => {
  const fn = T[name];
  if (!fn) throw new Error(`unknown token ${name}`);
  return fn(value, locale);
};

function offset(value: Date, separator: string): string {
  const minutes = -value.getTimezoneOffset();
  const abs = Math.abs(minutes);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${minutes >= 0 ? '+' : '-'}${pad(Math.floor(abs / 60))}${separator}${pad(abs % 60)}`;
}

describe('format tokens plugin: TokenFormatter.TOKENS', () => {
  test('year, month and day tokens (English defaults)', () => {
    expect(token('YYYY', date)).toBe('2024');
    expect(token('YY', date)).toBe('24');
    expect(token('Y', date)).toBe('2024');
    expect(token('MMMM', date)).toBe('March');
    expect(token('MMM', date)).toBe('Mar');
    expect(token('MM', date)).toBe('03');
    expect(token('M', date)).toBe('3');
    expect(token('DD', date)).toBe('05');
    expect(token('D', date)).toBe('5');
    expect(token('Do', date)).toBe('5th');
    expect(token('dddd', date)).toBe('Tuesday');
    expect(token('ddd', date)).toBe('Tue');
    expect(token('dd', date)).toBe('Tu');
    expect(token('d', date)).toBe('2');
  });

  test('time tokens', () => {
    expect(token('HH', date)).toBe('14');
    expect(token('H', date)).toBe('14');
    expect(token('hh', date)).toBe('02');
    expect(token('h', date)).toBe('2');
    expect(token('hh', midnight)).toBe('12');
    expect(token('h', midnight)).toBe('12');
    expect(token('hh', new Date(2024, 0, 1, 9))).toBe('09');
    expect(token('mm', date)).toBe('07');
    expect(token('m', date)).toBe('7');
    expect(token('ss', date)).toBe('09');
    expect(token('s', date)).toBe('9');
    expect(token('SSS', date)).toBe('123');
    expect(token('SS', date)).toBe('12');
    expect(token('S', date)).toBe('1');
    expect(token('A', date)).toBe('PM');
    expect(token('a', date)).toBe('pm');
    expect(token('A', midnight)).toBe('AM');
    expect(token('a', midnight)).toBe('am');
  });

  test('offset, timestamp, week, day-of-year and quarter tokens', () => {
    expect(token('Z', date)).toBe(offset(date, ':'));
    expect(token('ZZ', date)).toBe(offset(date, ''));
    expect(token('X', date)).toBe(Math.floor(date.getTime() / 1000).toString());
    expect(token('x', date)).toBe(date.getTime().toString());
    expect(token('ww', date)).toBe('10');
    expect(token('w', date)).toBe('10');
    expect(token('DDDD', date)).toBe('065');
    expect(token('DDD', date)).toBe('65');
    expect(token('Q', date)).toBe('1');
    expect(token('Qo', date)).toBe('1st');
    expect(token('Q', new Date(2024, 11, 31))).toBe('4');
  });

  test('locale-aware tokens use the locale when it provides the names', () => {
    const locale = {
      months: ['janvier', 'février', 'mars'],
      monthsShort: ['janv.', 'févr.', 'mars'],
      weekdays: ['dimanche', 'lundi', 'mardi'],
      weekdaysShort: ['dim.', 'lun.', 'mar.'],
      weekdaysMin: ['di', 'lu', 'ma'],
      ordinal: (n: number) => `${n}e`,
      meridiem: (hour: number, _minute: number, lower: boolean) =>
        hour < 12 ? (lower ? 'mat' : 'MAT') : lower ? 'soir' : 'SOIR',
    };
    expect(token('MMMM', date, locale)).toBe('mars');
    expect(token('MMM', date, locale)).toBe('mars');
    expect(token('dddd', date, locale)).toBe('mardi');
    expect(token('ddd', date, locale)).toBe('mar.');
    expect(token('dd', date, locale)).toBe('ma');
    expect(token('Do', date, locale)).toBe('5e');
    expect(token('Qo', date, locale)).toBe('1e');
    expect(token('A', date, locale)).toBe('SOIR');
    expect(token('a', midnight, locale)).toBe('mat');
  });

  test('locale names that are missing fall back to English', () => {
    const empty = { months: [], monthsShort: [], weekdays: [], weekdaysShort: [], weekdaysMin: [] };
    expect(token('MMMM', date, empty)).toBe('March');
    expect(token('MMM', date, empty)).toBe('Mar');
    expect(token('dddd', date, empty)).toBe('Tuesday');
    expect(token('ddd', date, empty)).toBe('Tue');
    expect(token('dd', date, empty)).toBe('Tu');
  });

  test('every month and weekday has an English name', () => {
    for (let month = 0; month < 12; month++) {
      const value = new Date(2024, month, 1);
      expect(token('MMMM', value)).toBe(value.toLocaleString('en-US', { month: 'long' }));
      expect(token('MMM', value)).toBe(value.toLocaleString('en-US', { month: 'short' }));
    }
    for (let day = 0; day < 7; day++) {
      const value = new Date(2024, 0, 7 + day); // Jan 7, 2024 is a Sunday
      expect(token('dddd', value)).toBe(value.toLocaleString('en-US', { weekday: 'long' }));
      expect(token('ddd', value)).toBe(value.toLocaleString('en-US', { weekday: 'short' }));
      expect(token('dd', value)).toBe(token('ddd', value).slice(0, 2));
    }
  });
});

describe('format tokens plugin: TokenFormatter#format', () => {
  const formatter = new TokenFormatter();

  test('formats with the shared tokenizer', () => {
    expect(formatter.format(date, 'YYYY-MM-DD HH:mm:ss')).toBe('2024-03-05 14:07:09');
    expect(formatter.format(date, 'dddd, MMMM Do')).toBe('Tuesday, March 5th');
  });

  test('returns an empty string without a date or template', () => {
    expect(formatter.format(undefined as unknown as Date, 'YYYY')).toBe('');
    expect(formatter.format(date, '')).toBe('');
  });
});

describe('format tokens plugin: kairos methods', () => {
  kairos.use(formatTokens);
  const k = kairos(date) as any;

  test('instance shortcuts', () => {
    expect(k.toDateString()).toBe('2024-03-05');
    expect(k.toTimeString()).toBe('14:07:09');
    expect(k.toDateTimeString()).toBe('2024-03-05 14:07:09');
    expect(k.toLongDateString()).toBe('Tuesday, March 5th, 2024');
    expect(k.toShortDateString()).toBe('Mar 5, 2024');
    expect(k.toTimeStringWithAMPM()).toBe('2:07 PM');
  });

  test('static helpers', () => {
    const k2 = kairos as any;
    expect(k2.formatDate(date, 'YYYY/MM/DD')).toBe('2024/03/05');
    expect(k2.getAvailableTokens()).toEqual(Object.keys(TokenFormatter.TOKENS));
  });
});
