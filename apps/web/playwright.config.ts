import { defineConfig, devices } from '@playwright/test';

const databaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/street_fut';
const revalidateSecret =
  process.env.REVALIDATE_SECRET ?? 'dev-only-revalidate-secret-key';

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
    baseURL: 'http://localhost:3000',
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
      url: 'http://127.0.0.1:4000/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: '4000',
        DATABASE_URL: databaseUrl,
        BETTER_AUTH_SECRET:
          process.env.BETTER_AUTH_SECRET ??
          'dev-only-change-me-32-chars-minimum-secret-key',
        BETTER_AUTH_URL: 'http://localhost:3000',
        WEB_APP_URL: 'http://localhost:3000',
        REVALIDATE_SECRET: revalidateSecret,
        PGBOSS_ENABLED: 'true',
        REALTIME_ENABLED: 'true',
        SMTP_HOST: process.env.SMTP_HOST ?? 'localhost',
        SMTP_PORT: process.env.SMTP_PORT ?? '1025',
      },
    },
    {
      command: 'pnpm exec next start -p 3000',
      url: 'http://localhost:3000/fr',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        API_INTERNAL_URL: 'http://127.0.0.1:4000',
        NEXT_PUBLIC_SW_ENABLED: 'true',
        REVALIDATE_SECRET: revalidateSecret,
      },
    },
  ],
});
