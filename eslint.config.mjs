import prettierConfig from 'eslint-config-prettier';
import prettierPlugin from 'eslint-plugin-prettier';
import { oxogConfig } from './eslint.base.mjs';

export default [
  ...oxogConfig({ browser: true }),
  {
    // Repo policy kept from 1.x: formatting is checked by prettier, and only
    // console.warn/error/debug in library code.
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    plugins: { prettier: prettierPlugin },
    rules: {
      'prettier/prettier': 'error',
      'no-console': ['warn', { allow: ['warn', 'error', 'debug'] }],
    },
  },
  {
    // 1.x policy, kept: the plugin API is dynamically typed by design (plugins add
    // methods through extend()/addStatic(), reached via KairosInstance's
    // `[key: string]: any`), so `any` flows through src (~1000 findings). Retyping the
    // plugin system is separate work; every other recommended-type-checked rule applies.
    files: ['src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-unary-minus': 'off',
    },
  },
  {
    // Tests and benchmarks print diagnostics on purpose
    files: ['tests/**/*.ts'],
    rules: {
      'no-console': 'off',
      // 1.x policy: callback signatures in tests often document parameters they do not use
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Must be last: turns off rules that conflict with prettier
  prettierConfig,
];
