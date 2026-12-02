/**
 * `kairos.use()` accepts module namespace objects whose `default` export is a
 * plugin (its JSDoc says so and the runtime unwraps them), but its type only
 * took `KairosPlugin | KairosPlugin[]`, so `kairos.use(ns)` failed to compile.
 */
import { describe, test, expect, expectTypeOf } from 'vitest';
import kairos from '../../../src/core/plugin-system.js';
import * as durationModule from '../../../src/plugins/duration/duration.js';
import durationPlugin from '../../../src/plugins/duration/duration.js';
import type { KairosStatic } from '../../../src/core/types/base.js';

describe('kairos.use() accepts module namespace objects', () => {
  test('a namespace object type-checks and installs its default plugin', () => {
    const result = kairos.use(durationModule);
    expectTypeOf(result).toEqualTypeOf<KairosStatic>();
    expect(kairos.plugins.has(durationPlugin.name)).toBe(true);
  });

  test('arrays may mix plugins and namespace objects', () => {
    expect(() => kairos.use([durationPlugin, durationModule])).not.toThrow();
  });

  test('control: a plain plugin object is still accepted', () => {
    expect(() => kairos.use(durationPlugin)).not.toThrow();
  });
});
