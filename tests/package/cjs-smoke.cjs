// Smoke test of the installed package (CommonJS): README require() examples.
const assert = require('node:assert/strict');
const kairos = require('@oxog/kairos').default;
const { KairosCore, setupFull } = require('@oxog/kairos');

// README style: kairos.use() accepts what require() returns for a plugin subpath
kairos.use([
  require('@oxog/kairos/plugins/holiday/engine'),
  require('@oxog/kairos/plugins/business/workday'),
  require('@oxog/kairos/plugins/locale/en-US'),
  require('@oxog/kairos/plugins/duration/duration'),
  require('@oxog/kairos/plugins/range/range'),
  require('@oxog/kairos/plugins/relative/relative-time'),
]);

const christmas = kairos('2024-12-25');
assert.ok(christmas instanceof KairosCore);
assert.equal(christmas.isHoliday(), true);
assert.equal(christmas.isBusinessDay(), false);
assert.equal(kairos('2024-12-24').nextBusinessDay().format('YYYY-MM-DD'), '2024-12-26');
assert.equal(kairos.duration({ hours: 2, minutes: 30 }).asMinutes(), 150);
assert.equal(kairos.duration({ hours: 2, minutes: 30 }).toISOString(), 'PT2H30M');
const range = kairos.range(kairos('2024-01-01'), kairos('2024-01-31'));
assert.equal(range.contains(kairos('2024-01-15')), true);
const ref = kairos('2024-06-15T12:00:00');
assert.equal(kairos('2024-06-15T14:30:00').calendar(ref), 'Today at 2:30 PM');
assert.equal(typeof setupFull().getHolidays, 'function');
console.log('CJS smoke test ok');
