import { defineConfig, devices } from '@playwright/test';

// Real-stack suite (tests/e2e-live): runs against a running local API + booking dev server, no mocks.
// Not part of `pnpm test:e2e` / CI. See README "Live E2E (real stack)".
export default defineConfig({
  testDir: './tests/e2e-live',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.LIVE_BOOKING_URL ?? 'http://localhost:5174',
    trace: 'retain-on-failure',
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } }
      : {}),
  },
  projects: [
    { name: 'mobile-chromium', use: { ...devices['iPhone 14'], browserName: 'chromium' } },
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
