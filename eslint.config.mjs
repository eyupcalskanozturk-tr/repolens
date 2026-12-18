import js from '@eslint/js';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  { ignores: ['node_modules/', 'dist/', '.scratch/', 'docs/'] },

  {
    name: 'repolens/recommended',
    files: ['**/*.{js,mjs}'],
    plugins: { js },
    extends: ['js/recommended'],
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-implicit-globals': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },

  // Eklentinin kendisi: derleme adımı yok, klasik betikler (modül değil).
  {
    name: 'repolens/extension',
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },
  {
    name: 'repolens/service-worker',
    files: ['src/background/**/*.js'],
    languageOptions: { globals: { ...globals.serviceworker, ...globals.webextensions } },
    // Service worker'ın kendi global kapsamı var; sayfa betikleriyle çakışma olmaz.
    rules: { 'no-implicit-globals': 'off' },
  },
  // core.js hem tarayıcıda hem Node testlerinde çalışır (UMD).
  {
    name: 'repolens/shared',
    files: ['src/shared/**/*.js'],
    languageOptions: { globals: { ...globals.node } },
  },

  // Testler ve betikler: Node.
  {
    name: 'repolens/node',
    files: ['tests/**/*.{js,mjs}', 'scripts/**/*.mjs', '*.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
      globals: { ...globals.node },
    },
    rules: { 'no-console': 'off' },
  },
  {
    name: 'repolens/node-cjs',
    files: ['tests/**/*.js'],
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    // Playwright'ın page.evaluate içine verilen kod tarayıcıda çalışır.
    name: 'repolens/e2e',
    files: ['tests/e2e/**/*.mjs'],
    languageOptions: { globals: { ...globals.browser, ...globals.webextensions } },
  },
]);
