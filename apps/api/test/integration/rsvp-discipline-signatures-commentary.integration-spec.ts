import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DRIZZLE_DB } from '../../src/database/database.constants.js';
import type { Database } from '../../src/database/database.module.js';
import { member } from '../../src/database/schema/index.js';
import {
  createAndActivateOrganization,
  createIntegrationApp,
  signUpTestUser,
  startPostgresTestHarness,
  TEST_ORIGIN,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

describe('RSVP, lineups, auto-discipline suspensions, tactile signatures PDF & editorial Live Ticker', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;

  beforeAll(async () => {
    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: true,
    });
  });

  afterAll(async () => {
    await app?.close();
    await harness?.stop();
  });

  it('enforces RSVP, auto-suspends on red card, blocks HTTP 409 on next lineup, embeds PNG signatures in PDF and scopes commentator uploads', async () => {
    const organizer = await signUpTestUser(app, {
      name: 'Fed Organizer',
      email: `p6-org-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: 'Federal Cup Org',
      slug: `fed-cup-${randomUUID().slice(0, 8)}`,
    });

    // Double round-robin so teams play 2 matches (Match 1 triggers red card -> Match 2 blocks lineup & serves suspension)
    const tourId = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: 'Federal 5v5 League',
          slug: `fed-5v5-${randomUUID().slice(0, 8)}`,
          sportCategory: 'FOOTBALL',
          sportVariant: 'football_5v5',
          format: 'LEAGUE',
          isDoubleRoundRobin: true,
        })
        .expect(201)
    ).body.id as string;

    const teamA = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tourId}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'FC Belleville', shortName: 'BEL' })
        .expect(201)
    ).body as { id: string };

    const teamB = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tourId}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'AS Oberkampf', shortName: 'OBE' })
        .expect(201)
    ).body as { id: string };

    // Add a player linked to a real player account
    const playerUser = await signUpTestUser(app, {
      name: 'Karim Player',
      email: `p6-player-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const db = app.get<Database>(DRIZZLE_DB);
    await db.insert(member).values({
      id: `mem_${randomUUID().slice(0, 12)}`,
      organizationId: org.organizationId,
      userId: playerUser.userId,
      role: 'player',
    });
    const playerSetActive = await request(app.getHttpServer())
      .post('/api/auth/organization/set-active')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', playerUser.cookie)
      .send({ organizationId: org.organizationId })
      .expect(200);
    const pCookies = playerSetActive.headers['set-cookie'];
    const playerCookie = Array.isArray(pCookies)
      ? pCookies.map((c) => c.split(';')[0]).join('; ')
      : playerUser.cookie;

    const karim = (
      await request(app.getHttpServer())
        .post(`/api/teams/${teamA.id}/players`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          displayName: 'Karim Benali',
          jerseyNumber: 10,
          userId: playerUser.userId,
        })
        .expect(201)
    ).body as { id: string };

    const sched = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tourId}/generate-schedule`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ replaceScheduled: false })
        .expect(200)
    ).body as {
      matches: Array<{ id: string; homeTeamId: string; awayTeamId: string }>;
    };
    expect(sched.matches).toHaveLength(2);
    const [match1, match2] = sched.matches as [
      { id: string; homeTeamId: string; awayTeamId: string },
      { id: string; homeTeamId: string; awayTeamId: string },
    ];

    // 1. Player confirms RSVP for Match 1
    const rsvpRes = await request(app.getHttpServer())
      .put(`/api/matches/${match1.id}/rsvp`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', playerCookie)
      .send({ status: 'CONFIRMED', note: 'Ready!' })
      .expect(200);
    expect((rsvpRes.body as { status: string }).status).toBe('CONFIRMED');

    // 2. Organizer saves lineup for Match 1 (player is AVAILABLE)
    await request(app.getHttpServer())
      .put(`/api/matches/${match1.id}/lineup`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        teamId: teamA.id,
        entries: [{ playerId: karim.id, role: 'STARTER' }],
      })
      .expect(200);

    // 3. Play Match 1: direct RED_CARD on Karim, then finish
    await request(app.getHttpServer())
      .post(`/api/matches/${match1.id}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/matches/${match1.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'RED_CARD',
        teamId: teamA.id,
        playerId: karim.id,
        minute: 12,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/matches/${match1.id}/finish`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({})
      .expect(200);

    // 4. Wait for pg-boss EvaluateDisciplineWorker to auto-suspend Karim (or verify idempotency)
    await expect
      .poll(
        async () => {
          const res = await request(app.getHttpServer()).get(
            `/api/tournaments/${tourId}/suspensions`,
          );
          const list = res.body as Array<{ playerId: string; active: boolean }>;
          return list.some((s) => s.playerId === karim.id && s.active);
        },
        { timeout: 10_000, interval: 400 },
      )
      .toBe(true);

    // Calling manual evaluate-discipline must be strictly idempotent
    const reEval = (
      await request(app.getHttpServer())
        .post(`/api/matches/${match1.id}/evaluate-discipline`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .expect(201)
    ).body as { alreadyEvaluated: boolean; createdSuspensions: number };
    expect(reEval.alreadyEvaluated).toBe(true);
    expect(reEval.createdSuspensions).toBe(0);

    // 5. Player CANNOT clear their own SUSPENDED status (HTTP 403)
    await request(app.getHttpServer())
      .patch(`/api/players/${karim.id}/availability`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', playerCookie)
      .send({ status: 'AVAILABLE' })
      .expect(403);

    // 6. Selecting SUSPENDED player on Match 2 lineup MUST fail with HTTP 409 Conflict
    await request(app.getHttpServer())
      .put(`/api/matches/${match2.id}/lineup`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        teamId: teamA.id,
        entries: [{ playerId: karim.id, role: 'STARTER' }],
      })
      .expect(409);

    // Absences endpoint must list Karim as SUSPENDED on Match 2
    const absencesRes = (
      await request(app.getHttpServer())
        .get(`/api/matches/${match2.id}/absences`)
        .expect(200)
    ).body as {
      homeAbsences: Array<{ playerId: string; status: string }>;
      awayAbsences: Array<{ playerId: string; status: string }>;
    };
    const allAbsences = [
      ...absencesRes.homeAbsences,
      ...absencesRes.awayAbsences,
    ];
    expect(
      allAbsences.some(
        (a) => a.playerId === karim.id && a.status === 'SUSPENDED',
      ),
    ).toBe(true);

    // 7. Record 3 tactile PNG signatures on Match 1 and generate real FR PDF
    for (const signerRole of ['REFEREE', 'HOME_CAPTAIN', 'AWAY_CAPTAIN']) {
      const sigRes = await request(app.getHttpServer())
        .post(`/api/matches/${match1.id}/signatures`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          signerRole,
          signerName: `Signer ${signerRole}`,
          signatureDataUrl: `data:image/png;base64,${VALID_PNG_BASE64}`,
        })
        .expect(201);
      expect((sigRes.body as { scoreSha256: string }).scoreSha256).toMatch(
        /^[0-9a-f]{64}$/,
      );
    }

    const pdfJob = (
      await request(app.getHttpServer())
        .post(`/api/documents/matches/${match1.id}/sheet`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ locale: 'fr' })
        .expect(202)
    ).body as { id: string };

    await expect
      .poll(
        async () => {
          const doc = await request(app.getHttpServer())
            .get(`/api/documents/${pdfJob.id}`)
            .set('Origin', TEST_ORIGIN)
            .set('Cookie', org.cookie);
          return (doc.body as { status: string }).status;
        },
        { timeout: 15_000, interval: 500 },
      )
      .toBe('READY');

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/documents/${pdfJob.id}/download`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const pdfBuf = pdfRes.body as Buffer;
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBuf.byteLength).toBeGreaterThan(2000);

    // 8. Finish Match 2 -> Karim's 1-match suspension automatically resolves back to AVAILABLE
    await request(app.getHttpServer())
      .post(`/api/matches/${match2.id}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/matches/${match2.id}/finish`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({})
      .expect(200);

    await expect
      .poll(
        async () => {
          const res = await request(app.getHttpServer()).get(
            `/api/tournaments/${tourId}/suspensions`,
          );
          const list = res.body as Array<{ playerId: string; active: boolean }>;
          const karimSusp = list.find((s) => s.playerId === karim.id);
          return Boolean(karimSusp && !karimSusp.active);
        },
        { timeout: 10_000, interval: 400 },
      )
      .toBe(true);

    // 9. Commentator can upload MATCH_PHOTO + post commentary, but CANNOT upload ORG_LOGO (403)
    const mediaUser = await signUpTestUser(app, {
      name: 'Live Reporter',
      email: `p6-media-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    await db.insert(member).values({
      id: `mem_${randomUUID().slice(0, 12)}`,
      organizationId: org.organizationId,
      userId: mediaUser.userId,
      role: 'commentator',
    });
    const mediaSetActive = await request(app.getHttpServer())
      .post('/api/auth/organization/set-active')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', mediaUser.cookie)
      .send({ organizationId: org.organizationId })
      .expect(200);
    const mCookies = mediaSetActive.headers['set-cookie'];
    const mediaCookie = Array.isArray(mCookies)
      ? mCookies.map((c) => c.split(';')[0]).join('; ')
      : mediaUser.cookie;

    await request(app.getHttpServer())
      .post('/api/media/upload')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', mediaCookie)
      .send({
        fileName: 'forbidden-logo.png',
        mimeType: 'image/png',
        purpose: 'ORG_LOGO',
        dataBase64: VALID_PNG_BASE64,
      })
      .expect(403);

    const photoAsset = (
      await request(app.getHttpServer())
        .post('/api/media/upload')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', mediaCookie)
        .send({
          fileName: 'action.png',
          mimeType: 'image/png',
          purpose: 'MATCH_PHOTO',
          dataBase64: VALID_PNG_BASE64,
        })
        .expect(201)
    ).body as { id: string; url: string };

    const commentaryRes = (
      await request(app.getHttpServer())
        .post(`/api/matches/${match1.id}/commentary`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', mediaCookie)
        .send({
          kind: 'PHOTO',
          content: 'Quelle ambiance au coup de sifflet final !',
          minute: 30,
          mediaAssetId: photoAsset.id,
        })
        .expect(201)
    ).body as { id: string; photoUrl: string };
    expect(commentaryRes.photoUrl).toBe(photoAsset.url);

    const feedRes = (
      await request(app.getHttpServer())
        .get(`/api/matches/${match1.id}/commentary`)
        .expect(200)
    ).body as Array<{ id: string }>;
    expect(feedRes.some((c) => c.id === commentaryRes.id)).toBe(true);
    expect(teamB.id).not.toBe(teamA.id);
  });
});
