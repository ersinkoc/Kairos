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

kairos.use([rfc2822Plugin, flexiblePlugin]);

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
