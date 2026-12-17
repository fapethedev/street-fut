import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('API Phase 1 smoke (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.PGBOSS_ENABLED = 'false';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication({ bodyParser: false });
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
