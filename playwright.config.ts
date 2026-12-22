import { defineConfig, devices } from '@playwright/test';

const port = 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Each worker runs a WebKit iPhone; more than ~6 at once starves this machine and tests time out.
  workers: 6,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'zh-CN',
    timezoneId: 'Asia/Kuala_Lumpur',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'iphone-webkit',
      use: {
        ...devices['iPhone 15'],
        // Past the first-launch notice, so it does not cover every test; onboarding.spec.ts starts empty.
        // Accounts switched on, so tests can reach them; accountsSwitch.spec.ts covers them off.
        storageState: 'tests/e2e/state.json',
      },
    },
  ],
  // Tests run against the production build, so the service worker and manifest are real.
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    port,
    reuseExistingServer: !process.env.CI,
  },
});
