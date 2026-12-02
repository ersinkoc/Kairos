/**
 * Regression tests for duration and relative-time defects found in the 2026-12-02 audit
 * (round 5). Plugins are installed with setupFull(), whose order (relativeTime, then
 * duration, then parse-unix) is what exposed the fromNow/toNow override. Times come from
 * fake timers and UTC instants, so nothing depends on the machine's time zone.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { setupFull } from '../../src/index.js';
import { Duration } from '../../src/plugins/duration/duration.js';

const kairos = setupFull() as any;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

afterEach(() => {
  vi.useRealTimers();
});

describe('ISO 8601 durations parse what toISOString() writes', () => {
  test('negative durations round-trip', () => {
    for (const ms of [-1, -DAY, -(2 * HOUR + 30 * MINUTE), -(400 * DAY + 5 * SECOND + 7)]) {
      expect(new Duration(new Duration(ms).toISOString()).asMilliseconds()).toBe(ms);
    }
    expect(new Duration('-PT2H').asMilliseconds()).toBe(-2 * HOUR);
    expect(kairos.duration('-P1D').asDays()).toBe(-1);
  });

  test('fractional components are honoured', () => {
    expect(new Duration('PT1.5H').asMilliseconds()).toBe(1.5 * HOUR);
    expect(new Duration('P0,5D').asMilliseconds()).toBe(12 * HOUR);
    expect(new Duration('P1W2D').asMilliseconds()).toBe(9 * DAY);
  });

  test('unparseable strings throw instead of becoming 0 ms', () => {
    for (const bad of ['garbage', '2h30m', 'P', 'PT', 'P1DT']) {
      expect(() => new Duration(bad), bad).toThrow(/Invalid duration string/);
    }
    expect(new Duration('1500').asMilliseconds()).toBe(1500);
    expect(new Duration('2 hours').asMilliseconds()).toBe(2 * HOUR);
  });

  test('month and year components are written as parsed', () => {
    expect(new Duration('P1M').toISOString()).toBe('P1M');
    expect(new Duration('P1Y').toISOString()).toBe('P1Y');
    expect(new Duration('P1Y2M3DT4H5M6S').toISOString()).toBe('P1Y2M3DT4H5M6S');
    for (const iso of ['P1M', 'P2M', 'P1Y', 'P1Y2M3DT4H5M6S']) {
      const duration = new Duration(iso);
      expect(new Duration(duration.toISOString()).asMilliseconds()).toBe(duration.asMilliseconds());
    }
  });
});

describe('relative time', () => {
  test('fromNow/toNow come from relativeTime after setupFull()', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-15T12:00:00Z'));
    const at = (ms: number) => kairos(Date.now() + ms);
    expect(at(-2 * HOUR).fromNow()).toBe('2 hours ago');
    expect(at(-SECOND).fromNow()).toBe('a few seconds ago');
    expect(at(-45 * MINUTE).fromNow(true)).toBe('an hour');
    expect(at(-2 * HOUR).toNow()).toBe('in 2 hours');
    expect(
      at(-2 * HOUR)
        .durationSince()
        .asHours()
    ).toBe(2);
  });

  test('from()/to() accept any kairos input and reject invalid dates', () => {
    const date = kairos('2024-06-15T10:00:00Z');
    expect(date.from('2024-06-15T12:00:00Z')).toBe('2 hours ago');
    expect(date.to('2024-06-15T12:00:00Z')).toBe('in 2 hours');
    expect(date.from(new Date('2024-06-15T12:00:00Z'))).toBe('2 hours ago');
    expect(kairos('not a date').from(date)).toBe('Invalid Date');
    expect(date.from(kairos('not a date'))).toBe('Invalid Date');
    expect(kairos('not a date').fromNow()).toBe('Invalid Date');
  });
});
