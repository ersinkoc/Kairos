// A fresh setupFull() must print nothing: every plugin method collision (e.g. two
// locales defining the same holiday method) is reported by console.warn in
// development, and the test suite's shared setup never runs a fresh setupFull().
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const env = { ...process.env };
delete env.NODE_ENV; // development: collision warnings on

/** Run a fresh Node process and return what it printed. */
function run(args) {
  const result = spawnSync(process.execPath, args, { cwd: process.cwd(), env, encoding: 'utf8' });
  assert.equal(result.status, 0, `${args.join(' ')} failed:\n${result.stderr}`);
  return (result.stdout + result.stderr).trim();
}

const esm = `import { setupFull } from '@oxog/kairos'; setupFull();`;
const cjs = `require('@oxog/kairos').setupFull();`;
const subpaths =
  `import kairos, { setupFull } from '@oxog/kairos';` +
  `import engine from '@oxog/kairos/plugins/holiday/engine';` +
  `import de from '@oxog/kairos/plugins/locale/de-DE';` +
  `kairos.use([engine, de]); setupFull();`;

assert.equal(run(['--input-type=module', '-e', esm]), '', 'ESM setupFull() printed output');
assert.equal(run(['-e', cjs]), '', 'CommonJS setupFull() printed output');
assert.equal(
  run(['--input-type=module', '-e', subpaths]),
  '',
  'setupFull() after subpath locales printed output'
);

// Control: a real collision in the same environment is reported
const collide =
  `const k = require('@oxog/kairos').default;` +
  `const p = (name) => ({ name, install: (kk) => kk.extend({ smokeCollision() {} }) });` +
  `k.use(p('smoke-a')); k.use(p('smoke-b'));`;
assert.match(
  run(['-e', collide]),
  /plugin "smoke-b" replaces the instance method smokeCollision\(\)/
);

console.log('setupFull() warning smoke test ok');
