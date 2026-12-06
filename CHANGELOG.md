# Changelog

All significant changes to Kairos are documented here.

## [Unreleased]

### Fixed

- `ErrorMonitor`: an `alertThresholds` value of `0` was replaced by the default (10% error rate, 5 critical errors, 50% recovery failures); it is now kept. An async alert callback that rejected caused an unhandled rejection; it is now logged like a callback that throws.
- A `MemoryMonitor` / `globalMemoryMonitor` listener that throws (or returns a rejected promise) while the monitoring timer runs no longer escapes the timer as an uncaught exception, which also skipped the remaining listeners and events of that check (including the `emergency` handler installed by `KairosCore.enableMemoryMonitoring()`). The error is reported with `console.error` (prefixed `Kairos:`) and the check continues. Events emitted by your own calls (`clearSnapshots()`, `stop()`, ...) still throw like Node's `EventEmitter`.

## [1.5.5] - 2026-12-04

### Fixed

- State, region and fiscal-country lookups accepted names of `Object.prototype` members: `getStateHolidays('constructor')` (en-US, de-DE) and `getRegionalHolidays('constructor')` returned a function instead of `[]`, `getUSHolidays('constructor')`, `getGermanHolidays()`, `getFrenchHolidays()`, `getSpanishHolidays()`, `getItalianHolidays()`, `getBrazilianHolidays()`, `getRussianHolidays()`, `getChineseHolidays()` and `kairos.getStateHolidaysForYear()` threw `TypeError: ... is not iterable`, and `kairos.getFiscalYearConfig('constructor')` / `('toString')` returned a function instead of `null`. Such names are now unknown names like any other.

## [1.5.4] - 2026-12-04

### Fixed

- `BusinessDayCalculator` (and `isBusinessDay(config)` and the other business-day methods that take a config): a setting passed as `undefined` (forwarded unset, e.g. `{ weekends: options.weekends, holidays }`) replaced its default, so `weekends: undefined` made Saturdays and Sundays business days. `updateConfig()` with an `undefined` setting likewise erased the current value. `undefined` settings now keep the default (or current) value; `weekends: []` still means no weekend.

## [1.5.3] - 2026-12-03

### Fixed

- `fiscalYear()`, `fiscalQuarter()`, `fiscalWeek()` and the other fiscal methods read the local date on `kairos.utc()` instances, so near midnight they could report the neighbouring fiscal year or quarter. They now read the UTC date.
- Units named after `Object.prototype` members (`toString`, `constructor`, `__proto__`, ...) were looked up through the prototype chain and accepted: `add(1, 'toString')` gave an invalid instance, `startOf('toString')` returned the date unchanged and `diff(other, 'toString')` returned `NaN`. They now throw `Unknown unit` (`INVALID_UNIT`) like any other unknown unit.
- Relative time: `kairos.relativeTime.calculator(name)` threw `TypeError: Cannot read properties of undefined (reading 'replace')` for locale names that match an `Object.prototype` member (`toString`, `constructor`, or `valueOf-XX` through its language part) instead of falling back to English, and `getLocale('toString')` returned a function instead of `undefined`. Only registered locales are looked up now.
- Calendar plugin: on `kairos.utc()` instances `quarter()`, `week()`, `isoWeek()`, `isoWeekYear()`, `dayOfYear()`, `daysInMonth()`, `weekOfMonth()`, `calendarInfo()`, `startOfQuarter()` and `endOfQuarter()` read the machine's local fields, so near a day boundary they answered for the neighbouring day (`kairos.utc('2024-03-31T20:00:00Z').quarter()` was `2` east of UTC), and the `dayOfYear(n)`, `startOfQuarter()` and `endOfQuarter()` results lost the UTC mode. They now use UTC fields for UTC-mode instances; local instances are unchanged.
- Holidays and business days: on `kairos.utc()` instances `isHoliday()`, `getHolidayInfo()`, `getHolidayName()`, `nextHoliday()`, `previousHoliday()`, `isBusinessDay()`, `nextBusinessDay()`, `previousBusinessDay()`, `addBusinessDays()`, `businessDaysBetween()` and `settlementDate()` looked up the machine's local calendar day (`kairos.utc('2024-12-24T20:00:00Z').isHoliday()` was `true` east of UTC, and `nextBusinessDay()` returned Christmas Day), and the returned instances lost the UTC mode. They now use the UTC calendar day for UTC-mode instances; local instances are unchanged.
- Timezone: `TimezoneManager.getOffset()` and `convertToTimezone()` mapped years 1-99 to 1901-1999 (`getOffset` for year 50 returned about 999 million minutes). Years below 100 are kept.

