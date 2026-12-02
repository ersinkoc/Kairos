/**
 * Regression tests for parsing defects found in the 2026-12-02 audit.
 *
 * None of these depend on the machine's time zone: instants are compared as ISO strings
 * (UTC) and calendar fields are read from strings without an offset. The RFC 2822 case
 * only fails on the old code when the process is not in UTC (`npm run test:coverage`
 * runs in America/New_York, `npm run test:tz` in several zones).
 */
import { describe, test, expect, afterEach } from 'vitest';
import kairos from '../../src/core/plugin-system.js';
import rfc2822Plugin, { RFC2822Parser } from '../../src/plugins/parse/rfc2822.js';
import flexiblePlugin from '../../src/plugins/parse/flexible.js';
import unixPlugin from '../../src/plugins/parse/unix.js';
import timezonePlugin, { TimezoneManager } from '../../src/plugins/timezone/timezone.js';

// Same relative order as setupFull(): the flexible parser is installed before the parsers
// that wrap kairos.parse after it, so its options must be passed down the chain.
kairos.use([flexiblePlugin, rfc2822Plugin, unixPlugin, timezonePlugin]);

afterEach(() => {
  kairos.strict(false);
});

describe('RFC 2822 parsing uses the offset in the string, not the host zone', () => {
  test.each([
    ['Tue, 15 Jan 2008 21:52:07 +0000', '2008-01-15T21:52:07.000Z'],
    ['Tue, 15 Jan 2008 21:52:07 GMT', '2008-01-15T21:52:07.000Z'],
    ['Tue, 15 Jan 2008 21:52:07 -0500', '2008-01-16T02:52:07.000Z'],
    ['Tue, 15 Jan 2008 21:52:07 +0545', '2008-01-15T16:07:07.000Z'],
    ['Wed, 02 Oct 2002 08:00:00 EST', '2002-10-02T13:00:00.000Z'],
    ['Sat, 01 Jan 2022 00:15:00 +1300', '2021-12-31T11:15:00.000Z'],
    ['Sun, 10 Mar 2024 02:30:00 +0000', '2024-03-10T02:30:00.000Z'],
  ])('%s', (input, expected) => {
    expect(new RFC2822Parser().parse(input)?.toISOString()).toBe(expected);
    expect(kairos.parseRFC2822(input).toISOString()).toBe(expected);
    expect(kairos.parse(input).toISOString()).toBe(expected);
  });

  test('impossible days are still rejected and format() output parses back', () => {
    const parser = new RFC2822Parser();
    expect(parser.parse('29 Feb 2023 12:00 +0000')).toBeNull();
    const date = new Date('2024-07-01T12:34:56Z');
    expect(parser.parse(parser.format(date))?.getTime()).toBe(date.getTime());
  });
});

describe('strings for the native parser never roll an impossible day over', () => {
  test.each([
    '2024/02/30',
    '2023/02/29',
    '2024-2-30',
    '2024.04.31',
    '2024/02/30 10:00',
    'Feb 30, 2024',
    '30 Feb 2024',
    'June 31, 2024',
    'Fri Feb 30 2024',
    'Sat, 30 Feb 2024 10:00:00 GMT',
  ])('%s is invalid', (input) => {
    expect(kairos(input).isValid()).toBe(false);
    expect(kairos.utc(input).isValid()).toBe(false);
  });

  test('strict mode throws for them', () => {
    kairos.strict(true);
    expect(() => kairos('2024/02/30')).toThrow();
  });

  test.each([
    ['2024/02/29', '2024-02-29'],
    ['2024-2-3', '2024-02-03'],
    ['Feb 29, 2024', '2024-02-29'],
    ['29 Feb 2024', '2024-02-29'],
    ['June 30, 2024', '2024-06-30'],
    ['Fri Mar 1 2024', '2024-03-01'],
  ])('%s still parses', (input, expected) => {
    expect(kairos(input).format('YYYY-MM-DD')).toBe(expected);
  });
});

