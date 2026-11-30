// The UMD bundle defines a callable `kairos` global (README "Browser Usage").
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join, dirname } = require('node:path');
const vm = require('node:vm');

const root = dirname(require.resolve('@oxog/kairos/package.json'));
for (const file of ['dist/kairos.umd.min.js', 'dist/kairos.iife.min.js']) {
  const context = { console };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(readFileSync(join(root, file), 'utf8'), context);
  const kairos = context.kairos;
  assert.equal(typeof kairos, 'function', `${file}: global kairos is not a function`);
  assert.equal(kairos('2024-06-15').format('MMMM D, YYYY'), 'June 15, 2024');
  kairos.use([kairos.holidayEngine, kairos.localeUS]);
  assert.equal(kairos('2024-12-25').isHoliday(), true);
}
console.log('Browser bundle smoke test ok');
