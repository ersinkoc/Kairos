/**
 * Regression tests for the 1.2.0 hardening release.
 *
 * Tests that depend on a specific time zone's DST rules only run when the process
 * runs in that zone; `npm run test:tz` runs the whole suite under several zones
 * (UTC, America/New_York, Australia/Sydney, Asia/Kolkata, Europe/London) and
 * `npm run test:coverage` runs it in America/New_York.
 */
import { describe, test, expect, vi, afterEach } from 'vitest';
import kairos from '../../src/core/plugin-system.js';
import * as indexModule from '../../src/index.js';
import isoPlugin, { ISOParser } from '../../src/plugins/parse/iso.js';
import unixPlugin from '../../src/plugins/parse/unix.js';
import flexiblePlugin from '../../src/plugins/parse/flexible.js';
import timezonePlugin, { TimezoneManager } from '../../src/plugins/timezone/timezone.js';
import calendarPlugin from '../../src/plugins/calendar/calendar.js';
import rangePlugin, { DateRange } from '../../src/plugins/range/range.js';
import relativeTimePlugin from '../../src/plugins/relative/relative-time.js';
import formatTokensPlugin, { TokenFormatter } from '../../src/plugins/format/tokens.js';
import localeFR from '../../src/plugins/locale/fr-FR/index.js';
import { HolidayEngine } from '../../src/plugins/holiday/engine.js';
import { globalMemoryMonitor } from '../../src/core/utils/memory-monitor.js';
import { executeWithErrorHandling } from '../../src/core/utils/error-manager.js';
import { parseISO8601 } from '../../src/core/utils/iso.js';
import { calendarDaysBetween, isoWeek } from '../../src/core/utils/date-utils.js';
import type { HolidayRule } from '../../src/core/types/holiday.js';

kairos.use([
  isoPlugin,
  unixPlugin,
  flexiblePlugin,
  timezonePlugin,
  calendarPlugin,
  rangePlugin,
  relativeTimePlugin,
  formatTokensPlugin,
  localeFR,
]);

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const inZone = (zone: string) => (ZONE === zone ? test : test.skip);

afterEach(() => {
  kairos.locale('en-US');
  kairos.strict(false);
});

