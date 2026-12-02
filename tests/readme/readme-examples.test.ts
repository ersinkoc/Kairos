/**
 * README examples, verbatim. Every ```javascript / ```typescript block of README.md
 * is reproduced below between `README` markers (imports omitted: they are hoisted
 * to the top of this file and point at the package source) and run. Names the
 * examples take for granted (`kairos`, `holidayEngine`, `start`, `reference`, ...)
 * are declared just before each block. The drift guard at the bottom fails when
 * the README changes without this file.
 *
 * `require()` in the CommonJS examples is a local stand-in that returns the same
 * module objects Node's require() returns for the package (the ESM source
 * namespaces: `default` plus the named exports).
 *
 * Time: the clock is frozen at a fixed local date (Saturday, June 15, 2024,
 * 16:30) so `kairos()` never reads the host's clock. Expected values are either
 * wall-clock values (the same in every zone) or computed for an explicit zone
 * (`Intl.DateTimeFormat` with `timeZone`), so the test passes under every zone of
 * `npm run test:tz`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as kairosModule from '../../src/index';
import { type Kairos, type HolidayRule, type HolidayInfo } from '../../src/index';
import * as holidayEngineModule from '../../src/plugins/holiday/engine';
import * as businessWorkdayModule from '../../src/plugins/business/workday';
import * as durationModule from '../../src/plugins/duration/duration';
import * as rangeModule from '../../src/plugins/range/range';
import * as relativeTimeModule from '../../src/plugins/relative/relative-time';
import * as timezoneModule from '../../src/plugins/timezone/timezone';
import * as localeUSModule from '../../src/plugins/locale/en-US/index';
import * as localeDEModule from '../../src/plugins/locale/de-DE/index';
import * as localeFRModule from '../../src/plugins/locale/fr-FR/index';
import * as localeESModule from '../../src/plugins/locale/es-ES/index';
import * as localeITModule from '../../src/plugins/locale/it-IT/index';
import * as localePTModule from '../../src/plugins/locale/pt-BR/index';
import * as localeRUModule from '../../src/plugins/locale/ru-RU/index';
import * as localeCNModule from '../../src/plugins/locale/zh-CN/index';
import * as localeJPModule from '../../src/plugins/locale/ja-JP/index';
import * as localeTRModule from '../../src/plugins/locale/tr-TR/index';

const kairos = kairosModule.default;
const holidayEngine = holidayEngineModule.default;
const localeUS = localeUSModule.default;

const modules: Record<string, unknown> = {
  '@oxog/kairos': kairosModule,
  '@oxog/kairos/plugins/holiday/engine': holidayEngineModule,
  '@oxog/kairos/plugins/business/workday': businessWorkdayModule,
  '@oxog/kairos/plugins/duration/duration': durationModule,
  '@oxog/kairos/plugins/range/range': rangeModule,
  '@oxog/kairos/plugins/relative/relative-time': relativeTimeModule,
  '@oxog/kairos/plugins/timezone/timezone': timezoneModule,
  '@oxog/kairos/plugins/locale/en-US': localeUSModule,
  '@oxog/kairos/plugins/locale/de-DE': localeDEModule,
  '@oxog/kairos/plugins/locale/fr-FR': localeFRModule,
  '@oxog/kairos/plugins/locale/es-ES': localeESModule,
  '@oxog/kairos/plugins/locale/it-IT': localeITModule,
  '@oxog/kairos/plugins/locale/pt-BR': localePTModule,
  '@oxog/kairos/plugins/locale/ru-RU': localeRUModule,
  '@oxog/kairos/plugins/locale/zh-CN': localeCNModule,
  '@oxog/kairos/plugins/locale/ja-JP': localeJPModule,
  '@oxog/kairos/plugins/locale/tr-TR': localeTRModule,
};

/** The README's CommonJS `require()`: the main entry is typed, plugin subpaths are `any` as in a .cjs file. */
function require(id: '@oxog/kairos'): typeof kairosModule;
function require(id: string): any;
function require(id: string): unknown {
  if (!(id in modules)) throw new Error(`README test: unknown module ${id}`);
  return modules[id];
}

/** Saturday, June 15, 2024, 16:30 on the wall clock of the active time zone. */
const NOW = new Date(2024, 5, 15, 16, 30);
const ymd = (value: Kairos) => value.format('YYYY-MM-DD');

function captureLogs(): unknown[][] {
  const logs: unknown[][] = [];
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    logs.push(args);
  });
  return logs;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  kairos.strict(false);
  kairos.locale('en-US');
});