## [1.5.2] - 2026-12-02

### Fixed

- `kairos.use()` now type-checks with module namespace objects (`import * as plugin from '@oxog/kairos/plugins/...'`, or `require()` of the ESM build), which its JSDoc documents and the runtime already unwrapped; before, they failed to compile (TS2345). The accepted type is exported as `KairosPluginInput`.

### Documentation

- README examples are now tested (`tests/readme/`): every code block runs against the source with the clock frozen at a fixed date, its output is checked in every zone of `npm run test:tz`, and a drift guard fails when the README changes without the test. All examples behaved as documented; no README change was needed.

## [1.5.1] - 2026-12-02

### Fixed

- **Plugin collision warnings never reached browser development builds.** `NODE_ENV` was read
  through `globalThis.process`, which bundlers do not replace, so an app bundled for the browser
  never saw the warning. It is now read as `process.env.NODE_ENV` (replaced by webpack, Vite,
  esbuild and Rollup; unbundled code without `process` stays silent). The readable browser
  bundles (`kairos.umd.js`, `kairos.iife.js`, `kairos.esm.js`) are development builds and warn;
  the minified ones and `kairos.modern.js` are production builds and stay silent.

### Added

- **Package check: a fresh `setupFull()` prints nothing.** `npm run test:package` now runs
  `setupFull()` in fresh ESM and CommonJS processes (and after subpath locale imports) and fails
  on any output, so plugin method collisions such as the 1.5.0 locale holiday methods are caught
  before release.

## [1.5.0] - 2026-12-02

### Added

- **`DateRange` options**: `new DateRange(start, end, unit, step, { utc: true })` steps through
  days, weeks, months and years in UTC and filters `weekends()`, `businessDays()`, `weekday()`,
  `month()` and `year()` by UTC fields; `isUTC()` reports the mode. Ranges made from an instance
  (`range()`, `until()`, `since()`, `datesInMonth()`, ...) and `kairos.range(start, end)` use
  the mode of that instance.
- **`kairos.extend(methods, { fallback: true })`**: adds default methods that never replace a
  method core or another plugin already defines, and that a later plugin replaces silently.

### Changed

- **Plugin method collisions are reported**: when a plugin's `extend()` replaces an instance
  method that another plugin (or `kairos.extend()`) defined, the plugin installed last still
  wins, and a `console.warn` naming both is logged once per collision where `process.env`
  exists and `NODE_ENV` is not `'production'` (so not in the browser bundles). The calendar and
  business-workday plugins now share one `isWeekend()` (Saturday or Sunday, in the instance's
  UTC or local mode).

### Fixed

- **Durations did not parse their own ISO strings**: `kairos.duration(d.toISOString())` of a
  negative duration (`'-P1D'`) was 0 ms, fractional ISO components (`'PT1.5H'`, `'P0.5D'`)
  were 0 ms, and unrecognised text became 0 ms or its numeric prefix in milliseconds
  (`'2h30m'` was 2 ms). A leading sign and fractions on any component are now read, and
  unrecognised strings throw (as `NaN` numbers already did). Plain numeric strings are still
  milliseconds.
- **`Duration#toISOString()` mixed up month and year lengths**: `duration('P1M').toISOString()`
  was `'P1MT10H33M36S'` and `duration('P1Y')` was `'P1Y30DT6H'`, so the string did not parse
  back to the same duration. Each component now takes what is left after the larger ones
  (`'P1M'`, `'P1Y'`), and every string round-trips.
- **`fromNow()`/`toNow()` lost their wording with `setupFull()`**: the duration and Unix
  timestamp plugins, installed after the relative-time plugin, replaced its `fromNow`/`toNow`,
  so `fromNow()` gave `'1 seconds ago'`, ignored `withoutSuffix`, and `toNow()` gave
  `'-2 hours'`. Those plugins now only add their fallbacks when the relative-time plugin is
  not installed.
- **`from()`/`to()` returned `'NaN years ago'`**: references given as strings or timestamps
  (accepted by `calendar()`) and invalid dates on either side produced `'NaN years ago'`.
  Any kairos input is now accepted, and an invalid date gives `'Invalid Date'`, like
  `format()` and `calendar()`.
