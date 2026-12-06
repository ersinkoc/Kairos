# Kairos

[![npm version](https://img.shields.io/npm/v/@oxog/kairos.svg)](https://www.npmjs.com/package/@oxog/kairos)
[![Build Status](https://github.com/ersinkoc/Kairos/actions/workflows/ci.yml/badge.svg)](https://github.com/ersinkoc/Kairos/actions/workflows/ci.yml)
[![Bundle Size](https://img.shields.io/badge/browser%20bundle-48KB%20gzip-green.svg)](https://bundlephobia.com/package/@oxog/kairos)
[![License](https://img.shields.io/npm/l/@oxog/kairos.svg)](https://github.com/ersinkoc/Kairos/blob/main/LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Advanced-blue.svg)](https://www.typescriptlang.org/)
[![Tree-Shaking](https://img.shields.io/badge/Tree%20Shaking-Optimized-green.svg)](https://webpack.js.org/guides/tree-shaking/)

🚀 **Revolutionary zero-dependency JavaScript date/time library** with modular architecture, dynamic holiday system, and **enterprise-grade development ecosystem**.

## 🌟 Key Features

### 🎯 Architecture

- **🔌 Plugin system** - Load only the plugins and locales you need
- **🛡️ TypeScript** - Type definitions for ESM and CommonJS, branded types and validators
- **🚨 Error handling** - Error classes, validation framework and recovery helpers
- **📦 Multiple formats** - ESM, CommonJS, UMD/IIFE browser bundles

### 🎉 Advanced Holiday System

- **10 locales** with built-in holiday support:
  - 🇺🇸 **United States** - Federal holidays + state holidays for Texas, California, Hawaii, Massachusetts and Maine
  - 🇩🇪 **Germany** - National + 16 Länder holidays
  - 🇫🇷 **France** - National + regional holidays
  - 🇪🇸 **Spain** - National + autonomous communities
  - 🇮🇹 **Italy** - National + regional observances
  - 🇧🇷 **Brazil** - Federal + state holidays
  - 🇷🇺 **Russia** - Federal + regional holidays
  - 🇨🇳 **China** - Traditional lunar + modern holidays
  - 🇯🇵 **Japan** - National + Golden Week holidays
  - 🇹🇷 **Turkey** - National + religious holidays
- **Dynamic Holiday Calculation** - Easter-based, lunar calendar, nth weekday rules
- **Regional Holidays** - State/province specific holidays
- **Business Day Calculations** - Holiday-aware business day operations
- **Custom Holiday Rules** - Define your own holiday calculation logic

### 🚀 Core Features

- **Zero Dependencies** - Completely self-contained with no external requirements
- **Plugin Architecture** - Load only what you need, tree-shaking friendly
- **Immutable API** - All operations return new instances
- **DST-correct arithmetic** - Calendar units keep the wall-clock time, hours/minutes are exact elapsed time
- **Strict parsing** - Impossible dates (`2024-02-30`) are invalid instead of silently rolling over
- **UTC mode** - `kairos.utc()` instances read, write and format in UTC
- **Cross-Platform** - Node.js 18+ (ESM and CommonJS) and modern browsers
- **Tested in several time zones** - The test suite runs under UTC, New York, Sydney, Kolkata and London

## Quick Start

```bash
npm install @oxog/kairos
```

```javascript
import kairos from '@oxog/kairos';
import holidayEngine from '@oxog/kairos/plugins/holiday/engine';
import localeUS from '@oxog/kairos/plugins/locale/en-US';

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
```

CommonJS works too:

```javascript
const kairos = require('@oxog/kairos').default;
kairos.use(require('@oxog/kairos/plugins/holiday/engine'));
```

## Core API

### Creating Instances

```javascript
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
```

### Manipulation

```javascript
const date = kairos('2024-06-15');

date.add(1, 'day'); // Add time
date.subtract(2, 'hours'); // Subtract time
date.startOf('month'); // Beginning of month
date.endOf('year'); // End of year
date.clone(); // Create copy

kairos('2024-01-31').add(1, 'month'); // 2024-02-29 (clamped to the month end)
kairos('2024-02-29').add(1, 'year'); // 2025-02-28
```

Years, quarters, months, weeks and days are calendar units: across a DST change
`add(1, 'day')` keeps the wall-clock time (the day may be 23 or 25 hours long).
Hours, minutes, seconds and milliseconds are exact elapsed time, so adding one
hour during a "fall back" transition really adds 60 minutes.

### Comparison

```javascript
const date1 = kairos('2024-06-15');
const date2 = kairos('2024-06-20');

date1.isBefore(date2); // true
date1.isAfter(date2); // false
date1.isSame(date2, 'month'); // true
date1.isBetween('2024-06-01', date2); // true ('()' exclusive by default; '[]', '[)', '(]')
date1.diff(date2, 'days'); // -5
date2.diff(date1, 'month', true); // 0.16... (fractional)
```

### Display

```javascript
const date = kairos('2024-06-15 14:30:00');

date.format('YYYY-MM-DD'); // 2024-06-15
date.format('MMM D, YYYY h:mm A'); // Jun 15, 2024 2:30 PM
date.format('[Today is] dddd'); // Today is Saturday
date.toISOString(); // UTC instant, e.g. 2024-06-15T14:30:00.000Z when the machine runs in UTC
date.valueOf(); // Unix timestamp (ms)
date.toDate(); // JavaScript Date object
```

## Plugins

Errors thrown by your callbacks reach the call that ran them: a custom holiday rule's
`calculate` error is rethrown as `Error calculating custom rule '<name>': <message>`, and range
`map()` / `filter()` / `find()` callbacks throw from those calls. A `MemoryMonitor` (or
`globalMemoryMonitor`) listener that fails while the monitoring timer runs is reported with
`console.error` (prefixed `Kairos:`), and the other listeners still run.

### 🎊 Holiday Support & Business Days

```javascript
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
```

The holiday engine includes all calculators (fixed, nth-weekday, Easter-based,
lunar, relative, custom); observed dates that cross a year boundary (e.g. New
Year's Day on a Saturday observed on Friday, December 31) are detected.

### Duration

```javascript
const durationPlugin = require('@oxog/kairos/plugins/duration/duration');
kairos.use(durationPlugin);

const duration = kairos.duration({ hours: 2, minutes: 30 });
duration.asMinutes(); // 150
duration.humanize(); // "2 hours, 30 minutes"
duration.toISOString(); // "PT2H30M"
```

Months and years in durations are averages: a month is 30.44 days and a year 365.25 days
(`kairos.duration('P1M').asDays()` is `30.44`), and `toISOString()` uses the same lengths, so
`kairos.duration(d.toISOString())` equals `d`. `date.addDuration({ months: 1 })` therefore adds
30.44 days of milliseconds (January 1 becomes January 31, 10:33); use
`date.add(1, 'month')` for calendar months.

### Range

```javascript
const rangePlugin = require('@oxog/kairos/plugins/range/range');
kairos.use(rangePlugin);

const range = kairos.range(start, end);
range.contains(date); // Check if date in range
range.overlaps(otherRange); // Check overlap
range.duration(); // Duration in milliseconds
```

A range made from a UTC instance (`kairos.utc(start).range(end)`, or
`kairos.range(kairos.utc(start), end)`) steps through days, weeks and months in UTC and its
`weekends()`, `businessDays()`, `weekday()`, `month()` and `year()` filters use UTC fields;
other ranges use the machine's time zone. `new DateRange(start, end, unit, step, { utc: true })`
sets the mode directly, and `range.isUTC()` reports it.

### Relative Time

```javascript
const relativePlugin = require('@oxog/kairos/plugins/relative/relative-time');
kairos.use(relativePlugin);

const past = kairos().subtract(2, 'hours');
past.fromNow(); // "2 hours ago"
past.from(reference); // Relative to reference
past.calendar(); // "Today at 2:30 PM" / "Yesterday at ..." / "Last Monday at ..."
```

Each unit is rounded from the exact difference (half up). The wording is "a few seconds"
below 44.5 seconds, "a minute" below 90 seconds, "N minutes" below 44.5 minutes, "an hour"
below 90 minutes, "N hours" below 21.5 hours, "a day" below 36 hours, "N days" below 25.5
days, "a month" below about 45.7 days, "N months" below 319.5 days, "a year" below about 548
days and "N years" after that.

### Timezone

```javascript
const timezonePlugin = require('@oxog/kairos/plugins/timezone/timezone');
kairos.use(timezonePlugin);

const local = kairos();
const utc = local.utc(); // Same instant in UTC mode
utc.local(); // Back to local mode
local.utcOffset(); // Offset in minutes
local.tz('Asia/Tokyo').format('HH:mm'); // Wall-clock time in Tokyo
```

`tz()` returns a local-mode instance whose fields show the time in the target zone. It is
built in the machine's time zone, so a target wall-clock time that falls in the machine's
spring-forward DST gap is shown one gap later (e.g. Tokyo 02:30 shows as 03:30 on a machine in
New York on the night US clocks change). For exact output in any zone, format the instant
with `Intl.DateTimeFormat(locale, { timeZone: 'Asia/Tokyo', ... }).format(date.toDate())`;
see [API.md](API.md#tztimezone).

### 🌍 Localization (10 Languages)

```javascript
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
```

## Format Tokens

| Token          | Output                 | Description                        |
| -------------- | ---------------------- | ---------------------------------- |
| `YYYY`         | 2024                   | 4-digit year                       |
| `YY`           | 24                     | 2-digit year                       |
| `Q`, `Qo`      | 1-4, 1st-4th           | Quarter                            |
| `M`, `MM`      | 1-12, 01-12            | Month                              |
| `MMM`, `MMMM`  | Jan, January           | Month name (current locale)        |
| `D`, `DD`      | 1-31, 01-31            | Day of month                       |
| `Do`           | 1st-31st               | Day of month with ordinal          |
| `DDD`, `DDDD`  | 1-366, 001-366         | Day of year                        |
| `d`            | 0-6                    | Day of week (Sunday = 0)           |
| `dd`, `ddd`, `dddd` | Mo, Mon, Monday   | Weekday name (current locale)      |
| `W`, `WW`      | 1-53, 01-53            | ISO week (`w`, `ww` are aliases)   |
| `GGGG`         | 2024                   | ISO week-numbering year            |
| `H`, `HH`      | 0-23, 00-23            | Hour (24h)                         |
| `h`, `hh`      | 1-12, 01-12            | Hour (12h)                         |
| `m`, `mm`      | 0-59, 00-59            | Minutes                            |
| `s`, `ss`      | 0-59, 00-59            | Seconds                            |
| `SSS`          | 000-999                | Milliseconds                       |
| `A`, `a`       | AM/PM, am/pm           | Meridiem                           |
| `Z`, `ZZ`      | +02:00, +0200          | UTC offset (+00:00 in UTC mode)    |
| `X`, `x`       | 1718460600, ...000     | Unix timestamp (seconds, ms)       |
| `LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL` | | Localized formats              |
| `[text]`       | text                   | Escaped literal text               |

Formatting is built into the core; the `format/tokens` plugin only adds shortcuts
such as `toLongDateString()`.

## Monitoring utilities

The main entry also exports two optional monitors; neither starts on its own.

- `MemoryMonitor` (and the shared `globalMemoryMonitor`): `start()` / `stop()` take a heap
  snapshot every `checkInterval` ms (default 1000, timer `unref()`ed in Node). Read
  `getSnapshots()`, `getLatestSnapshot()` and `getStats()`; set limits with `thresholds` or
  `updateThresholds()`. It emits `started`, `stopped`, `cleared`, `thresholds-updated`,
  `gc-forced` and `memory-leak-detected` (`detectMemoryLeaks(windowSize, threshold)`).
- `ErrorMonitor` (and `globalErrorMonitor`): `checkAlerts()` compares the error handler's
  metrics with `alertThresholds` (`errorRate`, `criticalErrors`, `recoveryFailureRate`; `0`
  alerts on any occurrence), returns the alerts and passes each one to the callbacks added with
  `addAlertCallback()`. A callback that throws or rejects is logged with `console.error`
  (`Error in alert callback:`) and the other callbacks still run.

## TypeScript

Kairos includes TypeScript definitions for both the ESM and the CommonJS build:

```typescript
import kairos, { Kairos, HolidayRule, HolidayInfo } from '@oxog/kairos';
import holidayEngine from '@oxog/kairos/plugins/holiday/engine';
import localeUS from '@oxog/kairos/plugins/locale/en-US';

kairos.use([holidayEngine, localeUS]);

const date: Kairos = kairos('2024-12-25');
const isHoliday: boolean = date.isHoliday();
const holidayName: string | null = date.getHolidayName();
const holidays: HolidayInfo[] = kairos.getHolidays(2024);
```

## Browser Usage

```html
<script src="https://unpkg.com/@oxog/kairos/dist/kairos.umd.min.js"></script>
<script>
  const date = kairos('2024-06-15');
  console.log(date.format('MMMM D, YYYY'));
  kairos.use([kairos.holidayEngine, kairos.localeUS]); // bundled plugins are attached to the global
</script>
```

## Examples

See the `examples/` directory (run `npm run build` first):

- `01-fundamentals.js` - Core concepts and basic operations
- `02-comparison-queries.js` - Date comparisons and queries
- `03-formatting-display.js` - Formatting options
- `04-business-calendar.js` - Business day calculations with holiday awareness
- `05-durations-ranges.js` - Duration and range operations
- `06-localization.js` - Multi-locale support with 10 languages
- `07-timezone-utc.js` - Timezone handling
- `08-parsing-validation.js` - Parsing strategies
- `09-relative-time.js` - Human-readable time
- `10-advanced-plugins.js` - Complex scenarios
- `test-new-locales.mjs` - All available locales

## Development

```bash
npm run build          # ESM + CommonJS and the browser bundles (tsup)
npm test               # vitest
npm run test:coverage  # vitest with coverage thresholds (TZ=America/New_York)
npm run test:tz        # Whole suite under UTC, New York, Sydney, Kolkata, London
npm run lint           # ESLint (src + tests)
npm run typecheck      # tsc for the library and the tests
npm run test:package   # Packs the archive and checks it as a consumer (ESM, CJS, types, bundles)
npm run check          # lint + typecheck + coverage + time-zone matrix
```

## Bundle Sizes

The browser bundles contain every plugin and all locales:

- `dist/kairos.umd.min.js` / `kairos.iife.min.js` / `kairos.esm.min.js`: ~177 KB minified, ~48 KB gzipped

When you use the npm package with a bundler, only the modules you import are included.

## License

MIT

## Contributing

See CONTRIBUTING.md for guidelines.

## Support

- **Issues**: [GitHub Issues](https://github.com/ersinkoc/Kairos/issues)
- **Changelog**: [CHANGELOG.md](./CHANGELOG.md)