describe('README examples', () => {
  it('Quick Start (ESM)', () => {
    const logs = captureLogs();
    // README:begin
    // Setup with holiday support
    kairos.use([holidayEngine, localeUS]);

    // Current date/time
    const now = kairos();

    // Parse dates
    const date = kairos('2024-12-25');

    // Format dates
    console.log(date.format('MMMM D, YYYY')); // December 25, 2024

    // Check holidays
    console.log(date.isHoliday()); // true
    console.log(date.getHolidayName()); // "Christmas Day"

    // Date arithmetic
    const tomorrow = date.add(1, 'day');
    const lastWeek = date.subtract(1, 'week');

    // Comparisons
    console.log(date.isBefore(tomorrow)); // true
    console.log(date.isAfter(lastWeek)); // true
    // README:end
    expect(logs).toEqual([['December 25, 2024'], [true], ['Christmas Day'], [true], [true]]);
    expect(now.valueOf()).toBe(NOW.getTime());
    expect(ymd(tomorrow)).toBe('2024-12-26');
    expect(ymd(lastWeek)).toBe('2024-12-18');
  });

  it('Quick Start (CommonJS)', () => {
    // README:begin
    const kairos = require('@oxog/kairos').default;
    kairos.use(require('@oxog/kairos/plugins/holiday/engine'));
    // README:end
    expect(kairos.plugins.has('holiday-engine')).toBe(true);
  });

  it('Core API: Creating Instances', () => {
    // README:begin
    kairos(); // Current date/time
    kairos('2024-06-15'); // ISO date (local midnight)
    kairos('2024-06-15T14:30:00+02:00'); // ISO date-time with offset
    kairos('2024-W24-6'); // ISO week date
    kairos('2024-167'); // ISO ordinal date
    kairos(1718460600000); // Unix timestamp (ms)
    kairos([2024, 5, 15]); // Array [year, monthIndex (0-11), day, hour, minute, second, ms]
    kairos({ year: 2024, month: 6 }); // Object (month is 1-12), June 1, 2024
    kairos.utc('2024-06-15 14:30'); // UTC mode
    kairos.unix(1718460600); // Unix timestamp (seconds)

    kairos('2024-02-30').isValid(); // false - impossible dates never roll over
    kairos.strict(true); // optional: throw on unparseable strings instead
    // README:end
    expect(kairos().valueOf()).toBe(NOW.getTime());
    expect(kairos('2024-06-15').valueOf()).toBe(new Date(2024, 5, 15).getTime());
    expect(kairos('2024-06-15T14:30:00+02:00').toISOString()).toBe('2024-06-15T12:30:00.000Z');
    expect(ymd(kairos('2024-W24-6'))).toBe('2024-06-15');
    expect(kairos('2024-W24-6').format('dddd')).toBe('Saturday');
    expect(ymd(kairos('2024-167'))).toBe('2024-06-15');
    expect(kairos(1718460600000).toISOString()).toBe('2024-06-15T14:10:00.000Z');
    expect(kairos([2024, 5, 15]).valueOf()).toBe(new Date(2024, 5, 15).getTime());
    expect(kairos({ year: 2024, month: 6 }).valueOf()).toBe(new Date(2024, 5, 1).getTime());
    const utc = kairos.utc('2024-06-15 14:30');
    expect(utc.toISOString()).toBe('2024-06-15T14:30:00.000Z');
    expect(utc.format('YYYY-MM-DD HH:mm Z')).toBe('2024-06-15 14:30 +00:00');
    expect(kairos.unix(1718460600).valueOf()).toBe(1718460600000);
    // Strict mode is on now: an unparseable string throws
    expect(kairos.strict()).toBe(true);
    expect(() => kairos('not a date')).toThrow();
    kairos.strict(false);
    expect(kairos('not a date').isValid()).toBe(false);
    expect(kairos('2024-02-30').isValid()).toBe(false);
  });

  it('Core API: Manipulation', () => {
    // README:begin
    const date = kairos('2024-06-15');

    date.add(1, 'day'); // Add time
    date.subtract(2, 'hours'); // Subtract time
    date.startOf('month'); // Beginning of month
    date.endOf('year'); // End of year
    date.clone(); // Create copy

    kairos('2024-01-31').add(1, 'month'); // 2024-02-29 (clamped to the month end)
    kairos('2024-02-29').add(1, 'year'); // 2025-02-28
    // README:end
    const fmt = 'YYYY-MM-DD HH:mm:ss.SSS';
    expect(date.add(1, 'day').format(fmt)).toBe('2024-06-16 00:00:00.000');
    expect(date.subtract(2, 'hours').format(fmt)).toBe('2024-06-14 22:00:00.000');
    expect(date.startOf('month').format(fmt)).toBe('2024-06-01 00:00:00.000');
    expect(date.endOf('year').format(fmt)).toBe('2024-12-31 23:59:59.999');
    expect(date.clone()).not.toBe(date);
    expect(date.clone().valueOf()).toBe(date.valueOf());
    expect(ymd(date)).toBe('2024-06-15'); // immutable
    expect(ymd(kairos('2024-01-31').add(1, 'month'))).toBe('2024-02-29');
    expect(ymd(kairos('2024-02-29').add(1, 'year'))).toBe('2025-02-28');
  });

  it('Core API: Comparison', () => {
    // README:begin
    const date1 = kairos('2024-06-15');
    const date2 = kairos('2024-06-20');

    date1.isBefore(date2); // true
    date1.isAfter(date2); // false
    date1.isSame(date2, 'month'); // true
    date1.isBetween('2024-06-01', date2); // true ('()' exclusive by default; '[]', '[)', '(]')
    date1.diff(date2, 'days'); // -5
    date2.diff(date1, 'month', true); // 0.16... (fractional)
    // README:end
    expect(date1.isBefore(date2)).toBe(true);
    expect(date1.isAfter(date2)).toBe(false);
    expect(date1.isSame(date2, 'month')).toBe(true);
    expect(date1.isBetween('2024-06-01', date2)).toBe(true);
    expect(date2.isBetween('2024-06-01', date2)).toBe(false);
    expect(date2.isBetween('2024-06-01', date2, undefined, '(]')).toBe(true);
    expect(date1.diff(date2, 'days')).toBe(-5);
    expect(String(date2.diff(date1, 'month', true))).toMatch(/^0\.16/);
  });

  it('Core API: Display', () => {
    // README:begin
    const date = kairos('2024-06-15 14:30:00');

    date.format('YYYY-MM-DD'); // 2024-06-15
    date.format('MMM D, YYYY h:mm A'); // Jun 15, 2024 2:30 PM
    date.format('[Today is] dddd'); // Today is Saturday
    date.toISOString(); // UTC instant, e.g. 2024-06-15T14:30:00.000Z when the machine runs in UTC
    date.valueOf(); // Unix timestamp (ms)
    date.toDate(); // JavaScript Date object
    // README:end
    const instant = new Date(2024, 5, 15, 14, 30);
    expect(date.format('YYYY-MM-DD')).toBe('2024-06-15');
    expect(date.format('MMM D, YYYY h:mm A')).toBe('Jun 15, 2024 2:30 PM');
    expect(date.format('[Today is] dddd')).toBe('Today is Saturday');
    expect(date.toISOString()).toBe(instant.toISOString());
    if (instant.getTimezoneOffset() === 0) expect(date.toISOString()).toBe('2024-06-15T14:30:00.000Z');
    expect(date.valueOf()).toBe(instant.getTime());
    expect(date.toDate()).toBeInstanceOf(Date);
    expect(date.toDate().getTime()).toBe(instant.getTime());
  });

  it('Plugins: Holiday Support & Business Days', () => {
    // README:begin
    const kairos = require('@oxog/kairos').default;
    const holidayEngine = require('@oxog/kairos/plugins/holiday/engine');
    const businessPlugin = require('@oxog/kairos/plugins/business/workday');
    const localeUS = require('@oxog/kairos/plugins/locale/en-US');
    const localeFR = require('@oxog/kairos/plugins/locale/fr-FR');
    const localeES = require('@oxog/kairos/plugins/locale/es-ES');

    kairos.use([holidayEngine, businessPlugin, localeUS, localeFR, localeES]);

    // Check holidays
    const christmas = kairos('2024-12-25');
    christmas.isHoliday(); // true
    christmas.getHolidayName(); // "Christmas Day"

    // Get holidays for a year (current locale)
    const holidays2024 = kairos.getHolidays(2024);
    // Returns [{ name, date, type, ... }] sorted by date

    // Business days with holiday awareness
    christmas.isBusinessDay(); // false (holiday)
    kairos('2024-12-24').nextBusinessDay(); // 2024-12-26 (skips Christmas Day)
    kairos('2024-12-20').addBusinessDays(5); // Holiday-aware calculation

    // Locale-specific holidays
    kairos.locale('fr-FR');
    const bastilleDay = kairos('2024-07-14');
    bastilleDay.isHoliday(); // true (Fête Nationale)

    // Regional holidays
    const catalanHolidays = kairos().getSpanishHolidays('cataluna');
    // National + Catalonia-specific holiday rules
    // README:end
    expect(bastilleDay.isHoliday()).toBe(true);
    kairos.locale('en-US');
    expect(christmas.isHoliday()).toBe(true);
    expect(christmas.getHolidayName()).toBe('Christmas Day');
    expect(holidays2024.length).toBeGreaterThan(5);
    for (const holiday of holidays2024) {
      expect(holiday).toEqual(expect.objectContaining({ name: expect.any(String), date: expect.any(Date), type: expect.any(String) }));
    }
    const times = holidays2024.map((h: HolidayInfo) => h.date.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(holidays2024.map((h: HolidayInfo) => h.name)).toContain('Christmas Day');
    expect(christmas.isBusinessDay()).toBe(false);
    expect(ymd(kairos('2024-12-24').nextBusinessDay())).toBe('2024-12-26');
    // Fri Dec 20 + 5 business days: 23, 24, (25 is Christmas), 26, 27, 30
    expect(ymd(kairos('2024-12-20').addBusinessDays(5))).toBe('2024-12-30');
    expect(Array.isArray(catalanHolidays)).toBe(true);
    const national = kairos().getSpanishHolidays();
    expect(catalanHolidays.length).toBeGreaterThan(national.length);
    expect(catalanHolidays.map((h: HolidayRule) => h.name)).toEqual(
      expect.arrayContaining(national.map((h: HolidayRule) => h.name))
    );
  });

  it('Plugins: Duration', () => {
    // README:begin
    const durationPlugin = require('@oxog/kairos/plugins/duration/duration');
    kairos.use(durationPlugin);

    const duration = kairos.duration({ hours: 2, minutes: 30 });
    duration.asMinutes(); // 150
    duration.humanize(); // "2 hours, 30 minutes"
    duration.toISOString(); // "PT2H30M"
    // README:end
    expect(duration.asMinutes()).toBe(150);
    expect(duration.humanize()).toBe('2 hours, 30 minutes');
    expect(duration.toISOString()).toBe('PT2H30M');

    // The prose below the example
    expect(kairos.duration('P1M').asDays()).toBe(30.44);
    const d = kairos.duration({ months: 2, days: 3, hours: 4 });
    expect(kairos.duration(d.toISOString()).asMilliseconds()).toBe(d.asMilliseconds());
    expect(kairos('2024-01-01').addDuration({ months: 1 }).format('YYYY-MM-DD HH:mm')).toBe('2024-01-31 10:33');
  });

  it('Plugins: Range', () => {
    const start = kairos('2024-06-01');
    const end = kairos('2024-06-30');
    const date = new Date(2024, 5, 15);
    const otherRange = new rangeModule.DateRange(new Date(2024, 5, 25), new Date(2024, 6, 5));
    // README:begin
    const rangePlugin = require('@oxog/kairos/plugins/range/range');
    kairos.use(rangePlugin);

    const range = kairos.range(start, end);
    range.contains(date); // Check if date in range
    range.overlaps(otherRange); // Check overlap
    range.duration(); // Duration in milliseconds
    // README:end
    expect(range.contains(date)).toBe(true);
    expect(range.contains(kairos('2024-07-01'))).toBe(false);
    expect(range.overlaps(otherRange)).toBe(true);
    expect(range.overlaps(kairos.range(kairos('2024-08-01'), kairos('2024-08-02')))).toBe(false);
    expect(range.duration()).toBe(end.valueOf() - start.valueOf());

    // The prose below the example
    const utcRange = kairos.utc('2024-06-01').range(kairos.utc('2024-06-03'));
    expect(utcRange.isUTC()).toBe(true);
    expect(range.isUTC()).toBe(false);
  });

  it('Plugins: Relative Time', () => {
    const reference = kairos('2024-06-15 18:30');
    // README:begin
    const relativePlugin = require('@oxog/kairos/plugins/relative/relative-time');
    kairos.use(relativePlugin);

    const past = kairos().subtract(2, 'hours');
    past.fromNow(); // "2 hours ago"
    past.from(reference); // Relative to reference
    past.calendar(); // "Today at 2:30 PM" / "Yesterday at ..." / "Last Monday at ..."
    // README:end
    expect(past.fromNow()).toBe('2 hours ago');
    expect(past.from(reference)).toBe('4 hours ago');
    expect(past.calendar()).toBe('Today at 2:30 PM');
    expect(kairos('2024-06-14 09:15').calendar()).toBe('Yesterday at 9:15 AM');
    expect(kairos('2024-06-10 09:15').calendar()).toBe('Last Monday at 9:15 AM');
  });

  it('Plugins: Timezone', () => {
    // README:begin
    const timezonePlugin = require('@oxog/kairos/plugins/timezone/timezone');
    kairos.use(timezonePlugin);

    const local = kairos();
    const utc = local.utc(); // Same instant in UTC mode
    utc.local(); // Back to local mode
    local.utcOffset(); // Offset in minutes
    local.tz('Asia/Tokyo').format('HH:mm'); // Wall-clock time in Tokyo
    // README:end
    expect(utc.valueOf()).toBe(NOW.getTime());
    expect(utc.format('HH:mm')).toBe(NOW.toISOString().slice(11, 16));
    expect(utc.local().format('HH:mm')).toBe('16:30');
    expect(local.utcOffset()).toBe(-NOW.getTimezoneOffset());
    const tokyo = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tokyo',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(NOW);
    expect(local.tz('Asia/Tokyo').format('HH:mm')).toBe(tokyo);
  });

  it('Plugins: Localization', () => {
    // README:begin
    // Available locales with holiday support
    const localeUS = require('@oxog/kairos/plugins/locale/en-US'); // 🇺🇸 United States
    const localeDE = require('@oxog/kairos/plugins/locale/de-DE'); // 🇩🇪 Germany
    const localeFR = require('@oxog/kairos/plugins/locale/fr-FR'); // 🇫🇷 France
    const localeES = require('@oxog/kairos/plugins/locale/es-ES'); // 🇪🇸 Spain
    const localeIT = require('@oxog/kairos/plugins/locale/it-IT'); // 🇮🇹 Italy
    const localePT = require('@oxog/kairos/plugins/locale/pt-BR'); // 🇧🇷 Brazil
    const localeRU = require('@oxog/kairos/plugins/locale/ru-RU'); // 🇷🇺 Russia
    const localeCN = require('@oxog/kairos/plugins/locale/zh-CN'); // 🇨🇳 China
    const localeJP = require('@oxog/kairos/plugins/locale/ja-JP'); // 🇯🇵 Japan
    const localeTR = require('@oxog/kairos/plugins/locale/tr-TR'); // 🇹🇷 Turkey

    // Locales register holidays, so load the holiday engine first
    kairos.use([holidayEngine, localeFR, localeES, localeIT]);

    // Switch between locales dynamically
    kairos.setLocale('fr-FR'); // same as kairos.locale('fr-FR')
    const date = kairos('2024-07-14');
    date.format('LLLL'); // "dimanche 14 juillet 2024 00:00"
    date.isHoliday(); // true (Fête Nationale)
    // README:end
    expect(kairos.locale()).toBe('fr-FR');
    expect(date.format('LLLL')).toBe('dimanche 14 juillet 2024 00:00');
    expect(date.isHoliday()).toBe(true);
    for (const locale of [localeUS, localeDE, localePT, localeRU, localeCN, localeJP, localeTR]) {
      kairos.use(locale);
    }
    expect(kairos.getAvailableLocales()).toEqual(
      expect.arrayContaining(['en-US', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'pt-BR', 'ru-RU', 'zh-CN', 'ja-JP', 'tr-TR'])
    );
  });

  it('TypeScript', () => {
    // README:begin
    kairos.use([holidayEngine, localeUS]);

    const date: Kairos = kairos('2024-12-25');
    const isHoliday: boolean = date.isHoliday();
    const holidayName: string | null = date.getHolidayName();
    const holidays: HolidayInfo[] = kairos.getHolidays(2024);
    // README:end
    expect(isHoliday).toBe(true);
    expect(holidayName).toBe('Christmas Day');
    expect(holidays.some((h) => h.name === 'Christmas Day')).toBe(true);
  });
});

describe('README drift guard', () => {
  it('every README example is reproduced verbatim in this file', () => {
    const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8');
    const source = readFileSync(resolve(process.cwd(), 'tests/readme/readme-examples.test.ts'), 'utf8');
    const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map((m) =>
      normalize(m[1])
    );
    const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map((m) => m[1]);
    for (const block of blocks) {
      const code = normalize(
        block
          .split('\n')
          .filter((line) => !line.startsWith('import '))
          .join('\n')
      );
      expect(reproduced, code.slice(0, 60)).toContain(code);
    }
    expect(blocks).toHaveLength(13);
    expect(reproduced).toHaveLength(13);
  });
});
