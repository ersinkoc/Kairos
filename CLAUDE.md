# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Kairos is a zero-dependency JavaScript date/time library with a modular plugin architecture. The library provides immutable date manipulation with extensive plugin support for business days, holidays, localization, and more.

## Development Commands

### Build Commands

```bash
npm run build          # Clean build with tsup (tsup.config.ts): ESM (.js) + CommonJS (.cjs) with
                       # .d.ts/.d.cts for the main entry and every plugin, plus the browser
                       # bundles dist/kairos.{umd,iife,esm}[.min].js and kairos.modern.js
                       # (src/browser.ts is the UMD/IIFE entry)
```

### Test Commands

```bash
npm test               # vitest (once)
npm run test:coverage  # vitest with enforced coverage thresholds, TZ=America/New_York
npm run test:tz        # Whole suite under UTC, New York, Sydney, Kolkata and London
npm run test:package   # Pack, install and check the archive as a consumer (ESM, CJS, types)
npm run test:unit      # Unit tests only
```

### Code Quality Commands

```bash
npm run lint           # ESLint on src and tests (--max-warnings=0)
npm run typecheck      # tsc for the library and for the tests (tsconfig.test.json)
npm run check          # lint + typecheck + test:coverage + test:tz
```

Tests must not depend on the machine's time zone. DST-specific assertions are gated on
the active zone (see tests/unit/hardening-2026-11-30.test.ts) and run via `test:tz`.

## Architecture

### Core Structure

The library follows a plugin-based architecture where the core (`src/core/plugin-system.ts`) provides base functionality and plugins extend it:

- **Core System** (`src/core/`): Base date manipulation, plugin system, and utilities
  - `plugin-system.ts`: Central KairosCore class with plugin registration
  - `locale-manager.ts`: Manages locale data and switching
  - `types/`: TypeScript type definitions
  - `utils/`: Caching (LRU), validation utilities

- **Plugins** (`src/plugins/`): Modular extensions
  - `business/`: Business day calculations and fiscal year support
  - `holiday/`: Dynamic holiday calculation with multiple calculator strategies
  - `locale/`: Locale-specific data (en-US, de-DE, ja-JP, tr-TR, etc.)
  - `parse/`: Various parsing strategies (ISO, RFC2822, Unix, flexible)
  - `format/`: Date formatting with token support
  - `duration/`, `range/`, `relative/`, `timezone/`, `calendar/`: Additional functionality

### Plugin System

Plugins are registered via `kairos.use()` and can provide:

- Instance methods (added to Kairos instances)
- Static methods (added to the kairos function itself)
- Parse handlers (custom parsing logic)
- Format handlers (custom formatting logic)
- Locale data (translations, holiday definitions)

### Holiday Engine

The holiday system uses calculator strategies for different holiday types:

- `fixed`: Fixed date holidays (e.g., January 1)
- `nth-weekday`: Nth weekday of month (e.g., 2nd Monday of May)
- `easter-based`: Easter and related holidays
- `lunar`: Lunar calendar holidays
- `relative`: Holidays relative to other holidays
- `custom`: Custom calculation functions

### Testing Strategy

- **Unit Tests** (`tests/unit/`): Test individual components
- **Integration Tests** (`tests/integration/`): Test cross-component functionality
- **Performance Tests** (`tests/performance/`): Benchmark critical operations
- **Setup** (`tests/setup.ts`): Global test configuration with all plugins loaded
- Tests use vitest (globals; tests/setup.ts is a setup file)
- Coverage thresholds are enforced in vitest.config.ts

### Build Process

1. tsup (esbuild) builds ES2020 ESM + CommonJS with shared chunks, so plugin subpaths and the main entry share one plugin system
2. tsup also builds the browser bundles (UMD via a wrapper around the CommonJS build, IIFE, ESM; minified with terser)
3. Type declarations included (.d.ts and .d.cts); source maps are not published
4. Tree-shaking supported via ES modules

## Key Implementation Notes

1. **Immutability**: All date operations return new instances. Never mutate the internal `_date` property.

2. **Plugin Registration**: Plugins must be registered before use. The test setup (`tests/setup.ts`) loads all plugins.

3. **Type Safety**: Strict TypeScript configuration enforces null checks, unused variables, and exact optional properties.

4. **Module Resolution**: Uses `.js` extensions in imports for ES module compatibility (vitest and tsup resolve them to the .ts sources).

5. **Locale Management**: Locales must be registered before switching. Default is 'en-US' after loading locale plugins.

6. **Caching**: LRU cache used for performance optimization in holiday calculations and date parsing.

7. **Error Handling**: Use the `throwError` utility from validators for consistent error messages.

## Common Patterns

### Adding a New Plugin

1. Create plugin file in appropriate `src/plugins/` subdirectory
2. Implement `KairosPlugin` interface
3. Export from `src/index.ts` for public API (every file under `src/plugins/` is built and exported as `@oxog/kairos/plugins/<path>`; add a sample to `oxog.packageCheck.patternSamples` in package.json so `test:package` loads it)
4. Add tests in corresponding `tests/unit/` directory
5. Update documentation

### Testing Date Operations

```typescript
import kairos from '../src/core/plugin-system';
const date = kairos('2024-06-15');
// Test operations...
```

### Working with Holidays

```typescript
const holidays = kairos.getHolidays(2024);
const isHoliday = kairos('2024-12-25').isHoliday();
```

## Important Files

- `src/index.ts`: Main entry point and exports
- `src/core/plugin-system.ts`: Core Kairos class
- `tests/setup.ts`: Test configuration and utilities
- `vitest.config.ts`: test configuration
- `tsconfig.json`: TypeScript configuration (extends the managed tsconfig.base.json)
- `tsup.config.ts`: library and browser bundle build