- **Relative time rounded twice near unit boundaries**: each unit was rounded from the
  already-rounded smaller unit, so 89.5 minutes read `'2 hours ago'` (89 minutes: `'an hour
  ago'`), 2 h 29 min 30 s `'3 hours ago'` and 2 days 11 h 45 min `'3 days ago'`. Every unit is
  now rounded from the exact difference; `'a minute'`, `'an hour'`, `'a day'`, `'a month'` and
  `'a year'` cover everything that rounds to one, so plurals always show at least 2.
- **Ranges of UTC instances stepped and filtered in local time**:
  `kairos.utc(...).range(...)` added local days (23- or 25-hour steps across a DST change) and
  `weekends()` picked local weekdays, e.g. a UTC Friday that is already Saturday locally.
  Ranges now keep the UTC mode of the instance they are made from.
- **`Duration#toISOString()` printed floating-point noise**: 3579 ms was
  `'PT3.5789999999999997S'`; it is now `'PT3.579S'`.
- **Locale holiday methods answered for the locale installed last**: `getFederalHolidays()`,
  `getStateHolidays()`, `getPublicHolidays()`, `getObservances()` and `isPublicHoliday()`,
  defined by more than one locale plugin, used the last installed locale's rules whatever
  locale was active (with `setupFull()`, `isPublicHoliday()` always used the Japanese list and
  `getFederalHolidays()` the German one). They now use the active locale; when it does not
  define the method, the locale installed last still answers.

## [1.4.0] - 2026-12-02

### Fixed

- **RFC 2822 parsing used the machine's time zone**: `kairos.parseRFC2822()`,
  `parseRFC2822Loose()`, `isValidRFC2822()`-backed parsing and `kairos.parse()` read the
  wall-clock time as local time and then applied the offset, so
  `'Tue, 15 Jan 2008 21:52:07 +0000'` became `16:07Z` on a `+05:45` machine (any non-UTC
  machine was off by its own offset). The time is now read in the zone the string states.
- **Impossible days rolled over instead of being invalid**: strings handed to the native
  `Date` parser, such as `'2024/02/30'`, `'2024-2-30'`, `'Feb 30, 2024'`, `'30 Feb 2024'`
  or `'Sat, 30 Feb 2024 10:00:00 GMT'`, silently became March 1 (`'02/30/2024'` and
  `'2024-02-30'` were already invalid). They now give an invalid instance (or throw in
  strict mode).
- **`{ european: true }` ignored for slash dates**: `kairos.parseFlexible('05/06/2024 10:30',
  { european: true })` and `kairos.parse('05/06/2024', { european: true })` returned
  May 6 (US order), and `parseFlexible('05/06/2024', { european: true })` returned `null`.
  European mode now reads `DD/MM/YYYY` (with optional `HH:mm[:ss]`) like it already did
  for `DD.MM.YYYY` and `DD-MM-YYYY`.
- **Parse options were dropped by later parse plugins**: the RFC 2822 and Unix plugins
  replaced `kairos.parse` with a one-argument wrapper, so with `setupFull()` (or any setup
  that installs them after the flexible parser) `kairos.parse('05/06/2024', { european: true })`
  still gave May 6. Extra arguments are now passed down the chain.
- **`{ european: true }` fell back to US order outside 1900-2100**: `kairos.parse('05/06/1850',
  { european: true })` gave May 6 and `kairos.parse('12/31/2024', { european: true })` gave
  December 31. Day-first numeric dates (`/`, `.` or `-`, optional time) are now always read
  day-first in European mode; impossible ones are invalid (strict mode throws).
- **RFC 2822: wrong weekday or offset minutes accepted**: `'Wed, 15 Jan 2008 ...'` (a
  Tuesday) and offsets such as `+0575` were accepted. Both are now rejected, as RFC 5322
  requires: `parseRFC2822()` returns `null`, `isValidRFC2822()` is `false`, and
  `kairos.parse()` gives an invalid instance (strict mode throws) instead of handing the
  string to the native parser.
- **`subtract(1.5, 'month')` did not mirror `add(1.5, 'month')`**: fractional months,
  quarters and years were rounded with `Math.round`, so `-1.5` became `-1` while `1.5`
  became `2`. They now round half away from zero in both directions.
- **`utcOffset(n)` on UTC-mode instances**: the setter measured from the machine's offset
  while the getter returns 0, so `kairos.utc(x).utcOffset(0)` moved the date by the
  machine's offset. It now measures from 0 for UTC-mode instances.
