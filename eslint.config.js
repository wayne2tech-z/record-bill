import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Days and months follow the app's fixed UTC+8 zone (src/domain/time.ts), never the phone's zone,
// so Date's local-time accessors and locale formatting without an explicit timeZone are off limits.
const noDeviceTimeZone = {
  selector:
    "MemberExpression[property.name=/^(get|set)(FullYear|Month|Date|Day|Hours|Minutes|Seconds|Milliseconds)$|^getTimezoneOffset$|^toLocale(Date|Time)?String$/]",
  message: 'Uses the device time zone. Use the helpers in src/domain/time.ts (UTC+8).',
};

export default defineConfig(
  {
    ignores: [
      'dist',
      'dev-dist',
      'node_modules',
      '.agents',
      '.claude',
      'design',
      'tests/deploy', // plain Node scripts (deploy smoke test, startup timing), like design/tools
      'tests/perf',
      'playwright-report',
      'test-results',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // This config file itself is plain JS outside every tsconfig.
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-syntax': ['error', noDeviceTimeZone],
    },
  },
  {
    // Layering: domain is pure TypeScript with no storage, UI or browser dependencies.
    files: ['src/domain/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB', 'fetch'].map((name) => ({
          name,
          message: 'domain must stay free of browser APIs.',
        })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Number', property: 'parseFloat', message: 'Never parse money as a float.' },
      ],
      // Repeats noDeviceTimeZone: a later config's rule replaces an earlier one, it does not merge.
      'no-restricted-syntax': [
        'error',
        noDeviceTimeZone,
        { selector: "CallExpression[callee.name='parseFloat']", message: 'Never parse money as a float.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['dexie', 'dexie-*'], message: 'domain must not depend on storage.' },
            { group: ['react', 'react-*', '@ionic/*', 'ionicons*'], message: 'domain must not depend on UI.' },
            { group: ['**/persistence/**', '**/features/**', '**/shared/**', '**/app/**'], message: 'domain must not import outer layers.' },
          ],
        },
      ],
    },
  },
  {
    // Persistence may use storage but never UI.
    files: ['src/persistence/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-*', '@ionic/*', 'ionicons*'], message: 'persistence must not depend on UI.' },
            { group: ['**/features/**', '**/shared/**', '**/app/**'], message: 'persistence must not import UI layers.' },
          ],
        },
      ],
    },
  },
  {
    files: ['*.config.{ts,js}', 'tests/e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
