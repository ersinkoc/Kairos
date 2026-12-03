/**
 * Regression tests for the 2026-12-03 audit. Calendar plugin methods on UTC-mode
 * instances read UTC fields (README: "kairos.utc() instances read, write and format
 * in UTC"). The instants sit a few hours from a quarter/year boundary on both sides,
 * so a local-field read fails before the fix in every zone east or west of UTC.
 */
import { describe, expect, test } from 'vitest';
import { setupFull } from '../../src/index.js';
import { TimezoneManager } from '../../src/plugins/timezone/timezone.js';

const kairos = setupFull() as any;

describe('calendar plugin keeps the UTC mode of its instance', () => {
  test.each([
    // Sunday, March 31 2024 in UTC (April 1 east of UTC)
    ['2024-03-31T20:00:00Z', { quarter: 1, dayOfYear: 91, isoWeek: 13, daysInMonth: 31 }],
    // Monday, April 1 2024 in UTC (March 31 west of UTC)
    ['2024-04-01T03:00:00Z', { quarter: 2, dayOfYear: 92, isoWeek: 14, daysInMonth: 30 }],
  ])('%s', (iso, expected) => {
    const u = kairos.utc(iso);
    expect({
      quarter: u.quarter(),
      dayOfYear: u.dayOfYear(),
      isoWeek: u.isoWeek(),
      daysInMonth: u.daysInMonth(),
    }).toEqual(expected);
    expect(u.calendarInfo()).toMatchObject(expected);
  });

  test('year boundary and setters stay in UTC', () => {
    const east = kairos.utc('2024-12-31T20:00:00Z');
    expect([east.isoWeek(), east.isoWeekYear(), east.week(), east.weekOfMonth()]).toEqual([
      1, 2025, 53, 5,
    ]);
    expect(east.startOfQuarter().toISOString()).toBe('2024-10-01T00:00:00.000Z');
    expect(east.endOfQuarter().toISOString()).toBe('2024-12-31T23:59:59.999Z');
    expect(east.dayOfYear(60).toISOString()).toBe('2024-02-29T00:00:00.000Z');
    expect(east.dayOfYear(60).isUTC()).toBe(true);

    const west = kairos.utc('2025-01-01T03:00:00Z');
    expect([west.quarter(), west.dayOfYear(), west.weekOfMonth()]).toEqual([1, 1, 1]);
    expect(west.startOfQuarter().toISOString()).toBe('2025-01-01T00:00:00.000Z');
  });

  test('local instances are unchanged', () => {
    const local = kairos('2024-02-29T15:30:00');
    expect(local.dayOfYear(1).format('YYYY-MM-DD HH:mm')).toBe('2024-01-01 00:00');
    expect(local.endOfQuarter().format('YYYY-MM-DD HH:mm:ss.SSS')).toBe('2024-03-31 23:59:59.999');
    expect([local.quarter(), local.dayOfYear(), local.isoWeek(), local.weekOfMonth()]).toEqual([
      1, 60, 9, 5,
    ]);
  });
});

describe('timezone offsets in years 1-99', () => {
  test('getOffset and convertToTimezone do not map the year to 19xx', () => {
    const y50 = new Date(Date.UTC(2000, 5, 15, 12, 0, 0));
    y50.setUTCFullYear(50);
    expect(TimezoneManager.getOffset(y50, 'UTC')).toBe(0);
    expect(TimezoneManager.getOffset(y50, 'Asia/Tokyo')).toBe(559); // LMT +09:18:59
    const converted = TimezoneManager.convertToTimezone(y50, 'UTC');
    expect([converted.getFullYear(), converted.getMonth(), converted.getDate()]).toEqual([
      50, 5, 15,
    ]);
    expect(TimezoneManager.getOffset(new Date('2024-06-15T12:00:00Z'), 'Asia/Tokyo')).toBe(540);
  });
});

describe('holiday and business-day methods keep the UTC mode of their instance', () => {
  test.each([
    // Tuesday Dec 24 2024 in UTC (Christmas Day east of UTC)
    ['2024-12-24T20:00:00Z', false, '2024-12-26T20:00:00.000Z', '2024-12-25T00:00:00.000Z'],
    // Christmas Day in UTC (Christmas Eve west of UTC)
    ['2024-12-25T03:00:00Z', true, '2024-12-26T03:00:00.000Z', '2025-01-01T00:00:00.000Z'],
  ])('%s', (iso, holiday, nextBusinessDay, nextHoliday) => {
    const u = kairos.utc(iso);
    expect(u.isHoliday()).toBe(holiday);
    expect(u.isBusinessDay()).toBe(!holiday);
    expect(u.nextBusinessDay().toISOString()).toBe(nextBusinessDay);
    expect(u.nextBusinessDay().isUTC()).toBe(true);
    expect(u.addBusinessDays(1).toISOString()).toBe(nextBusinessDay);
    expect(u.nextHoliday().toISOString()).toBe(nextHoliday);
    expect(u.nextHoliday().isUTC()).toBe(true);
  });

  test('businessDaysBetween counts UTC calendar days', () => {
    // Mon Dec 23 23:00 UTC to Fri Dec 27 01:00 UTC: Dec 24, 26, 27 (Dec 25 is a holiday)
    expect(
      kairos.utc('2024-12-23T23:00:00Z').businessDaysBetween(kairos.utc('2024-12-27T01:00:00Z'))
    ).toBe(3);
  });

  test('local instances are unchanged', () => {
    const local = kairos('2024-12-24T12:00:00');
    expect(local.isHoliday()).toBe(false);
    expect(local.nextBusinessDay().format('YYYY-MM-DD HH:mm')).toBe('2024-12-26 12:00');
    expect(local.nextHoliday().format('YYYY-MM-DD HH:mm')).toBe('2024-12-25 00:00');
    expect(local.nextBusinessDay().isUTC()).toBe(false);
  });
});

describe('fiscal plugin keeps the UTC mode of its instance', () => {
  test.each([
    // Fiscal year starting in April: March 31 is the last day of FY2023, April 1 the first of FY2024
    ['2024-03-31T20:00:00Z', { fiscalYear: 2023, fiscalQuarter: 4 }],
    ['2024-04-01T03:00:00Z', { fiscalYear: 2024, fiscalQuarter: 1 }],
  ])('%s', (iso, expected) => {
    const u = kairos.utc(iso);
    expect(u.fiscalYear({ start: 4 })).toBe(expected.fiscalYear);
    expect(u.fiscalQuarter({ start: 4 })).toBe(expected.fiscalQuarter);
  });
});
