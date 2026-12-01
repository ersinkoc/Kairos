import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/__tests__/**/*.ts', 'src/**/*.{spec,test}.ts', 'tests/**/*.{spec,test}.ts'],
    // tests/package runs against the packed archive (scripts/check-package.mjs)
    exclude: ['**/node_modules/**', 'dist/**', 'tests/package/**'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 10_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts', 'src/browser.ts', 'src/**/*.test.ts', 'src/**/*.spec.ts'],
      reporter: ['text', 'lcov', 'html'],
      // Measured with TZ=America/New_York (npm run test:coverage); not below the jest
      // baseline (branches 53 / functions 57 / lines 71 / statements 71).
      thresholds: {
        branches: 53,
        functions: 57,
        lines: 71,
        statements: 71,
      },
    },
  },
});