describe('flexible parsing with { european: true } reads slashes as DD/MM/YYYY', () => {
  const eu = { european: true };
  const fmt = (k: any) => (k ? k.format('YYYY-MM-DD HH:mm:ss') : null);

  test.each([
    ['05/06/2024', '2024-06-05 00:00:00'],
    ['05/06/2024 10:30', '2024-06-05 10:30:00'],
    ['05/06/2024 10:30:15', '2024-06-05 10:30:15'],
    ['31/12/2024', '2024-12-31 00:00:00'],
  ])('%s', (input, expected) => {
    expect(fmt(kairos.parseFlexible(input, eu))).toBe(expected);
    expect(fmt(kairos.parse(input, eu))).toBe(expected);
  });

  test('impossible european dates are rejected; US mode is unchanged', () => {
    expect(kairos.parseFlexible('29/02/2023', eu)).toBeNull();
    expect(kairos.parseFlexible('12/31/2024', eu)).toBeNull();
    expect(fmt(kairos.parseFlexible('05/06/2024'))).toBe('2024-05-06 00:00:00');
    expect(fmt(kairos.parseFlexible('05/06/2024 10:30'))).toBe('2024-05-06 10:30:00');
  });
});

describe('round 2', () => {
  const eu = { european: true };
  const fmt = (k: any) => (k.isValid() ? k.format('YYYY-MM-DD HH:mm') : 'Invalid');

  test('kairos.parse options reach the flexible parser through later parse plugins', () => {
    expect(fmt(kairos.parse('05-06-2024', eu))).toBe('2024-06-05 00:00');
    expect(fmt(kairos.parse('05/06/2024 10:30', eu))).toBe('2024-06-05 10:30');
    expect(kairos.parse('1700000000', eu).valueOf()).toBe(1700000000000);
  });

  test('european order also applies outside the flexible parser year range', () => {
    expect(fmt(kairos.parse('05/06/1850', eu))).toBe('1850-06-05 00:00');
    expect(fmt(kairos.parse('05-06-2150 10:30', eu))).toBe('2150-06-05 10:30');
    expect(fmt(kairos.parse('13/01/1850', eu))).toBe('1850-01-13 00:00');
    expect(fmt(kairos.parse('12/31/2024', eu))).toBe('Invalid');
    kairos.strict(true);
    expect(() => kairos.parse('12/31/2024', eu)).toThrow();
    kairos.strict(false);
    expect(fmt(kairos.parse('05/06/1850'))).toBe('1850-05-06 00:00');
  });

  test.each([
    'Tue, 15 Jan 2008 21:52:07 +0575',
    'Tue, 15 Jan 2008 21:52:07 -0060',
    'Wed, 15 Jan 2008 21:52:07 +0000',
    'Sun, 29 Feb 2024 10:00:00 GMT',
  ])('RFC 2822 %s is rejected', (input) => {
    expect(new RFC2822Parser().parse(input)).toBeNull();
    expect(kairos.isValidRFC2822(input)).toBe(false);
    expect(kairos.parse(input).isValid()).toBe(false);
    kairos.strict(true);
    expect(() => kairos.parse(input)).toThrow();
  });

  test('RFC 2822 weekday is checked in the zone of the string', () => {
    expect(kairos.parse('Tue, 15 Jan 2008 23:30:00 -0500').toISOString()).toBe(
      '2008-01-16T04:30:00.000Z'
    );
    expect(kairos.parse('Tue, 15 Jan 2008 21:52:07 +0559').toISOString()).toBe(
      '2008-01-15T15:53:07.000Z'
    );
  });

  test('subtract(x) mirrors add(x) for fractional months, quarters and years', () => {
    const base = kairos.utc('2024-06-15T10:00:00Z');
    expect(base.add(1.5, 'month').format('YYYY-MM-DD')).toBe('2024-08-15');
    expect(base.subtract(1.5, 'month').format('YYYY-MM-DD')).toBe('2024-04-15');
    expect(base.add(-1.5, 'month').format('YYYY-MM-DD')).toBe('2024-04-15');
    expect(base.subtract(2.5, 'quarter').format('YYYY-MM-DD')).toBe('2023-09-15');
    expect(base.subtract(0.5, 'year').format('YYYY-MM-DD')).toBe('2023-06-15');
    expect(base.subtract(1.4, 'month').format('YYYY-MM-DD')).toBe('2024-05-15');
  });

  test('utcOffset(n) on a UTC-mode instance measures from 0, like the getter', () => {
    const utc = kairos.utc('2024-06-15T12:00:00Z');
    expect(utc.utcOffset(utc.utcOffset()).valueOf()).toBe(utc.valueOf());
    expect(utc.utcOffset(-300).format('HH:mm')).toBe('07:00');
    expect(utc.utcOffset(345).format('HH:mm')).toBe('17:45');
    expect(utc.utcOffset(780).format('YYYY-MM-DD HH:mm')).toBe('2024-06-16 01:00');
  });

  test('parseOffset returns NaN for anything that is not an offset', () => {
    expect(TimezoneManager.parseOffset('+05:45')).toBe(345);
    expect(TimezoneManager.parseOffset('-0930')).toBe(-570);
    for (const input of ['invalid', '', '+5', '+05:60', '+24:00']) {
      expect(TimezoneManager.parseOffset(input)).toBeNaN();
    }
    expect(kairos.parseTimezoneOffset('garbage')).toBeNaN();
  });
});

