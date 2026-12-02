/**
 * Plugin collision warnings follow NODE_ENV, read in a form bundlers replace
 * (round 7, F22). The browser-bundle behaviour itself is checked by
 * tests/package/browser-smoke.cjs and the package smoke tests.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { setupFull } from '../../src/index.js';

const kairos = setupFull() as any;
const saved = process.env.NODE_ENV;

afterEach(() => {
  if (saved === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = saved;
  vi.restoreAllMocks();
});

function collide(prefix: string): number {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  warn.mockClear();
  kairos.use({ name: `${prefix}-a`, install: (k: any) => k.extend({ [`${prefix}M`]: () => 1 }) });
  kairos.use({ name: `${prefix}-b`, install: (k: any) => k.extend({ [`${prefix}M`]: () => 2 }) });
  return warn.mock.calls.filter((c) => String(c[0]).includes('replaces the instance method'))
    .length;
}

describe('collision warnings and NODE_ENV', () => {
  test('warn when NODE_ENV is unset or development, stay silent in production', () => {
    delete process.env.NODE_ENV;
    expect(collide('r7unset')).toBe(1);
    process.env.NODE_ENV = 'development';
    expect(collide('r7dev')).toBe(1);
    process.env.NODE_ENV = 'production';
    expect(collide('r7prod')).toBe(0);
  });

  test('NODE_ENV is read as the literal process.env.NODE_ENV that bundlers substitute', () => {
    // A lookup through globalThis (or a typeof guard in front of it) is never replaced
    // by webpack DefinePlugin / Vite / esbuild define, so browser dev builds stayed silent.
    const source = readFileSync(
      new URL('../../src/core/plugin-system.ts', import.meta.url),
      'utf8'
    );
    const body = /function isDevelopment\(\)[^{]*\{([\s\S]*?)\n\}/.exec(source)?.[1] ?? '';
    expect(body).toMatch(/\bprocess\.env\.NODE_ENV\b/);
    expect(body).not.toMatch(/globalThis|typeof process/);
  });
});
