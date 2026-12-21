import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SPORT_VARIANTS } from '@street-fut/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DRIZZLE_DB } from '../../src/database/database.constants.js';
import type { Database } from '../../src/database/database.module.js';
import { member } from '../../src/database/schema/index.js';
import { PgThrottlerStorage } from '../../src/modules/security/pg-throttler.storage.js';
import {
  createAndActivateOrganization,
  createIntegrationApp,
  signUpTestUser,
  startPostgresTestHarness,
  TEST_ORIGIN,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

// Genuine minimal 1x1 transparent PNG
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('Multi-sport JSONB engine, media storage, white-label branding, role capabilities & PG throttler', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;

  beforeAll(async () => {
    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: false,
    });
  });

  afterAll(async () => {
    await app?.close();
    await harness?.stop();
  });

  it('exposes all 15 sport presets and enforces Basketball 3v3, Beach Volley (SETS) and Beach Handball rules', async () => {
    // 1. Public sport presets catalog
    const presetsRes = await request(app.getHttpServer())
      .get('/api/tournaments/sports/presets')
      .expect(200);
    expect(presetsRes.headers['x-request-id']).toBeTruthy();

    const presets = presetsRes.body as Array<{ variant: string }>;
    expect(presets).toHaveLength(SPORT_VARIANTS.length);
    for (const variant of SPORT_VARIANTS) {
      expect(presets.some((p) => p.variant === variant)).toBe(true);
    }

    const organizer = await signUpTestUser(app, {
      name: 'MultiSport Org',
      email: `ms-org-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: 'MultiSport Fed',
      slug: `ms-fed-${randomUUID().slice(0, 8)}`,
    });

    // 2. Basketball 3v3 (POINTS: +1/+2/+3, rejects Football GOAL)
    const bballRes = await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        name: 'Urban 3x3 Jam',
        slug: `urban-3x3-${randomUUID().slice(0, 8)}`,
        sportCategory: 'BASKETBALL',
        sportVariant: 'basketball_3v3',
        format: 'LEAGUE',
      })
      .expect(201);
    const bballId = (bballRes.body as { id: string }).id;

    const bTeamA = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${bballId}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'Dunk Squad', shortName: 'DNK' })
        .expect(201)
    ).body as { id: string };
    const bTeamB = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${bballId}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'Hoops City', shortName: 'HPS' })
        .expect(201)
    ).body as { id: string };

    const bPlayer = (
      await request(app.getHttpServer())
        .post(`/api/teams/${bTeamA.id}/players`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ displayName: 'Lucas Shooter', jerseyNumber: 23 })
        .expect(201)
    ).body as { id: string };

    const bSched = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${bballId}/generate-schedule`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ replaceScheduled: false })
        .expect(200)
    ).body as {
      matches: Array<{ id: string; homeTeamId: string; awayTeamId: string }>;
    };
    const bMatch = bSched.matches[0]!;
    const shooterIsHome = bMatch.homeTeamId === bTeamA.id;

    await request(app.getHttpServer())
      .post(`/api/matches/${bMatch.id}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    // Reject disallowed Football GOAL on Basketball tournament with RFC 7807 Problem Details
    const badEventRes = await request(app.getHttpServer())
      .post(`/api/matches/${bMatch.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'GOAL',
        teamId: bTeamA.id,
        minute: 1,
      })
      .expect(400);
    expect(badEventRes.headers['content-type']).toContain('problem+json');
    expect((badEventRes.body as { status: number }).status).toBe(400);

    // Record +3, +2, +1 for bTeamA => total 6 points
    for (const type of [
      'THREE_POINTER_3PT',
      'FIELD_GOAL_2PT',
      'FREE_THROW_1PT',
    ]) {
      await request(app.getHttpServer())
        .post(`/api/matches/${bMatch.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          clientEventId: randomUUID(),
          type,
          teamId: bTeamA.id,
          playerId: bPlayer.id,
          minute: 3,
        })
        .expect(201);
    }

    const bDetail = (
      await request(app.getHttpServer())
        .get(`/api/matches/${bMatch.id}`)
        .expect(200)
    ).body as { homeScore: number; awayScore: number };
    expect(shooterIsHome ? bDetail.homeScore : bDetail.awayScore).toBe(6);
    expect(shooterIsHome ? bDetail.awayScore : bDetail.homeScore).toBe(0);

    await request(app.getHttpServer())
      .post(`/api/matches/${bMatch.id}/finish`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({})
      .expect(200);

    const scorersRes = (
      await request(app.getHttpServer())
        .get(`/api/tournaments/${bballId}/top-scorers`)
        .expect(200)
    ).body as { scorers: Array<{ playerId: string; goals: number }> };
    expect(
      scorersRes.scorers.find((s) => s.playerId === bPlayer.id)?.goals,
    ).toBe(6);

    // 3. Beach Volley (SETS with winByTwo + periodScores)
    const volleyId = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: 'Sand Volley Open',
          slug: `sand-volley-${randomUUID().slice(0, 8)}`,
          sportCategory: 'VOLLEYBALL',
          sportVariant: 'beach_volley',
          rulesConfig: {
            targetScore: 5,
            tieBreakTargetScore: 5,
            setsToWin: 2,
            winByTwo: true,
          },
          format: 'LEAGUE',
        })
        .expect(201)
    ).body.id as string;

    const vTeamA = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${volleyId}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'Beach Duo A' })
        .expect(201)
    ).body as { id: string };
    const vTeamB = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${volleyId}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'Beach Duo B' })
        .expect(201)
    ).body as { id: string };

    const vMatch = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${volleyId}/generate-schedule`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ replaceScheduled: false })
        .expect(200)
    ).body.matches[0] as { id: string; homeTeamId: string; awayTeamId: string };

    await request(app.getHttpServer())
      .post(`/api/matches/${vMatch.id}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    // Set 1: Home wins 5-0
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post(`/api/matches/${vMatch.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          clientEventId: randomUUID(),
          type: 'POINT_SCORED',
          teamId: vMatch.homeTeamId,
        })
        .expect(201);
    }
    // Set 2: Away wins 5-0 via ACE
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post(`/api/matches/${vMatch.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          clientEventId: randomUUID(),
          type: 'ACE',
          teamId: vMatch.awayTeamId,
        })
        .expect(201);
    }
    // Set 3: Home wins 5-0 via ATTACK_KILL -> final sets 2-1
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post(`/api/matches/${vMatch.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          clientEventId: randomUUID(),
          type: 'ATTACK_KILL',
          teamId: vMatch.homeTeamId,
        })
        .expect(201);
    }

    const vDetail = (
      await request(app.getHttpServer())
        .get(`/api/matches/${vMatch.id}`)
        .expect(200)
    ).body as {
      homeScore: number;
      awayScore: number;
      periodScores: Array<{ period: number; home: number; away: number; completed: boolean }>;
    };
    expect(vDetail.homeScore).toBe(2);
    expect(vDetail.awayScore).toBe(1);
    expect(vDetail.periodScores).toEqual([
      { period: 1, home: 5, away: 0, completed: true },
      { period: 2, home: 0, away: 5, completed: true },
      { period: 3, home: 5, away: 0, completed: true },
    ]);
    expect(vTeamA.id).not.toBe(vTeamB.id);

    // 4. Beach Handball (DOUBLE_GOAL_2PT + SET_END)
    const handId = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: 'Beach Hand Series',
          slug: `beach-hand-${randomUUID().slice(0, 8)}`,
          sportCategory: 'HANDBALL',
          sportVariant: 'beach_hand',
          format: 'LEAGUE',
        })
        .expect(201)
    ).body.id as string;

    await request(app.getHttpServer())
      .post(`/api/tournaments/${handId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'Sand Hand A' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/tournaments/${handId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'Sand Hand B' })
      .expect(201);

    const hMatch = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${handId}/generate-schedule`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ replaceScheduled: false })
        .expect(200)
    ).body.matches[0] as { id: string; homeTeamId: string };

    await request(app.getHttpServer())
      .post(`/api/matches/${hMatch.id}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/matches/${hMatch.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'DOUBLE_GOAL_2PT',
        teamId: hMatch.homeTeamId,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/matches/${hMatch.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'SET_END',
      })
      .expect(201);

    const hDetail = (
      await request(app.getHttpServer())
        .get(`/api/matches/${hMatch.id}`)
        .expect(200)
    ).body as {
      homeScore: number;
      periodScores: Array<{ period: number; home: number; away: number; completed: boolean }>;
    };
    expect(hDetail.homeScore).toBe(1);
    expect(hDetail.periodScores[0]).toEqual({
      period: 1,
      home: 2,
      away: 0,
      completed: true,
    });
  });

  it('stores PNG media in PostgreSQL bytea, enforces magic bytes, updates white-label branding and isolates role capabilities', async () => {
    const organizer = await signUpTestUser(app, {
      name: 'Brand Owner',
      email: `brand-org-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: 'White Label Fed',
      slug: `wl-fed-${randomUUID().slice(0, 8)}`,
    });

    // 1. Reject forged PNG payload
    await request(app.getHttpServer())
      .post('/api/media/upload')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        fileName: 'fake.png',
        mimeType: 'image/png',
        purpose: 'ORG_LOGO',
        dataBase64: Buffer.from('not-a-real-png-at-all-123456').toString('base64'),
      })
      .expect(400);

    // 2. Upload valid PNG and fetch anonymously
    const uploadRes = await request(app.getHttpServer())
      .post('/api/media/upload')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        fileName: 'federation-crest.png',
        mimeType: 'image/png',
        purpose: 'ORG_LOGO',
        dataBase64: VALID_PNG_BASE64,
      })
      .expect(201);
    const asset = uploadRes.body as { id: string; url: string };
    expect(asset.url).toBe(`/api/media/${asset.id}`);

    const downloadRes = await request(app.getHttpServer())
      .get(asset.url)
      .expect(200);
    expect(downloadRes.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(downloadRes.body as Buffer, Buffer.from(VALID_PNG_BASE64, 'base64'))).toBe(0);

    // 3. Reject invalid hex color
    await request(app.getHttpServer())
      .patch('/api/organizations/branding')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ primaryColor: '#zzzzzz' })
      .expect(400);

    // 4. Update white-label branding & verify WCAG contrast foreground
    await request(app.getHttpServer())
      .patch('/api/organizations/branding')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        primaryColor: '#1e40af',
        secondaryColor: '#f6f2e8',
        accentColor: '#ea580c',
        logoMediaId: asset.id,
      })
      .expect(200);

    const publicBranding = (
      await request(app.getHttpServer())
        .get(`/api/organizations/${org.organizationId}/branding`)
        .expect(200)
    ).body as {
      isCustom: boolean;
      primaryColor: string;
      primaryForeground: string;
      logoUrl: string | null;
    };
    expect(publicBranding.isCustom).toBe(true);
    expect(publicBranding.primaryColor).toBe('#1e40af');
    expect(publicBranding.primaryForeground).toBe('#f6f2e8');
    expect(publicBranding.logoUrl).toBe(`/api/media/${asset.id}`);

    // 5. Verify organizer auth-context capabilities & admin isolation
    const orgMe = (
      await request(app.getHttpServer())
        .get('/api/auth-context/me')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .expect(200)
    ).body as {
      session: { activeOrganizationRole: string | null };
      capabilities: {
        canManageOrganization: boolean;
        canManageTournaments: boolean;
        canOfficiate: boolean;
        canAccessAdmin: boolean;
      };
    };
    expect(orgMe.session.activeOrganizationRole).toBe('organizer');
    expect(orgMe.capabilities.canManageOrganization).toBe(true);
    expect(orgMe.capabilities.canManageTournaments).toBe(true);
    expect(orgMe.capabilities.canOfficiate).toBe(true);
    expect(orgMe.capabilities.canAccessAdmin).toBe(false);

    // Non-admin cannot access /api/admin/overview
    await request(app.getHttpServer())
      .get('/api/admin/overview')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(403);

    // 6. Pure referee role isolation
    const refereeUser = await signUpTestUser(app, {
      name: 'Pure Referee',
      email: `pure-ref-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const db = app.get<Database>(DRIZZLE_DB);
    await db.insert(member).values({
      id: `mem_${randomUUID().slice(0, 12)}`,
      organizationId: org.organizationId,
      userId: refereeUser.userId,
      role: 'referee',
    });

    const setActiveRes = await request(app.getHttpServer())
      .post('/api/auth/organization/set-active')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', refereeUser.cookie)
      .send({ organizationId: org.organizationId })
      .expect(200);
    const refCookies = setActiveRes.headers['set-cookie'];
    const refCookie = Array.isArray(refCookies)
      ? refCookies.map((c) => c.split(';')[0]).join('; ')
      : refereeUser.cookie;

    const refMe = (
      await request(app.getHttpServer())
        .get('/api/auth-context/me')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', refCookie)
        .expect(200)
    ).body as {
      capabilities: {
        canManageOrganization: boolean;
        canManageTournaments: boolean;
        canOfficiate: boolean;
        canManageCaptainTeam: boolean;
        canViewPlayerSpace: boolean;
        canCommentate: boolean;
        canAccessAdmin: boolean;
      };
    };
    expect(refMe.capabilities).toEqual({
      canManageOrganization: false,
      canManageTournaments: false,
      canOfficiate: true,
      canManageCaptainTeam: false,
      canViewPlayerSpace: false,
      canCommentate: false,
      canAccessAdmin: false,
    });

    // Referee is forbidden from creating tournaments or editing white-label branding
    await request(app.getHttpServer())
      .patch('/api/organizations/branding')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', refCookie)
      .send({ primaryColor: '#111111' })
      .expect(403);

    // 7. PostgreSQL Throttler Storage (zero Redis)
    const throttler = app.get(PgThrottlerStorage);
    const key = `test-throttle:${randomUUID()}`;
    const hit1 = await throttler.increment(key, 60_000, 2, 0, 'default');
    const hit2 = await throttler.increment(key, 60_000, 2, 0, 'default');
    const hit3 = await throttler.increment(key, 60_000, 2, 0, 'default');
    expect(hit1.totalHits).toBe(1);
    expect(hit2.totalHits).toBe(2);
    expect(hit3.totalHits).toBe(3);
  });
});
