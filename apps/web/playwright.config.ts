import { defineConfig, devices } from '@playwright/test';

const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/street_fut';
const revalidateSecret =
  process.env.REVALIDATE_SECRET ?? 'dev-only-revalidate-secret-key';
const webPort = process.env.PLAYWRIGHT_WEB_PORT ?? '3100';
const apiPort = process.env.PLAYWRIGHT_API_PORT ?? '4000';
const webOrigin = `http://localhost:${webPort}`;
const apiOrigin = `http://127.0.0.1:${apiPort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: webOrigin,
    serviceWorkers: 'allow',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
      },
    },
  ],
  webServer: [
    {
      command: 'node ../api/dist/main.js',
      url: `${apiOrigin}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: apiPort,
        DATABASE_URL: databaseUrl,
        BETTER_AUTH_SECRET:
          process.env.BETTER_AUTH_SECRET ??
          'dev-only-change-me-32-chars-minimum-secret-key',
        BETTER_AUTH_URL: webOrigin,
        WEB_APP_URL: webOrigin,
        REVALIDATE_SECRET: revalidateSecret,
        PGBOSS_ENABLED: 'true',
        REALTIME_ENABLED: 'true',
        SMTP_HOST: process.env.SMTP_HOST ?? 'localhost',
        SMTP_PORT: process.env.SMTP_PORT ?? '1025',
      },
    },
    {
      command: `pnpm exec next start -p ${webPort}`,
      url: `${webOrigin}/fr`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        API_INTERNAL_URL: apiOrigin,
        WEB_APP_URL: webOrigin,
        NEXT_PUBLIC_SW_ENABLED: 'true',
        REVALIDATE_SECRET: revalidateSecret,
      },
    },
  ],
});
