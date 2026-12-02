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

// Plugin collision warnings: the readable bundles are development builds, the
// minified ones production builds (tsup.config.ts defines process.env.NODE_ENV).
for (const [file, expected] of [
  ['dist/kairos.umd.js', 1],
  ['dist/kairos.umd.min.js', 0],
]) {
  let warnings = 0;
  const context = { console: { ...console, warn: () => warnings++ } };
  context.window = context;
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(readFileSync(join(root, file), 'utf8'), context);
  const plugin = (name) => ({ name, install: (k) => k.extend({ smokeCollision: () => name }) });
  context.kairos.use(plugin('smoke-a'));
  context.kairos.use(plugin('smoke-b'));
  assert.equal(context.kairos().smokeCollision(), 'smoke-b');
  assert.equal(warnings, expected, `${file}: ${warnings} collision warnings`);
}
console.log('Browser bundle collision warnings ok');
