import { defineConfig, devices } from '@playwright/test';

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!env.CI,
  retries: env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: env.E2E_BASE_URL ?? 'http://127.0.0.1:4174',
    trace: 'on-first-retry',
    ...(env.PLAYWRIGHT_CHROMIUM_PATH
      ? { launchOptions: { executablePath: env.PLAYWRIGHT_CHROMIUM_PATH } }
      : {}),
  },
  webServer: env.E2E_BASE_URL
    ? undefined
    : {
        command: 'pnpm preview --host 127.0.0.1 --port 4174',
        url: 'http://127.0.0.1:4174',
        reuseExistingServer: !env.CI,
        timeout: 30_000,
      },
  projects: [
    {
      name: 'mobile-chromium',
      use: { ...devices['iPhone 14'], browserName: 'chromium' },
    },
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
