import { defineConfig, devices } from '@playwright/test';

const WEB_URL = 'http://localhost:3400';

/** The demo has no server but itself. Needs `pnpm build:demo` first. */
export default defineConfig({
  testDir: './e2e',
  testMatch: '*.demo.ts',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    timezoneId: 'America/Los_Angeles',
    baseURL: WEB_URL,
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: 'pnpm start:demo', url: WEB_URL },
});
