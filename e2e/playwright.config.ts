import { defineConfig, devices } from '@playwright/test';
import { PORTS, readState, urls } from './harness.js';

const CI = Boolean(process.env.CI);

// The API, the database and the fakes are started by `pnpm e2e:backend:up` (ponteguai-api); the storefront is started here.
const stack = readState();

export default defineConfig({
  testDir: './specs',
  outputDir: 'test-results',
  globalSetup: './global.setup.ts',
  // Every test builds its own tenant/store through the API, so files and tests can run side by side
  fullyParallel: true,
  forbidOnly: CI,
  // Retries hide flakiness: off locally, a safety net on CI (the first retry records a trace)
  retries: Number(process.env.E2E_RETRIES ?? (CI ? 2 : 0)),
  workers: Number(process.env.E2E_WORKERS ?? (CI ? 2 : 4)),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    [CI ? 'github' : 'list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: urls.storefront,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next dev --port ${PORTS.storefront}`,
    cwd: '..',
    url: `${urls.storefront}/api/health`,
    // The port belongs to the e2e run: a leftover server would hold the previous run's API settings
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      API_URL: urls.apiForStorefront,
      NEXT_PUBLIC_API_URL: urls.apiForStorefront,
      // Path mode: stores are http://localhost:<port>/<slug>
      PLATFORM_DOMAIN: '',
      DEV_STORE_SLUG: '',
      // The same secret the API instances run with, so server-side calls take the trusted-frontend path
      FRONTEND_TRUST_TOKEN: stack.frontendTrustToken,
      DASHBOARD_ORIGINS: urls.dashboard,
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});