- **`parseTimezoneOffset()` / `TimezoneManager.parseOffset()` returned 0 for invalid input**
  (`'garbage'` silently meant UTC) and accepted `+05:75` or `+25:00`. They now return `NaN`.
- **RFC 2822 zones**: offsets with more than 23 hours (`+2400`, `-9900`) are rejected;
  single-letter military zones are read as `-0000` (UTC), as RFC 5322 section 4.3 requires,
  instead of with the RFC 822 offsets whose signs were wrong; the letter `J`, which is not a
  zone, gives `null` instead of an Invalid Date.
- **Contradicting weekday accepted by `kairos(string)`**: the native-parser fallback ignored
  the weekday, so `kairos('Wed, 15 Jan 2008 21:52:07 +0000')` (a Tuesday) or
  `kairos('Fri Feb 29 2024')` (a Thursday) parsed silently. A weekday that does not match
  the date as written now gives an invalid instance (strict mode throws).
- **Business-day cache never hit through instances**: `isBusinessDay()`, `nextBusinessDay()`,
  `previousBusinessDay()`, `addBusinessDays()`, `businessDaysBetween()`,
  `businessDaysInMonth()`, `settlementDate()` and `isWorkingHour()` re-applied the locale's
  holidays on every call, which cleared the shared calculator's cache, so every day was
  recomputed every time. The cache is now kept while the holiday list (its rules and their
  `active` flags) is unchanged; switching locale or toggling a rule still takes effect.
  `BusinessDayCalculator#setHolidays()` was added for this.

### Documentation

- `tz()`: documented that the result is built in the machine's time zone, so a target
  wall-clock time inside the machine's spring-forward DST gap is shown one gap later, and
  how to get exact output with `Intl.DateTimeFormat` (README "Timezone", API.md `tz()`).

### Internal

- The business-day cache test counts computations instead of comparing two timings, which
  made it flaky under load.

## [1.3.0] - 2026-12-02

### Changed

- Built with tsup instead of tsc + rollup. `import` resolves to the same files as before
  (`dist/index.js`, `dist/plugins/**.js`); `require()` now loads `.cjs` files next to them
  (`dist/index.cjs`, `dist/plugins/**/*.cjs`, with `.d.cts` declarations) instead of the
  separate `dist/cjs/` tree. `main` is now `./dist/index.cjs` and `types`
  `./dist/index.d.cts`. Every entry exposes the same exports as before (checked for ESM,
  CommonJS and the declarations of all 32 entries).
- The code shared by the main entry and the plugin subpaths lives in shared chunks
  (`dist/chunk-*.js` / `.cjs`), so a plugin imported from a subpath is still the same
  object as the one exported by the main entry. The per-module files under `dist/core/`
  and `dist/cjs/` are no longer shipped; the `exports` map never allowed importing them.
- `typesVersions` was added for the `./plugins/*` and `./plugins/locale/*` subpaths, so
  TypeScript's legacy `node10` resolution finds their types.
- Types: `KairosStatic#extend()` now types `this` in the added methods as the Kairos
  instance (it matches `KairosCore.extend`); methods written against the old loose type
  still compile.
- The browser bundles (`dist/kairos.umd[.min].js`, `kairos.iife[.min].js`,
  `kairos.esm[.min].js`, `kairos.modern.js`) are built with tsup and the same terser
  settings, and behave the same. The minified bundles now keep class names
  (`kairos().constructor.name` is `KairosCore` instead of a mangled name); they are about
  2 KB larger gzipped and stay within the size-limit budgets.

### Internal

- Tooling: adopted oxog-standard. Tests run on vitest 4 instead of jest (every test kept;
  `test:tz` still runs the whole suite in five time zones; coverage thresholds unchanged,
  and new tests for the format-tokens plugin and the LRU cache keep
  v8 coverage above them); `noUncheckedIndexedAccess` is on for `src`; lint is ESLint 10 with typescript-eslint
  recommended-type-checked (the 1.x exemptions for `any` in `src` are kept); TypeScript
  5.9 with the shared base config; managed CI and Trusted Publishing release workflows;
  packed-archive checks with publint and Are The Types Wrong.

## [1.2.0] - 2026-11-30

This release fixes a large set of correctness bugs found by running the README
examples and time-zone/DST checks against the published 1.1.0 package. It also
includes everything committed after 1.1.0 that was never published.

### Fixed

