import { defineConfig, devices } from '@playwright/test';
import { API_URL, FAKE_PORT, MAILPIT_PORT, WEB_URL } from './e2e/addresses';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { baseURL: WEB_URL, channel: 'chrome', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'phone', testIgnore: '*.speed.ts', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'desktop', testIgnore: '*.speed.ts', use: { viewport: { width: 1440, height: 900 } } },
    // Frame rates need a real graphics card, so this one is run by hand: `pnpm test:speed`
    { name: 'speed', testMatch: '*.speed.ts', use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] } } },
  ],
  // Both need `pnpm build` first.
  webServer: [
    {
      command: 'node test/browser-stack.ts',
      cwd: '../api',
      url: `${API_URL}/readyz`,
      env: { API_URL, WEB_URL, FAKE_PORT, MAILPIT_PORT },
      timeout: 120_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 20_000 },
    },
    { command: `pnpm exec next start --port ${new URL(WEB_URL).port}`, url: WEB_URL, env: { API_URL } },
  ],
});
