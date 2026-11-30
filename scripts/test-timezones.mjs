// Runs the whole Jest suite under several time zones (with and without DST, east and
// west of UTC, half-hour offsets) to prove the library and its tests do not depend on
// the machine's time zone. Zone-specific DST assertions run when their zone is active.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const jest = require.resolve('jest/bin/jest');
const zones = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['UTC', 'America/New_York', 'Australia/Sydney', 'Asia/Kolkata', 'Europe/London'];

let failed = false;
for (const zone of zones) {
  console.log(`\n=== TZ=${zone} ===`);
  const result = spawnSync(process.execPath, [jest, '--config', 'jest.config.cjs', '--silent'], {
    stdio: 'inherit',
    env: { ...process.env, TZ: zone },
  });
  if (result.status !== 0) {
    console.error(`Tests failed with TZ=${zone}`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
