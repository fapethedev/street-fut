import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import request from 'supertest';
import { configureApp } from '../../src/app.configure.js';
import type { Database } from '../../src/database/database.module.js';
import * as schema from '../../src/database/schema/index.js';

export const TEST_ORIGIN = 'http://localhost:3000';

/**
 * Automatically points Testcontainers to the user's rootless Podman socket when present
 * and disables Ryuk for rootless Podman compatibility.
 */
export function configureContainerRuntime(): void {
  if (process.env.DOCKER_HOST) {
    return;
  }

  const uid = typeof process.getuid === 'function' ? process.getuid() : 1000;
  const runtimeDir = process.env.XDG_RUNTIME_DIR ?? `/run/user/${uid}`;
  const podmanSocket = `${runtimeDir}/podman/podman.sock`;

  if (existsSync(podmanSocket)) {
    process.env.DOCKER_HOST = `unix://${podmanSocket}`;
    if (!process.env.TESTCONTAINERS_RYUK_DISABLED) {
      process.env.TESTCONTAINERS_RYUK_DISABLED = 'true';
    }
  }
}

export interface PostgresTestHarness {
  container: StartedPostgreSqlContainer;
  connectionUri: string;
  pool: Pool;
  db: Database;
  stop: () => Promise<void>;
}

export async function startPostgresTestHarness(): Promise<PostgresTestHarness> {
  configureContainerRuntime();

  const container = await new PostgreSqlContainer(
    'docker.io/library/postgres:18.4',
  )
    .withDatabase('street_fut_test')
    .withUsername('postgres')
    .withPassword('postgres')
    .start();

  const connectionUri = container.getConnectionUri();
  const pool = new Pool({ connectionString: connectionUri });
  const db = drizzle(pool, { schema });

  const migrationsFolder = resolve(import.meta.dirname, '../../drizzle');
  await migrate(db, { migrationsFolder });

  return {
    container,
    connectionUri,
    pool,
    db,
    stop: async () => {
      await pool.end();
      await container.stop();
    },
  };
}

export async function createIntegrationApp(
  connectionUri: string,
  options: {
    pgBossEnabled?: boolean;
    realtimeEnabled?: boolean;
    webAppUrl?: string;
    revalidateSecret?: string;
    smtpHost?: string;
    smtpPort?: number;
  } = {},
): Promise<NestExpressApplication> {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = connectionUri;
  process.env.PGBOSS_ENABLED = options.pgBossEnabled ? 'true' : 'false';
  process.env.REALTIME_ENABLED = options.realtimeEnabled ? 'true' : 'false';
  process.env.BETTER_AUTH_URL = TEST_ORIGIN;
  process.env.WEB_APP_URL = options.webAppUrl ?? TEST_ORIGIN;
  process.env.REVALIDATE_SECRET =
    options.revalidateSecret ?? 'integration-revalidate-secret-key';
  if (options.smtpHost) {
    process.env.SMTP_HOST = options.smtpHost;
  }
  if (options.smtpPort !== undefined) {
    process.env.SMTP_PORT = String(options.smtpPort);
  }
  process.env.BETTER_AUTH_SECRET =
    'integration-test-secret-with-at-least-32-characters';

  const { AppModule } = await import('../../src/app.module.js');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  configureApp(app);
  await app.init();

  return app;
}

export function extractCookies(
  setCookieHeader: string | string[] | undefined,
): string {
  if (!setCookieHeader) return '';
  const items = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [setCookieHeader];
  return items.map((cookie) => cookie.split(';')[0]).join('; ');
}

export interface SignedUpSession {
  userId: string;
  email: string;
  name: string;
  cookie: string;
}

export async function signUpTestUser(
  app: NestExpressApplication,
  params: { name: string; email: string; password?: string },
): Promise<SignedUpSession> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/sign-up/email')
    .set('Origin', TEST_ORIGIN)
    .send({
      name: params.name,
      email: params.email,
      password: params.password ?? 'Password123!',
    })
    .expect(200);

  const cookie = extractCookies(res.headers['set-cookie']);
  const body = res.body as { user: { id: string; email: string; name: string } };

  return {
    userId: body.user.id,
    email: body.user.email,
    name: body.user.name,
    cookie,
  };
}

export async function createAndActivateOrganization(
  app: NestExpressApplication,
  cookie: string,
  params: { name: string; slug: string },
): Promise<{ organizationId: string; cookie: string }> {
  const createRes = await request(app.getHttpServer())
    .post('/api/auth/organization/create')
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .send(params)
    .expect(200);

  const orgId = (createRes.body as { id: string }).id;

  const activeRes = await request(app.getHttpServer())
    .post('/api/auth/organization/set-active')
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .send({ organizationId: orgId })
    .expect(200);

  const updatedCookie =
    extractCookies(activeRes.headers['set-cookie']) || cookie;

  return { organizationId: orgId, cookie: updatedCookie };
}

export async function setActiveOrganization(
  app: NestExpressApplication,
  cookie: string,
  organizationId: string,
): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/organization/set-active')
    .set('Origin', TEST_ORIGIN)
    .set('Cookie', cookie)
    .send({ organizationId })
    .expect(200);

  return extractCookies(res.headers['set-cookie']) || cookie;
}
