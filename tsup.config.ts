import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Options } from 'tsup';

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
) as {
  version: string;
};

/** Every plugin module that package.json exports (locale holiday tables are internal). */
function pluginEntries(dir = 'src/plugins'): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pluginEntries(path);
    if (!path.endsWith('.ts') || path.endsWith('.d.ts')) return [];
    return /^src\/plugins\/locale\/[^/]+\/holidays\.ts$/.test(path.replace(/\\/g, '/'))
      ? []
      : [path];
  });
}

const banner = `/*!
 * Kairos v${version}
 * (c) ${new Date().getFullYear()} Ersin Koc
 * Released under the MIT License
 * https://github.com/ersinkoc/kairos
 */`;

// The minified browser bundles keep the 1.x terser settings (rollup + @rollup/plugin-terser).
const terserOptions = {
  compress: {
    // Keep console.warn/error: they report memory alerts and errors to the user
    drop_console: false,
    drop_debugger: true,
    pure_funcs: ['console.log', 'console.info', 'console.debug'],
    passes: 2,
    unsafe: true,
    unsafe_comps: true,
    unsafe_Function: true,
    unsafe_math: true,
    unsafe_proto: true,
    unsafe_regexp: true,
  },
  format: { comments: /^!/, preserve_annotations: false },
  mangle: { toplevel: false, properties: { regex: /^_/ } },
};

// UMD is not an esbuild/tsup format: the CommonJS build of src/browser.ts is wrapped in
// the same UMD header rollup emitted, and the factory returns the default export (the
// callable `kairos` function) for CommonJS, AMD and the `kairos` global alike.
const umdHeader =
  "(function (global, factory) { typeof exports === 'object' && typeof module !== 'undefined' ? module.exports = factory() :" +
  " typeof define === 'function' && define.amd ? define(factory) :" +
  " (global = typeof globalThis !== 'undefined' ? globalThis : global || self, global.kairos = factory()); })(this, (function () { 'use strict';" +
  ' var module = { exports: {} }; var exports = module.exports;';
const umdFooter = 'return module.exports.default; }));';

/** One browser bundle in dist/: kairos.<suffix>. */
function browserBundle(
  suffix: string,
  format: 'esm' | 'cjs' | 'iife',
  minify: boolean,
  wrap: { header?: string; footer?: string } = {}
): Options {
  const browser = format !== 'esm';
  return {
    // UMD/IIFE bundles expose the callable kairos function as the `kairos` global
    // (src/browser.ts); the ESM bundles keep the named exports of src/index.ts.
    entry: { kairos: browser ? 'src/browser.ts' : 'src/index.ts' },
    outDir: 'dist',
    format: [format],
    outExtension: () => ({ js: `.${suffix}` }),
    platform: 'browser',
    target: 'es2020',
    keepNames: true,
    ...(format === 'iife' ? { globalName: 'kairos' } : {}),
    banner: { js: wrap.header ? `${banner}\n${wrap.header}` : banner },
    ...(wrap.footer ? { footer: { js: wrap.footer } } : {}),
    ...(minify ? { minify: 'terser' as const, terserOptions } : {}),
    // The browser bundles have no bundler after them: the readable ones are development
    // builds (plugin collision warnings on), the minified ones production builds (silent).
    // esbuild would otherwise define "development" for every browser-platform bundle.
    define: { 'process.env.NODE_ENV': JSON.stringify(minify ? 'production' : 'development') },
    sourcemap: true,
    splitting: false,
    // esbuild's own tree shaking; tsup's rollup pass (treeshake: true) emits ESM for the
    // UMD build
    treeshake: false,
    dts: false,
    clean: false,
  };
}

// esbuild's IIFE assigns the module namespace to the global; unwrap the default export.
const iifeFooter = { footer: 'kairos = kairos.default;' };

export default defineConfig([
  {
    // Library: the main entry and every plugin subpath, ESM + CommonJS. Shared chunks
    // keep one copy of the plugin system, so subpath plugins and the main entry share
    // state (holidayEngine from a subpath === holidayEngine from the main entry).
    entry: ['src/index.ts', ...pluginEntries()],
    format: ['esm', 'cjs'],
    dts: true,
    splitting: true,
    // Keep the syntax level of the 1.x (tsc, ES2020) build.
    target: 'es2020',
    // Class names survive bundling (KairosCore.name, error class names).
    keepNames: true,
    platform: 'neutral',
    sourcemap: false,
    treeshake: false,
    // `npm run build` empties dist/ first (the configs build in parallel)
    clean: false,
  },
  browserBundle('umd.js', 'cjs', false, { header: umdHeader, footer: umdFooter }),
  browserBundle('umd.min.js', 'cjs', true, { header: umdHeader, footer: umdFooter }),
  browserBundle('esm.js', 'esm', false),
  browserBundle('esm.min.js', 'esm', true),
  browserBundle('iife.js', 'iife', false, iifeFooter),
  browserBundle('iife.min.js', 'iife', true, iifeFooter),
  // Modern ES2020 build for bundlers (minified ESM, like 1.x)
  browserBundle('modern.js', 'esm', true),
]);
