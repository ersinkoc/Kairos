/**
 * Regression tests for the 2026-12-02 audit (round 6): relative-time rounding, UTC
 * ranges, plugin method collisions and exact duration strings. Instants are UTC and
 * the assertions hold in every zone that test:tz runs (UTC-mode invariants only fail
 * before the fix in zones with DST or a non-zero offset).
 */
import { describe, expect, test, vi } from 'vitest';
import { setupFull } from '../../src/index.js';
import { Duration } from '../../src/plugins/duration/duration.js';
import { DateRange } from '../../src/plugins/range/range.js';
import { RelativeTimeCalculator } from '../../src/plugins/relative/relative-time.js';

const kairos = setupFull() as any;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('relative time rounds every unit from the exact difference', () => {
  const calc = new RelativeTimeCalculator();

  test.each([
    [89 * MINUTE, 'an hour ago'],
    [89.5 * MINUTE, 'an hour ago'],
    [90 * MINUTE, '2 hours ago'],
    [149.5 * MINUTE, '2 hours ago'],
    [59.75 * HOUR, '2 days ago'],
    [89.5 * SECOND, 'a minute ago'],
    [90 * SECOND, '2 minutes ago'],
  ])('%d ms ago', (ms, expected) => {
    expect(calc.format(-ms)).toBe(expected);
  });

  test('plural forms never show 1', () => {
    for (let ms = 0; ms < 3 * 365.25 * DAY; ms += ms < 3 * DAY ? 7 * SECOND : 37 * MINUTE) {
      expect(calc.format(ms, true)).not.toMatch(/^1 /);
    }
  });
});

describe('ranges keep the UTC mode of their start instance', () => {
  test('UTC day steps are exactly 24 hours across DST changes', () => {
    for (const [from, to] of [
      ['2024-03-09T12:00:00Z', '2024-03-12T12:00:00Z'],
      ['2024-11-02T12:00:00Z', '2024-11-05T12:00:00Z'],
      ['2024-03-30T12:00:00Z', '2024-04-02T12:00:00Z'],
      ['2024-10-05T12:00:00Z', '2024-10-08T12:00:00Z'],
    ]) {
      const days = kairos.utc(from).range(kairos.utc(to), 'day').toArray() as Date[];
      expect(days.map((d) => d.toISOString().slice(11))).toEqual(Array(4).fill('12:00:00.000Z'));
    }
  });

  test('weekday filters use UTC weekdays', () => {
    // 23:30Z is already the next day east of UTC (Sydney, Kolkata)
    const range = kairos.utc('2024-01-05T23:30:00Z').range(kairos.utc('2024-01-08T23:30:00Z'));
    expect(range.isUTC()).toBe(true);
    expect((range.weekends() as Date[]).map((d) => d.toISOString())).toEqual([
      '2024-01-06T23:30:00.000Z',
      '2024-01-07T23:30:00.000Z',
    ]);
    expect(range.chunk(2).every((r: DateRange) => r.isUTC())).toBe(true);
    expect(new DateRange(new Date(0), new Date(DAY)).isUTC()).toBe(false);
  });

  test('UTC month steps clamp to the end of the UTC month', () => {
    const months = kairos
      .utc('2024-01-31T00:00:00Z')
      .range(kairos.utc('2024-03-31T00:00:00Z'), 'month')
      .toArray() as Date[];
    expect(months.map((d) => d.toISOString().slice(0, 10))).toEqual([
      '2024-01-31',
      '2024-02-29',
      '2024-03-31',
    ]);
  });
});

describe('plugin method collisions', () => {
  test('a plugin replacing another plugin method wins and warns once, naming both', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      kairos.use({ name: 'r6-first', install: (k: any) => k.extend({ r6Method: () => 1 }) });
      kairos.use({ name: 'r6-second', install: (k: any) => k.extend({ r6Method: () => 2 }) });
      expect(kairos().r6Method()).toBe(2);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toMatch(
        /"r6-second" replaces .*r6Method\(\).*"r6-first"/
      );
    } finally {
      warn.mockRestore();
    }
  });

  test('fallback methods never replace an existing method', () => {
    kairos.use({
      name: 'r6-fallback',
      install: (k: any) => k.extend({ fromNow: () => 'fallback' }, { fallback: true }),
    });
    expect(kairos(Date.now() - 2 * HOUR).fromNow()).toBe('2 hours ago');
  });

  test('calendar and business-workday share one isWeekend in UTC and local mode', () => {
    const fridayUtc = kairos.utc('2024-01-05T23:30:00Z');
    expect(fridayUtc.isWeekend()).toBe(false);
    expect(fridayUtc.isWeekday()).toBe(true);
    expect(kairos.utc('2024-01-06T00:30:00Z').isWeekend()).toBe(true);
  });

  test('methods several locales define answer for the active locale', () => {
    const names = (list: Array<{ name: string }>) => list.map((h) => h.name);
    try {
      kairos.locale('tr-TR');
      expect(kairos('2024-04-23').isPublicHoliday()).toBe(true);
      expect(names(kairos().getPublicHolidays())).toContain('Cumhuriyet Bayramı');
      kairos.locale('ja-JP');
      expect(kairos('2024-05-03').isPublicHoliday()).toBe(true);
      kairos.locale('en-US');
      expect(names(kairos().getFederalHolidays())).toContain('Independence Day');
      kairos.locale('de-DE');
      expect(names(kairos().getFederalHolidays())).toContain('Tag der Deutschen Einheit');
    } finally {
      kairos.locale('en-US');
    }
  });
});

describe('Duration ISO strings', () => {
  test('fractional seconds are printed exactly', () => {
    expect(new Duration(3579).toISOString()).toBe('PT3.579S');
    expect(new Duration(1087387).toISOString()).toBe('PT18M7.387S');
    expect(new Duration(-1386).toISOString()).toBe('-PT1.386S');
  });

  test('new Duration(d.toISOString()) equals d for generated durations', () => {
    // Deterministic LCG: whole milliseconds from 1 ms to ~300 years, both signs
    let seed = 42;
    const next = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 5000; i++) {
      const ms = Math.round((next() * 2 - 1) * 10 ** Math.floor(next() * 13)) + 0;
      const iso = new Duration(ms).toISOString();
      expect(new Duration(iso).asMilliseconds(), iso).toBe(ms);
      expect(iso).not.toMatch(/\.\d{4,}S$/);
    }
    for (let i = 0; i < 2000; i++) {
      const d = new Duration({
        years: Math.floor(next() * 3),
        months: Math.floor(next() * 12),
        weeks: Math.floor(next() * 5),
        days: Math.floor(next() * 31),
        hours: Math.floor(next() * 24),
        minutes: Math.floor(next() * 60),
        seconds: Math.floor(next() * 60),
        milliseconds: Math.floor(next() * 1000),
      });
      expect(new Duration(d.toISOString()).asMilliseconds()).toBe(d.asMilliseconds());
    }
  });

  test('months and years are the documented averages (30.44 and 365.25 days)', () => {
    expect(new Duration('P1M').asDays()).toBe(30.44);
    expect(new Duration('P1Y').asDays()).toBe(365.25);
    // addDuration adds that many milliseconds, not calendar months
    const jan1 = kairos.utc('2024-01-01T00:00:00Z');
    expect(jan1.addDuration({ months: 1 }).toISOString()).toBe('2024-01-31T10:33:36.000Z');
    expect(jan1.add(1, 'month').toISOString()).toBe('2024-02-01T00:00:00.000Z');
  });
});