- **README quick start crashed**: `isHoliday()` threw `Unknown holiday type: fixed`
  unless every calculator plugin was installed by hand. The holiday engine now
  includes all calculators (fixed, nth-weekday, Easter-based, lunar, relative, custom).
- **Formatting**: `format()` only knew six tokens (`'MMMM D, YYYY'` gave `"1212 D, 2024"`
  without the format plugin). The core now has a single-pass formatter with the full
  token set, `[escaped text]`, localized `L`/`LL`/`LLL`/`LLLL`/`LT`/`LTS` and locale
  month/weekday names. The format plugin no longer fails on adjacent tokens
  (`YYYYMMDD`) or corrupts month names (`December` -> `25ece0ber` on main).
- **DST**: adding/subtracting hours, minutes or seconds during a "fall back"
  transition added two hours (`setHours` on wall-clock time); sub-day units are now
  exact elapsed time. `add(1.5, 'hours')` added only one hour.
- **UTC mode**: `kairos.utc()` instances lost UTC mode on every operation and their
  getters/`startOf`/`endOf` used local time (`kairos.utc('2024-06-15T14:30').hour()`
  returned the local hour). The timezone plugin's `utc()`/`local()` shifted the
  instant instead of switching mode; `tz('UTC')` double-shifted.
- **ISO 8601**: the `parse-iso` plugin applied offsets to a local date (wrong by the
  machine's UTC offset), rejected fractional seconds other than 3 digits and times
  without seconds; `toISO()` printed local time with a `Z` suffix.
- **Impossible dates rolled over silently**: `'02/30/2024'`, `'2024-02-30T10:00:00'`
  and `parseFlexible('Feb 30, 2024')` became March 1. They are now invalid.
- **Calendar/fiscal week numbers** were off by one in DST time zones
  (`week()`, `isoWeek()` in Sydney, `fiscalWeek()`, days per fiscal quarter in New York).
- **Unix plugin**: `kairos.unix(0)` returned `null` west of UTC (range check used local year).
- **Business days ignored holidays** in real applications (the holiday engine was looked
  up on a `globalThis.kairos` that only existed in the test setup), so
  `nextBusinessDay()` could return Christmas Day. `BusinessDayCalculator` also cached
  results by UTC date, mixing up weekdays and weekends away from UTC.
- **Holiday engine cache** was keyed by holiday name: two rule sets with a rule of the
  same name returned each other's dates, and mutating a returned date corrupted the
  cache. Observed holidays that move into the previous/next year (New Year's Day on a
  Saturday observed on December 31) were not detected.
- **Range plugin**: monthly ranges drifted (Jan 31 -> Mar 2, skipping February), hourly
  ranges skipped an hour at DST changes, and an unknown unit made iteration loop forever.
- **Timers kept Node.js alive**: the memory monitor interval and operation timeouts of
  the error manager are now `unref()`ed / cleared (unpublished code on main).
- `setupBasic()`, `setupWithBusiness()`, `setupWithLocales()` and `setupFull()` used
  `require()` inside the ES module build and always threw.
- Year arithmetic and setters overflowed (`2024-02-29 + 1 year` = March 1,
  `month(2)` on Jan 31 = March 2) while month arithmetic clamped; all now clamp.
- Years 0-99 were mapped to 1900-1999 for object/array/ISO input.
- `TimezoneManager.getOffset()` returned fractional minutes for dates with
  milliseconds; `convertTimezone()` could be off by an hour near DST changes.
- English ordinals for 111-113 (`112nd` -> `112th`).
- A plugin whose `install()` threw could never be installed again.
- `plugins/fiscal/fiscal` type declarations failed under `moduleResolution: NodeNext`.

### Added

- `diff(other, unit, asFloat)` (calendar-aware for months/quarters/years),
  `isBetween(start, end, unit, inclusivity)`, `isSameOrBefore`, `isSameOrAfter`, and
  an optional unit for `isBefore`/`isAfter`/`isSame` (README examples that did not exist).
- Array (`[2024, 5, 15]`) and partial object (`{ year: 2024, month: 6 }`) input.
- ISO 8601 week dates (`2024-W03-2`), ordinal dates (`2024-015`), `24:00`, `±HH` offsets.
- `kairos.setLocale()`, `kairos.getAvailableLocales()` and `kairos.locale()` in the core
  (previously only after installing en-US), `kairos.strict()`, `kairos.isKairos()`,
  `toJSON()`, `startOf('quarter' | 'isoWeek')`.
- `getHolidayName()`, static `kairos.getHolidays(year)` and relative `calendar()`.
- A real CommonJS build (`require()` works on Node 18 without `require(esm)`), with
  CJS type declarations; `kairos.use()` accepts what `require()` returns for a plugin.
- Exported types `Kairos`, `TimeUnit`, `KairosConfig`, `DateLike`, `DateComponents`,
  `ValidationSchema`, `ErrorManagerOptions`; `KairosCore` is exported.

### Changed

- Unknown units now throw in `add`/`subtract`/`startOf`/`endOf` (`startOf` silently
  returned a copy). Non-finite amounts give an invalid instance.
- Core `format()` interprets all moment.js tokens, so letters such as `D`, `M`, `A`
  in a template are now tokens; wrap literal text in `[ ]`.
- `DDD`/`DDDD` follow moment.js (`DDD` = 1-366, `DDDD` = zero-padded); they were swapped.
- `add(1.5, 'months')` rounds to whole months; fractional days add the remainder as
  elapsed time.
- `kairos(utcInstance)` keeps UTC mode. `tz(zone)` for zones other than UTC still returns
  a local-mode instance showing the wall-clock time of that zone.
- `exports`: removed the `browser` condition (it pointed bundlers to the UMD file, which
  has no ES exports); each subpath now has `import`/`require` conditions with their own
  types; added `./package.json`. The UMD/IIFE global `kairos` is now the callable
  function (it was a namespace object). Minified bundles keep `console.warn/error`.
- Removed the consumer-facing `postinstall` message, scripts that referenced a missing
  `tools/` directory, the broken `jest.config.enhanced.cjs`, the unused ESLint/size-limit/
  rollup configs and `.npmignore` (`files` decides what is published).
  `dist/` is no longer committed.
- `engines.node` is now `>=18`.
- Large performance improvement for business-day and holiday checks (per-year holiday
  lookup table; the benchmark suite went from ~63 s to ~3 s) and for arithmetic
  (no per-clone `FinalizationRegistry`: 200k `add()` calls 151 ms -> 31 ms).

## [1.0.0] - 2025-08-09

### Initial Release

#### Core Features
- Date creation from multiple formats (string, timestamp, array, object)
- Immutable date manipulation (add, subtract, set)
- Comprehensive comparison methods (before, after, same, between)
- Flexible formatting with extensive token support
- Invalid date handling and validation
- Method chaining support
- Clone functionality for safe operations

#### Plugin System
- Modular architecture for extensibility
- Tree-shaking compatible
- Dynamic plugin loading
- Plugin development framework

#### Included Plugins

**Business Days** (`business/workday`)
- Business day detection
- Holiday-aware calculations
- Add/subtract business days
- Count business days between dates

**Calendar** (`calendar/calendar`)
- Week numbers (ISO and standard)
- Quarter calculations
- Day of year operations
- Leap year detection
- Days in month/year

**Duration** (`duration/duration`)
- ISO 8601 duration support
- Human-readable formatting
- Duration arithmetic
- Component extraction

**Fiscal** (`fiscal/fiscal`)
- Configurable fiscal year start
- Fiscal quarter calculations
- Fiscal year operations

**Format** (`format/format`)
- Extended formatting tokens
- Locale-aware formatting
- Custom format patterns

**Holiday** (`holiday/holiday`)
- Multi-locale holiday definitions
- Custom holiday support
- Holiday detection
- Holiday information retrieval

**Locales** (`locale/*`)
- English (US) - en-US
- German (Germany) - de-DE
- Turkish (Turkey) - tr-TR
- Japanese (Japan) - ja-JP

**Parse** (`parse/*`)
- ISO 8601 parser
- RFC 2822 parser
- Unix timestamp parser
- Flexible date parser

**Range** (`range/range`)
- Date range creation
- Range containment checks
- Range overlap detection
- Duration calculation

**Relative** (`relative/relative`)
- Human-readable time differences
- "Time ago" formatting
- Calendar time display
- Customizable thresholds

**Timezone** (`timezone/timezone`)
- UTC mode support
- Local/UTC conversion
- Timezone offset handling
- DST awareness

#### Quality
- 371 tests passing
- Cross-platform compatibility
- Performance benchmarks
- Memory efficiency tests
- TypeScript definitions

#### Bundle Sizes
- Core: ~14KB minified + gzipped
- All plugins: ~112KB minified + gzipped

---