describe('arithmetic', () => {
  test('sub-day units are exact elapsed time, including fractions', () => {
    expect(kairos('2024-06-15T10:00:00').add(1.5, 'hours').format('HH:mm')).toBe('11:30');
    expect(kairos('2024-06-15T10:00:00').add(0.5, 'minute').format('HH:mm:ss')).toBe('10:00:30');
    expect(kairos('2024-06-15T00:00:00').add(0.25, 'day').format('HH:mm')).toBe('06:00');
  });

  test('month and year arithmetic clamp to the end of the month', () => {
    expect(kairos('2024-01-31').add(1, 'month').format()).toBe('2024-02-29');
    expect(kairos('2023-01-31').add(1, 'month').format()).toBe('2023-02-28');
    expect(kairos('2024-03-31').subtract(1, 'month').format()).toBe('2024-02-29');
    expect(kairos('2024-02-29').add(1, 'year').format()).toBe('2025-02-28');
    expect(kairos('2024-02-29').add(4, 'years').format()).toBe('2028-02-29');
    expect(kairos('2024-11-30').add(1, 'quarter').format()).toBe('2025-02-28');
    expect(kairos('2024-01-31').add(13, 'months').format()).toBe('2025-02-28');
  });

  test('setters clamp the day like moment/dayjs', () => {
    expect((kairos('2024-01-31').month(2) as any).format()).toBe('2024-02-29');
    expect((kairos('2024-02-29').year(2023) as any).format()).toBe('2023-02-28');
    expect((kairos('2024-01-31').date(32) as any).format()).toBe('2024-02-01');
  });

  test('unknown units throw instead of being ignored', () => {
    expect(() => kairos('2024-01-01').add(1, 'fortnight' as any)).toThrow(/Unknown unit/);
    expect(() => kairos('2024-01-01').startOf('fortnight' as any)).toThrow(/Unknown unit/);
  });

  test('Object.prototype names are unknown units', () => {
    for (const unit of ['toString', 'constructor', '__proto__']) {
      expect(() => kairos('2024-01-01').add(1, unit as any)).toThrow(/Unknown unit/);
      expect(() => kairos('2024-01-01').startOf(unit as any)).toThrow(/Unknown unit/);
      expect(() => kairos('2024-01-01').diff(kairos('2024-01-02'), unit as any)).toThrow(
        /Unknown unit/
      );
    }
  });

  test('non-finite amounts give an invalid instance', () => {
    expect(kairos('2024-01-01').add(NaN, 'day').isValid()).toBe(false);
    expect(kairos('2024-01-01').add(Infinity, 'hour').isValid()).toBe(false);
  });

  test('operations never mutate the original instance', () => {
    const original = kairos('2024-01-31T10:20:30.400');
    const before = original.valueOf();
    original.add(1, 'month');
    original.subtract(3, 'hours');
    original.startOf('year');
    original.endOf('month');
    original.year(2020);
    original.month(2);
    original.date(1);
    original.hour(0);
    original.toDate().setFullYear(1999);
    expect(original.valueOf()).toBe(before);
  });

  test('string parse results are not shared between instances', () => {
    const a = kairos('2031-05-06');
    const b = kairos('2031-05-06');
    (a as any)._date.setFullYear(1999);
    expect(b.format()).toBe('2031-05-06');
    expect(kairos('2031-05-06').format()).toBe('2031-05-06');
  });

  inZone('America/New_York')('DST fall-back: adding hours is elapsed time', () => {
    // 2024-11-03 01:30 EDT is 05:30Z; one hour later is 01:30 EST (06:30Z)
    expect(kairos('2024-11-03T05:30:00Z').add(1, 'hour').toISOString()).toBe(
      '2024-11-03T06:30:00.000Z'
    );
    expect(kairos('2024-11-03T05:30:00Z').add(60, 'minutes').toISOString()).toBe(
      '2024-11-03T06:30:00.000Z'
    );
    expect(kairos('2024-11-03T06:30:00Z').subtract(1, 'hour').toISOString()).toBe(
      '2024-11-03T05:30:00.000Z'
    );
  });

  inZone('America/New_York')('DST: calendar days keep the wall-clock time', () => {
    const before = kairos('2024-03-09T12:00:00');
    const after = before.add(1, 'day');
    expect(after.format('YYYY-MM-DD HH:mm')).toBe('2024-03-10 12:00');
    expect(after.valueOf() - before.valueOf()).toBe(23 * 3600 * 1000);
    expect(after.diff(before, 'day')).toBe(1);
    expect(after.diff(before, 'hour')).toBe(23);
  });

  inZone('America/New_York')('DST: spring-forward gap times move forward', () => {
    expect(kairos('2024-03-10T02:30:00').format('HH:mm')).toBe('03:30');
  });

  inZone('America/New_York')('DST: startOf/endOf stay inside a repeated hour', () => {
    const secondOccurrence = kairos('2024-11-03T06:30:00Z'); // 01:30 EST
    expect(secondOccurrence.startOf('hour').toISOString()).toBe('2024-11-03T06:00:00.000Z');
    expect(secondOccurrence.endOf('hour').toISOString()).toBe('2024-11-03T06:59:59.999Z');
    expect(kairos('2024-11-03T12:00:00').endOf('day').diff(kairos('2024-11-03'), 'hour')).toBe(24);
  });
});

