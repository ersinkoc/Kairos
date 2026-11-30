// Entry point for the UMD/IIFE browser bundles: the global `kairos` is the
// callable kairos function itself, with the named exports attached to it
// (e.g. `kairos.holidayEngine`, `kairos.VERSION`).
import kairos from './core/plugin-system.js';
import * as named from './index.js';

for (const [name, value] of Object.entries(named)) {
  if (name !== 'default' && !(name in kairos)) {
    (kairos as any)[name] = value;
  }
}

export default kairos;
