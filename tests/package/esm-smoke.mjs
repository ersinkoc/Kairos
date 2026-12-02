// Smoke test of the installed package (ESM): README quick start and cross-entry identity.
import assert from 'node:assert/strict';
import kairos, {
  KairosCore,
  VERSION,
  holidayEngine as engineFromMain,
  setupFull,
} from '@oxog/kairos';
import holidayEngine from '@oxog/kairos/plugins/holiday/engine';
import localeUS from '@oxog/kairos/plugins/locale/en-US';
import localeFR from '@oxog/kairos/plugins/locale/fr-FR';
import timezonePlugin from '@oxog/kairos/plugins/timezone/timezone';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
assert.equal(VERSION, require('@oxog/kairos/package.json').version);

// Subpath plugins share module state with the main entry (no duplicated copies)
assert.equal(holidayEngine, engineFromMain);
kairos.use([holidayEngine, localeUS, localeFR, timezonePlugin]);
const date = kairos('2024-12-25');
assert.ok(date instanceof KairosCore);
assert.equal(date.format('MMMM D, YYYY'), 'December 25, 2024');
assert.equal(date.isHoliday(), true);
assert.equal(date.getHolidayName(), 'Christmas Day');
assert.ok(date.isBefore(date.add(1, 'day')));
assert.equal(kairos('2024-01-31').add(1, 'month').format(), '2024-02-29');
assert.equal(kairos('2024-06-15').diff(kairos('2024-06-20'), 'days'), -5);
assert.equal(kairos('2024-06-15').isSame('2024-06-20', 'month'), true);
assert.equal(kairos('2024-02-30').isValid(), false);
assert.equal(kairos.utc('2024-06-15T14:30:00').add(1, 'hour').format('HH:mm'), '15:30');
assert.equal(kairos('2024-06-15T12:00:00Z').utc().format('HH:mm'), '12:00');

kairos.setLocale('fr-FR');
assert.equal(kairos('2024-07-14').format('LLLL'), 'dimanche 14 juillet 2024 00:00');
assert.equal(kairos('2024-07-14').isHoliday(), true);
kairos.locale('en-US');

assert.equal(typeof setupFull().duration, 'function');
console.log('ESM smoke test ok');
