// Marks dist/cjs as CommonJS so Node and TypeScript treat the .js/.d.ts files there as CJS
// (the package root is "type": "module").
import { mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('dist/cjs', { recursive: true });
writeFileSync('dist/cjs/package.json', JSON.stringify({ type: 'commonjs' }, null, 2) + '\n');
