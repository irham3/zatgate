import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['hosted/reader/pkg/', 'dist/', '.wrangler/', 'release/', 'contracts/', 'node_modules/'] },
  js.configs.recommended,
  ts.configs.recommended,
);
