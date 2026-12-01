// Runs the whole test suite under several time zones (with and without DST, east and
// west of UTC, half-hour offsets) to prove the library and its tests do not depend on
// the machine's time zone. Zone-specific DST assertions run when their zone is active.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const vitest = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url));
const zones = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['UTC', 'America/New_York', 'Australia/Sydney', 'Asia/Kolkata', 'Europe/London'];

let failed = false;
for (const zone of zones) {
  console.log(`\n=== TZ=${zone} ===`);
  const result = spawnSync(process.execPath, [vitest, 'run', '--silent'], {
    stdio: 'inherit',
    env: { ...process.env, TZ: zone },
  });
  if (result.status !== 0) {
    console.error(`Tests failed with TZ=${zone}`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
