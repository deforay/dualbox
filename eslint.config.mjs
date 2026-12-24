import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/'] },
  js.configs.recommended,
  { rules: { 'no-var': 'error', 'prefer-const': 'error', eqeqeq: 'error', curly: ['error', 'multi-line'] } },
  { files: ['src/*.js'], languageOptions: { sourceType: 'script', globals: { ...globals.browser, jQuery: 'readonly', define: 'readonly', module: 'readonly', require: 'readonly' } } },
  { files: ['**/*.mjs'], languageOptions: { globals: globals.node } },
];