describe('round 3', () => {
  const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const inZone = (zone: string) => (ZONE === zone ? test : test.skip);

  test.each([
    ['Tue, 15 Jan 2008 21:52:07 +2400', null],
    ['Tue, 15 Jan 2008 21:52:07 -9900', null],
    ['Tue, 15 Jan 2008 21:52:07 J', null],
    ['Tue, 15 Jan 2008 21:52:07 +2359', '2008-01-14T21:53:07.000Z'],
    // RFC 5322 4.3: military zones are read as -0000
    ['Tue, 15 Jan 2008 21:52:07 A', '2008-01-15T21:52:07.000Z'],
    ['Tue, 15 Jan 2008 21:52:07 N', '2008-01-15T21:52:07.000Z'],
    ['Tue, 15 Jan 2008 21:52:07 Y', '2008-01-15T21:52:07.000Z'],
  ])('RFC 2822 zone %s', (input, expected) => {
    expect(new RFC2822Parser().parse(input)?.toISOString() ?? null).toBe(expected);
  });

  test.each([
    'Wed, 15 Jan 2008 21:52:07 +0000',
    'Monday January 15 2008 10:00 GMT',
    'Fri Feb 29 2024',
    'Tues 16 Jan 2008',
  ])('core parser rejects a contradicting weekday: %s', (input) => {
    expect(kairos(input).isValid()).toBe(false);
    kairos.strict(true);
    expect(() => kairos(input)).toThrow();
  });

  test('core parser keeps matching weekdays, judged on the date as written', () => {
    expect(kairos('Tue, 15 Jan 2008 21:52:07 +0000').toISOString()).toBe(
      '2008-01-15T21:52:07.000Z'
    );
    expect(kairos('Sun, 31 Dec 2023 23:59:59 -1000').toISOString()).toBe(
      '2024-01-01T09:59:59.000Z'
    );
    const date = new Date('2024-03-10T20:30:00Z');
    expect(kairos(date.toString()).valueOf()).toBe(date.valueOf());
  });

  // Documented limitation of tz() (README "Timezone", API.md tz()): the result is built in
  // the machine's zone, so a target wall-clock time inside the machine's DST gap moves forward.
  inZone('America/New_York')('tz(): wall-clock time in the machine DST gap moves forward', () => {
    expect(kairos('2024-03-09T17:30:00Z').tz('Asia/Tokyo').format('YYYY-MM-DD HH:mm')).toBe(
      '2024-03-10 03:30'
    );
  });

  test('tz(): outside a DST gap the wall-clock time is exact; Intl gives it in every case', () => {
    expect(kairos('2024-03-09T16:30:00Z').tz('Asia/Tokyo').format('YYYY-MM-DD HH:mm')).toBe(
      '2024-03-10 01:30'
    );
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tokyo',
      dateStyle: 'short',
      timeStyle: 'short',
    });
    expect(formatter.format(kairos('2024-03-09T17:30:00Z').toDate())).toBe('10/03/2024, 02:30');
  });
});
