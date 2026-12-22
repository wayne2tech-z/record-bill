import { defineConfig } from 'vitest/config';

// Unit and persistence tests run in Node; IndexedDB comes from fake-indexeddb.
// UI behaviour is covered by Playwright (tests/e2e), not here.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    passWithNoTests: true,
  },
});