describe('UTC mode', () => {
  test('getters, arithmetic and startOf use UTC and the mode survives cloning', () => {
    const utc = kairos.utc('2024-06-15T14:30:00');
    expect(utc.hour()).toBe(14);
    expect(utc.add(1, 'hour').format('HH:mm')).toBe('15:30');
    expect(utc.add(1, 'hour').hour()).toBe(15);
    expect(utc.startOf('day').toISOString()).toBe('2024-06-15T00:00:00.000Z');
    expect(utc.endOf('month').toISOString()).toBe('2024-06-30T23:59:59.999Z');
    expect((utc.hour(0) as any).toISOString()).toBe('2024-06-15T00:30:00.000Z');
    expect(utc.clone().format('YYYY-MM-DD HH:mm Z')).toBe('2024-06-15 14:30 +00:00');
    expect(kairos(utc).hour()).toBe(14);
    expect(utc.offset()).toBe(0);
  });

  test('array and object input in UTC mode', () => {
    expect(kairos.utc([2024, 0, 31, 23]).toISOString()).toBe('2024-01-31T23:00:00.000Z');
    expect(kairos.utc({ year: 2024, month: 2, day: 29 }).toISOString()).toBe(
      '2024-02-29T00:00:00.000Z'
    );
  });

  test('timezone plugin utc()/local() keep the instant', () => {
    const local = kairos('2024-06-15T12:00:00');
    const utc = local.utc();
    expect(utc.valueOf()).toBe(local.valueOf());
    expect(utc.isUTC()).toBe(true);
    expect(utc.format('HH:mm')).toBe(local.toDate().toISOString().slice(11, 16));
    expect(utc.utcOffset()).toBe(0);
    expect(utc.local().valueOf()).toBe(local.valueOf());
    expect(utc.local().format('HH:mm')).toBe('12:00');
    expect(local.tz('UTC').valueOf()).toBe(local.valueOf());
  });

  test('TimezoneManager offsets ignore milliseconds and convertTimezone is exact near DST', () => {
    expect(TimezoneManager.getOffset(new Date('2024-01-01T00:00:00.500Z'), 'UTC')).toBe(0);
    expect(TimezoneManager.getOffset(new Date('2024-01-01T00:00:00.999Z'), 'Asia/Kolkata')).toBe(
      330
    );
    // 2024-03-10 03:30 in New York (EDT) is 07:30Z -> 08:30 in London (GMT)
    const converted = TimezoneManager.convertTimezone(
      new Date(2024, 2, 10, 3, 30),
      'America/New_York',
      'Europe/London'
    );
    expect([converted.getHours(), converted.getMinutes()]).toEqual([7, 30]);
  });
});

