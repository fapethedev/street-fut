import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../src/app.configure.js';

describe('API smoke (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    process.env.PGBOSS_ENABLED = 'false';
    process.env.REALTIME_ENABLED = 'false';

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health is accessible anonymously', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'street-fut-api',
    });
  });

  it('GET /api/auth-context/me rejects unauthenticated callers by default', async () => {
    await request(app.getHttpServer())
      .get('/api/auth-context/me')
      .expect(401);
  });
});