describe('parsing', () => {
  test('impossible calendar dates are invalid instead of rolling over', () => {
    for (const input of [
      '2024-02-30',
      '2023-02-29',
      '2024-04-31',
      '02/30/2024',
      '30.02.2024',
      '2024-02-30T10:00:00',
      '2024-02-30T10:00:00Z',
      '2024-01-01T25:00:00',
      '2024-01-01T12:60',
    ]) {
      expect(kairos(input).isValid()).toBe(false);
    }
    expect(kairos('2024-02-29').format()).toBe('2024-02-29');
  });

  test('strict mode throws on invalid strings', () => {
    kairos.strict(true);
    expect(() => kairos('2024-02-30')).toThrow(/Invalid date string/);
    expect(() => kairos('not a date')).toThrow(/Invalid date string/);
    expect(kairos('2024-02-28').isValid()).toBe(true);
  });

  test('ISO 8601 offsets, fractions, week and ordinal dates', () => {
    const cases: Array<[string, string]> = [
      ['2024-01-01T12:00:00-05:00', '2024-01-01T17:00:00.000Z'],
      ['2024-01-01T12:00:00+0530', '2024-01-01T06:30:00.000Z'],
      ['2024-01-01T12:00:00+05', '2024-01-01T07:00:00.000Z'],
      ['2024-01-01T12:00:00-00:30', '2024-01-01T12:30:00.000Z'],
      ['2024-03-10T07:00:00+05:30', '2024-03-10T01:30:00.000Z'],
      ['2024-01-01T12:00:00.123456789Z', '2024-01-01T12:00:00.123Z'],
      ['2024-01-01T12:00:00.5Z', '2024-01-01T12:00:00.500Z'],
      ['2024-01-01T12:00:00,25Z', '2024-01-01T12:00:00.250Z'],
      ['2024-01-01T12:00Z', '2024-01-01T12:00:00.000Z'],
      ['2024-01-01 12:00:00Z', '2024-01-01T12:00:00.000Z'],
      ['2024-12-31T24:00:00Z', '2025-01-01T00:00:00.000Z'],
    ];
    for (const [input, iso] of cases) {
      expect(kairos(input).toISOString()).toBe(iso);
      expect(kairos.parseISO(input).toISOString()).toBe(iso);
    }
    // Week dates (ISO week-numbering year may differ from the calendar year)
    expect(kairos('2024-W03-2').format()).toBe('2024-01-16');
    expect(kairos('2020-W01-1').format()).toBe('2019-12-30');
    expect(kairos('2020-W53-7').format()).toBe('2021-01-03');
    expect(kairos('2021-W53').isValid()).toBe(false);
    // Ordinal dates
    expect(kairos('2024-366').format()).toBe('2024-12-31');
    expect(kairos('2023-366').isValid()).toBe(false);
    expect(parseISO8601('June 1, 2024')).toBeUndefined();
    expect(parseISO8601('2024-13-01')).toBeNull();
    expect(new ISOParser().parse('2024-02-30')).toBeNull();
  });

  test('toISO() returns the UTC instant', () => {
    expect(kairos('2024-01-01T12:00:00Z').toISO()).toBe('2024-01-01T12:00:00.000Z');
    expect(kairos('2024-01-01T12:00:00+02:00').toISO()).toBe('2024-01-01T10:00:00.000Z');
    expect(kairos('2024-01-15').toISO(false)).toBe('2024-01-15');
    expect(kairos.utc('2024-01-15T23:30:00').toISO(false)).toBe('2024-01-15');
  });

  test('years 0-99 are not remapped to 1900-1999', () => {
    expect(kairos('0050-06-01').year()).toBe(50);
    expect(kairos({ year: 50, month: 1, day: 1 }).year()).toBe(50);
    expect(kairos([99, 0, 1]).year()).toBe(99);
    expect(kairos('0050-06-01').format('YYYY-MM-DD')).toBe('0050-06-01');
  });

  test('array and object input (README)', () => {
    expect(kairos([2024, 5, 15]).format()).toBe('2024-06-15');
    expect(kairos([2024, 5, 15, 14, 30, 5, 120]).format('YYYY-MM-DD HH:mm:ss.SSS')).toBe(
      '2024-06-15 14:30:05.120'
    );
    expect(kairos({ year: 2024, month: 6 }).format()).toBe('2024-06-01');
    expect(kairos({ year: 2024, month: 6, date: 15 } as any).format()).toBe('2024-06-15');
    expect(kairos([2024, 1, 30]).isValid()).toBe(false);
    expect(kairos([]).isValid()).toBe(false);
    expect(kairos(['2024'] as any).isValid()).toBe(false);
    expect(kairos({ year: 2024, month: 13 }).isValid()).toBe(false);
  });

  test('unix plugin uses UTC for its range check', () => {
    expect(kairos.unix(0).toISOString()).toBe('1970-01-01T00:00:00.000Z');
    expect(kairos.isUnixTimestamp(0)).toBe(true);
    expect(kairos.unix(2524608000).toISOString()).toBe('2050-01-01T00:00:00.000Z');
  });

  test('flexible parser rejects rolled-over dates', () => {
    expect(kairos.parseFlexible('2024-02-30')).toBeNull();
    expect(kairos.parseFlexible('Feb 30, 2024')).toBeNull();
    expect(kairos.parseFlexible('20240230')).toBeNull();
    expect(kairos.parseFlexible('31 April 2024')).toBeNull();
    expect(kairos.parseFlexible('Feb 29, 2024').format()).toBe('2024-02-29');
  });

  test('flexible relative phrases use calendar arithmetic', () => {
    vi.useFakeTimers({ now: new Date(2024, 2, 31, 12, 0, 0) });
    try {
      expect(kairos.parseFlexible('1 month ago').format()).toBe('2024-02-29');
      expect(kairos.parseFlexible('in 2 days').format('YYYY-MM-DD HH:mm')).toBe('2024-04-02 12:00');
      expect(kairos.parseFlexible('1 week ago').format('YYYY-MM-DD HH:mm')).toBe(
        '2024-03-24 12:00'
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('formatting', () => {
  const date = kairos('2024-12-25T09:05:03.007');

  test('README token table', () => {
    expect(date.format('MMMM D, YYYY')).toBe('December 25, 2024');
    expect(kairos('2024-05-15T09:05:00').format('MMMM D, YYYY h:mm a')).toBe(
      'May 15, 2024 9:05 am'
    );
    expect(kairos('2024-06-15 14:30:00').format('MMM D, YYYY h:mm A')).toBe('Jun 15, 2024 2:30 PM');
    expect(date.format('YYYY YY M MM D DD dddd ddd dd d')).toBe(
      '2024 24 12 12 25 25 Wednesday Wed We 3'
    );
    expect(date.format('H HH h hh m mm s ss SSS SS S')).toBe('9 09 9 09 5 05 3 03 007 00 0');
    expect(date.format('Do Qo Q DDD DDDD W')).toBe('25th 4th 4 360 360 52');
    expect(kairos('2024-01-05').format('DDD DDDD Do')).toBe('5 005 5th');
    expect(kairos.utc('2024-06-15T14:30:00').format('Z ZZ X x')).toBe(
      '+00:00 +0000 1718461800 1718461800000'
    );
  });

  test('adjacent tokens, escapes and literal text', () => {
    expect(kairos('2024-01-15').format('YYYYMMDD')).toBe('20240115');
    expect(kairos('2024-01-15T10:07').format('HH[h]mm')).toBe('10h07');
    expect(kairos('2024-01-15T10:00').format('[Today is] dddd [at] h A')).toBe(
      'Today is Monday at 10 AM'
    );
    expect(kairos('2024-01-15').format('[YYYY]')).toBe('YYYY');
  });

  test('ordinals for 11-13 and 111-113', () => {
    expect(kairos('2024-01-11').format('Do')).toBe('11th');
    expect(kairos('2024-04-21').format('DDDo')).toBe('112th');
    expect(TokenFormatter.TOKENS.Do(new Date(2024, 0, 22))).toBe('22nd');
  });

  test('long-date tokens use the current locale', () => {
    expect(kairos('2024-07-14').format('LL')).toBe('July 14, 2024');
    kairos.setLocale('fr-FR');
    expect(kairos('2024-07-14').format('LLLL')).toBe('dimanche 14 juillet 2024 00:00');
    expect(kairos('2024-07-14').format('dddd D MMMM')).toBe('dimanche 14 juillet');
    expect(kairos.locale()).toBe('fr-FR');
    expect(() => kairos.locale('xx-XX')).toThrow(/not found/);
  });

  test('TokenFormatter delegates to the single-pass formatter', () => {
    const formatter = new TokenFormatter();
    expect(formatter.format(new Date(2024, 11, 25), 'MMMM D, YYYY')).toBe('December 25, 2024');
    expect(formatter.format(new Date(NaN), 'YYYY')).toBe('Invalid Date');
  });

  test('invalid dates format as "Invalid Date" and serialize to null', () => {
    expect(kairos('nope').format('YYYY')).toBe('Invalid Date');
    expect(JSON.stringify({ d: kairos('nope') })).toBe('{"d":null}');
    expect(JSON.stringify({ d: kairos('2024-01-01T00:00:00Z') })).toBe(
      '{"d":"2024-01-01T00:00:00.000Z"}'
    );
  });
});

describe('comparison and diff', () => {
  const d1 = kairos('2024-06-15');
  const d2 = kairos('2024-06-20');

  test('unit-aware comparisons (README)', () => {
    expect(d1.isSame(d2, 'month')).toBe(true);
    expect(d1.isSame(d2, 'day')).toBe(false);
    expect(d1.isSame(d2)).toBe(false);
    expect(d1.isBefore(d2, 'month')).toBe(false);
    expect(d1.isBefore(d2, 'day')).toBe(true);
    expect(d2.isAfter(d1, 'year')).toBe(false);
    expect(d1.isSameOrBefore('2024-06-15')).toBe(true);
    expect(d1.isSameOrAfter('2024-06-16')).toBe(false);
    expect(d1.isBefore('2024-06-16')).toBe(true);
  });

  test('isBetween inclusivity', () => {
    const start = kairos('2024-06-01');
    expect(d1.isBetween(start, d2)).toBe(true);
    expect(start.isBetween(start, d2)).toBe(false);
    expect(start.isBetween(start, d2, null, '[]')).toBe(true);
    expect(d2.isBetween(start, d2, null, '[)')).toBe(false);
    expect(d2.isBetween(start, d2, 'day', '(]')).toBe(true);
  });

  test('diff in calendar and fixed units', () => {
    expect(d1.diff(d2, 'days')).toBe(-5);
    expect(d2.diff(d1, 'day')).toBe(5);
    expect(d2.diff(d1)).toBe(5 * 86400000);
    expect(kairos('2024-02-29').diff('2024-01-31', 'month')).toBe(1);
    expect(kairos('2024-03-31').diff('2024-01-31', 'months')).toBe(2);
    expect(kairos('2025-02-28').diff('2024-02-29', 'year')).toBe(1); // moment.js semantics
    expect(kairos('2025-02-27').diff('2024-02-29', 'year')).toBe(0);
    expect(kairos('2025-03-01').diff('2024-02-29', 'year')).toBe(1);
    expect(kairos('2024-07-01').diff('2024-01-01', 'quarter')).toBe(2);
    expect(kairos('2024-01-16').diff('2024-01-01', 'week')).toBe(2);
    expect(kairos('2024-01-01T12:00').diff('2024-01-01T00:00', 'day', true)).toBe(0.5);
    expect(kairos('2024-01-01T00:00:01.5').diff('2024-01-01T00:00:00', 'second')).toBe(1);
    expect(kairos('2024-01-01T00:00:00').diff('2024-01-01T00:00:01.5', 'second')).toBe(-1);
  });

  test('invalid operands never compare true and diff is NaN', () => {
    const invalid = kairos('invalid');
    expect(invalid.isBefore(d1)).toBe(false);
    expect(invalid.isAfter(d1)).toBe(false);
    expect(invalid.isSame(invalid)).toBe(false);
    expect(d1.isBetween(invalid, d2)).toBe(false);
    expect(Number.isNaN(d1.diff(invalid, 'day'))).toBe(true);
  });
});

describe('plugins', () => {
  test('range iteration does not drift and rejects unknown units', () => {
    const months = new DateRange(new Date(2024, 0, 31), new Date(2024, 4, 31), 'month')
      .toArray()
      .map((d) => kairos(d).format());
    expect(months).toEqual(['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30', '2024-05-31']);
    expect(
      () => new DateRange(new Date(2024, 0, 1), new Date(2024, 0, 3), 'fortnight' as any)
    ).toThrow(/Unknown unit/);
    expect(new DateRange(new Date(2024, 0, 1), new Date(2024, 0, 3)).count()).toBe(3);
  });

  test('hourly ranges are exact elapsed hours', () => {
    const hours = new DateRange(
      new Date('2024-11-03T04:00:00Z'),
      new Date('2024-11-03T07:00:00Z'),
      'hour'
    ).toArray();
    expect(hours.map((d) => d.toISOString())).toEqual([
      '2024-11-03T04:00:00.000Z',
      '2024-11-03T05:00:00.000Z',
      '2024-11-03T06:00:00.000Z',
      '2024-11-03T07:00:00.000Z',
    ]);
  });

  test('calendar week numbers use calendar days', () => {
    expect(kairos('2024-06-16').week()).toBe(25);
    expect(kairos('2021-06-10').isoWeek()).toBe(23);
    expect(kairos('2021-04-15').isoWeek()).toBe(15);
    expect(kairos('2021-01-03').isoWeek()).toBe(53);
    expect(kairos('2024-12-30').isoWeek()).toBe(1);
    expect(isoWeek(new Date(2026, 11, 31))).toBe(53);
    expect(calendarDaysBetween(new Date(2024, 0, 1), new Date(2024, 11, 31))).toBe(365);
    expect(calendarDaysBetween(new Date(2023, 11, 31, 23), new Date(2024, 0, 1, 1))).toBe(1);
  });

  test('relative calendar() (README)', () => {
    const ref = kairos('2024-06-15T12:00:00');
    expect(kairos('2024-06-15T14:30:00').calendar(ref)).toBe('Today at 2:30 PM');
    expect(kairos('2024-06-14T09:00:00').calendar(ref)).toBe('Yesterday at 9:00 AM');
    expect(kairos('2024-06-16T09:00:00').calendar(ref)).toBe('Tomorrow at 9:00 AM');
    expect(kairos('2024-06-11T10:00:00').calendar(ref)).toBe('Last Tuesday at 10:00 AM');
    expect(kairos('2024-06-19T20:00:00').calendar(ref)).toBe('Wednesday at 8:00 PM');
    expect(kairos('2024-07-01T20:00:00').calendar(ref)).toBe('07/01/2024');
    expect(kairos('2024-06-15T14:30:00').calendar(ref, { sameDay: '[Now-ish]' })).toBe('Now-ish');
  });

  test('holiday engine: rules with the same name do not share cached dates', () => {
    const engine = new HolidayEngine();
    const a: HolidayRule[] = [{ name: 'Company Day', type: 'fixed', rule: { month: 3, day: 1 } }];
    const b: HolidayRule[] = [{ name: 'Company Day', type: 'fixed', rule: { month: 4, day: 1 } }];
    expect(engine.isHoliday(new Date(2024, 2, 1), a)).not.toBeNull();
    expect(engine.isHoliday(new Date(2024, 3, 1), b)).not.toBeNull();
    expect(engine.isHoliday(new Date(2024, 2, 1), b)).toBeNull();
  });

  test('holiday engine: observed dates across the year boundary', () => {
    const engine = new HolidayEngine();
    const rules: HolidayRule[] = [
      {
        name: "New Year's Day",
        type: 'fixed',
        rule: { month: 1, day: 1 },
        observedRule: { type: 'nearest-weekday' },
      },
    ];
    // January 1, 2022 was a Saturday -> observed Friday, December 31, 2021
    expect(engine.isHoliday(new Date(2021, 11, 31), rules)?.name).toBe("New Year's Day");
    expect(
      engine.getHolidaysInRange(new Date(2021, 11, 1), new Date(2021, 11, 31), rules)
    ).toHaveLength(1);
  });

  test('holiday engine: returned dates are copies and rule changes are seen', () => {
    const engine = new HolidayEngine();
    const rules: HolidayRule[] = [{ name: 'X', type: 'fixed', rule: { month: 3, day: 1 } }];
    engine.getHolidaysForYear(2024, rules)[0].date.setFullYear(1999);
    engine.isHoliday(new Date(2024, 2, 1), rules)!.date.setFullYear(1999);
    expect(engine.isHoliday(new Date(2024, 2, 1), rules)).not.toBeNull();
    rules.push({ name: 'Y', type: 'fixed', rule: { month: 3, day: 2 } });
    expect(engine.isHoliday(new Date(2024, 2, 2), rules)?.name).toBe('Y');
    rules[1].active = false;
    expect(engine.isHoliday(new Date(2024, 2, 2), rules)).toBeNull();
  });

  test('holiday engine works without installing the calculator plugins', () => {
    const engine = new HolidayEngine();
    const rules: HolidayRule[] = [
      { name: 'Easter', type: 'easter-based', rule: { offset: 0 } },
      { name: 'Thanksgiving', type: 'nth-weekday', rule: { month: 11, weekday: 4, nth: 4 } },
    ];
    expect(engine.isHoliday(new Date(2024, 2, 31), rules)?.name).toBe('Easter');
    expect(engine.isHoliday(new Date(2024, 10, 28), rules)?.name).toBe('Thanksgiving');
  });
});

describe('plugin system', () => {
  test('use() accepts module namespace objects (CommonJS require of the ESM build)', () => {
    const namespace = { default: { name: 'ns-test-plugin', install: vi.fn() }, other: 1 };
    kairos.use(namespace);
    expect(namespace.default.install).toHaveBeenCalledTimes(1);
    expect(kairos.plugins.has('ns-test-plugin')).toBe(true);
  });

  test('use() rejects invalid plugins with a clear error', () => {
    expect(() => kairos.use({} as any)).toThrow(/Invalid plugin/);
    expect(() => kairos.use({ name: 'x' } as any)).toThrow(/Invalid plugin/);
  });

  test('a plugin whose install() throws can be installed again later', () => {
    let attempts = 0;
    const flaky = {
      name: 'flaky-test-plugin',
      install() {
        attempts++;
        if (attempts === 1) throw new Error('boom');
      },
    };
    expect(() => kairos.use(flaky)).toThrow('boom');
    kairos.use(flaky);
    expect(attempts).toBe(2);
    expect(kairos.plugins.has('flaky-test-plugin')).toBe(true);
  });

  test('extend() ignores prototype-polluting keys', () => {
    const methods = Object.create(null);
    methods['__proto__'] = () => 'polluted';
    methods.constructor = () => 'polluted';
    methods.hardeningSafeMethod = () => 'ok';
    kairos.extend(methods);
    expect(kairos('2024-01-01').hardeningSafeMethod()).toBe('ok');
    expect(Object.getPrototypeOf(Object.getPrototypeOf(kairos('2024-01-01')))).toBe(
      Object.prototype
    );
  });

  test('setup helpers work (they used require() and threw in ESM)', () => {
    expect(() => indexModule.setupBasic()).not.toThrow();
    expect(() => indexModule.setupWithBusiness()).not.toThrow();
    expect(() => indexModule.setupWithLocales()).not.toThrow();
    const full = indexModule.setupFull();
    expect(full('2024-12-25').isHoliday()).toBe(true);
    expect(full('2024-12-25').getHolidayName()).toBe('Christmas Day');
    expect(full.getHolidays(2024).length).toBeGreaterThan(5);
  });

  test('VERSION matches package.json', async () => {
    const { readFileSync } = await import('node:fs');
    const pkg = JSON.parse(readFileSync(`${__dirname}/../../package.json`, 'utf8'));
    expect(indexModule.VERSION).toBe(pkg.version);
  });
});

describe('timers do not keep the process alive', () => {
  test('memory monitor interval is unref()ed', () => {
    globalMemoryMonitor.start();
    try {
      const interval = (globalMemoryMonitor as any).interval;
      expect(typeof interval.hasRef).toBe('function');
      expect(interval.hasRef()).toBe(false);
    } finally {
      globalMemoryMonitor.stop();
    }
  });

  test('operation timeouts are cleared once the operation settles', async () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    try {
      const result = await executeWithErrorHandling({
        name: 'op',
        component: 'test',
        input: 1,
        skipValidation: true,
        operation: (x: number) => x + 1,
        timeout: 60000,
      });
      expect(result.success).toBe(true);
      expect(result.data).toBe(2);
      expect(clearSpy).toHaveBeenCalled();
    } finally {
      clearSpy.mockRestore();
    }
  });
});
