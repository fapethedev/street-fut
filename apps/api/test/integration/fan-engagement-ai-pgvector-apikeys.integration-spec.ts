import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createAndActivateOrganization,
  createIntegrationApp,
  signUpTestUser,
  startPostgresTestHarness,
  TEST_ORIGIN,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

describe('Fan Engagement (Pick’em & MVP), AI Recaps, NL Analytics (real[] 384-dim) & Better Auth API Keys', () => {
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

  it('scores Pick’em predictions with Window Functions, enforces MVP voting window, runs pg-boss AI recap & cosine analytics, and scopes Better Auth API keys', async () => {
    const suffix = randomUUID().slice(0, 8);
    const organizer = await signUpTestUser(app, {
      name: 'Orga P8',
      email: `p8-org-${suffix}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: `League P8 ${suffix}`,
      slug: `league-p8-${suffix}`,
    });

    const commentator = await signUpTestUser(app, {
      name: 'Commentator P8',
      email: `p8-com-${suffix}@street-fut.local`,
    });
    await request(app.getHttpServer())
      .post('/api/auth/organization/invite-member')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        email: commentator.email,
        role: 'commentator',
        organizationId: org.organizationId,
      })
      .expect(200);

    const invRow = await harness.pool.query<{ id: string }>(
      `SELECT id FROM invitation WHERE email = $1 LIMIT 1`,
      [commentator.email],
    );
    await request(app.getHttpServer())
      .post('/api/auth/organization/accept-invitation')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', commentator.cookie)
      .send({ invitationId: invRow.rows[0]!.id })
      .expect(200);
    const comAuth = await request(app.getHttpServer())
      .post('/api/auth/organization/set-active')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', commentator.cookie)
      .send({ organizationId: org.organizationId })
      .expect(200);
    const setCookies = comAuth.headers['set-cookie'];
    const comCookie = Array.isArray(setCookies)
      ? setCookies.map((c) => c.split(';')[0]).join('; ')
      : commentator.cookie;

    // 1. Create tournament, 2 teams, player, schedule
    const tour = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: `Coupe IA ${suffix}`,
          slug: `coupe-ia-${suffix}`,
          sportCategory: 'FOOTBALL',
          sportVariant: 'football_5v5',
          format: 'LEAGUE',
        })
        .expect(201)
    ).body as { id: string; slug: string };

    const teamA = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tour.id}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'Olympique Nord', shortName: 'OLN' })
        .expect(201)
    ).body as { id: string };

    const teamB = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tour.id}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'Racing Sud', shortName: 'RCS' })
        .expect(201)
    ).body as { id: string };

    const playerA = (
      await request(app.getHttpServer())
        .post(`/api/teams/${teamA.id}/players`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ displayName: 'Nadia Benali', jerseyNumber: 10 })
        .expect(201)
    ).body as { id: string };

    const sched = (
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tour.id}/generate-schedule`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ replaceScheduled: false })
        .expect(200)
    ).body as { matches: Array<{ id: string; homeTeamId: string }> };

    const match = sched.matches[0]!;
    const scoringTeamId = match.homeTeamId === teamA.id ? teamA.id : teamB.id;
    const isTeamAHome = match.homeTeamId === teamA.id;
    const predictedHome = isTeamAHome ? 2 : 0;
    const predictedAway = isTeamAHome ? 0 : 2;

    // 2. Pick'em predictions while SCHEDULED (organizer predicts exact 2-0, commentator predicts outcome 1-0)
    await request(app.getHttpServer())
      .put(`/api/matches/${match.id}/prediction`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        predictedHomeScore: predictedHome,
        predictedAwayScore: predictedAway,
      })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/matches/${match.id}/prediction`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', comCookie)
      .send({
        predictedHomeScore: isTeamAHome ? 1 : 0,
        predictedAwayScore: isTeamAHome ? 0 : 1,
      })
      .expect(200);

    // MVP voting must be rejected before window opens
    await request(app.getHttpServer())
      .post(`/api/matches/${match.id}/mvp-vote`)
      .set('Origin', TEST_ORIGIN)
      .send({ playerId: playerA.id, voterFingerprint: 'fp-early-voter' })
      .expect(409);

    // 3. Start match -> Pick'em prediction locked (409)
    await request(app.getHttpServer())
      .post(`/api/matches/${match.id}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/matches/${match.id}/prediction`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ predictedHomeScore: 5, predictedAwayScore: 5 })
      .expect(409);

    // Record goals for team A (including late 80' goal!)
    if (!isTeamAHome) {
      // Ensure scoringTeamId is team A so playerA belongs to it
      await request(app.getHttpServer())
        .post(`/api/matches/${match.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          teamId: teamA.id,
          playerId: playerA.id,
          type: 'GOAL',
          minute: 22,
          clientEventId: randomUUID(),
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/matches/${match.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          teamId: teamA.id,
          playerId: playerA.id,
          type: 'GOAL',
          minute: 80,
          clientEventId: randomUUID(),
        })
        .expect(201);
    } else {
      await request(app.getHttpServer())
        .post(`/api/matches/${match.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          teamId: scoringTeamId,
          playerId: playerA.id,
          type: 'GOAL',
          minute: 22,
          clientEventId: randomUUID(),
        })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/matches/${match.id}/events`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          teamId: scoringTeamId,
          playerId: playerA.id,
          type: 'GOAL',
          minute: 80,
          clientEventId: randomUUID(),
        })
        .expect(201);
    }

    // 4. Finish match -> triggers Pick'em auto-scoring & pg-boss AI recap job
    await request(app.getHttpServer())
      .post(`/api/matches/${match.id}/finish`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({})
      .expect(200);

    // Pick'em leaderboard via Window Functions
    const boardRes = (
      await request(app.getHttpServer())
        .get(`/api/tournaments/${tour.id}/pickem-leaderboard`)
        .expect(200)
    ).body as {
      leaderboard: Array<{
        userId: string;
        totalPoints: number;
        exactHits: number;
        outcomeHits: number;
        rank: number;
      }>;
    };
    expect(boardRes.leaderboard.length).toBe(2);
    expect(boardRes.leaderboard[0]!.totalPoints).toBe(3);
    expect(boardRes.leaderboard[0]!.exactHits).toBe(1);
    expect(boardRes.leaderboard[0]!.rank).toBe(1);
    expect(boardRes.leaderboard[1]!.totalPoints).toBe(1);
    expect(boardRes.leaderboard[1]!.outcomeHits).toBe(1);

    // 5. MVP vote allowed inside 15-min post-finish window, duplicate rejected with 409
    await request(app.getHttpServer())
      .post(`/api/matches/${match.id}/mvp-vote`)
      .send({ playerId: playerA.id, voterFingerprint: 'fp-spectator-1' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/matches/${match.id}/mvp-vote`)
      .send({ playerId: playerA.id, voterFingerprint: 'fp-spectator-1' })
      .expect(409);

    const mvpRes = (
      await request(app.getHttpServer())
        .get(`/api/matches/${match.id}/mvp-results`)
        .expect(200)
    ).body as { totalVotes: number; votingOpen: boolean };
    expect(mvpRes.totalVotes).toBe(1);
    expect(mvpRes.votingOpen).toBe(true);

    // 6. Wait for pg-boss worker to produce FR & EN recaps and 384-dim embeddings
    let recapFr: { headline: string; summary: string } | null = null;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const r = await request(app.getHttpServer())
        .get(`/api/matches/${match.id}/recap?locale=fr`)
        .set('Accept-Language', 'fr');
      if (r.status === 200 && r.body && r.body.headline) {
        recapFr = r.body as { headline: string; summary: string };
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    expect(recapFr).not.toBeNull();

    const recapEn = (
      await request(app.getHttpServer())
        .get(`/api/matches/${match.id}/recap?locale=en`)
        .set('Accept-Language', 'en')
        .expect(200)
    ).body as { headline: string };
    expect(recapEn.headline).toBeTruthy();

    const embCheck = await harness.pool.query<{ dims: number }>(
      `SELECT cardinality(embedding) AS dims FROM analytics_embeddings WHERE match_id = $1`,
      [match.id],
    );
    expect(embCheck.rows.length).toBeGreaterThanOrEqual(2);
    expect(embCheck.rows[0]!.dims).toBe(384);

    // CHECK constraint rejects non-384 vector
    await expect(
      harness.pool.query(
        `INSERT INTO analytics_embeddings (organization_id, source_type, source_id, locale, content_text, embedding)
         VALUES ($1, 'MATCH_RECAP', $2, 'fr', 'bad dim', ARRAY[0.1, 0.2]::real[])`,
        [org.organizationId, randomUUID()],
      ),
    ).rejects.toThrow();

    // 7. Natural-language analytics (safe SQL template + real[] cosine similarity)
    const lateGoals = (
      await request(app.getHttpServer())
        .post('/api/analytics/ask')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          question:
            'Quelle équipe encaisse le plus de buts après la 75e minute ?',
          tournamentId: tour.id,
          locale: 'fr',
        })
        .expect(201)
    ).body as { intent: string; rows: Array<Record<string, unknown>> };
    expect(lateGoals.intent).toBe('GOALS_CONCEDED_AFTER_MINUTE');
    expect(lateGoals.rows.length).toBeGreaterThanOrEqual(1);

    const semanticRes = (
      await request(app.getHttpServer())
        .post('/api/analytics/ask')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          question: 'Nadia Benali olympique match score final',
          tournamentId: tour.id,
          locale: 'fr',
        })
        .expect(201)
    ).body as { intent: string; citations: Array<{ similarity: number }> };
    expect(semanticRes.intent).toBe('SEMANTIC_RECAP_SEARCH');
    expect(semanticRes.citations.length).toBeGreaterThanOrEqual(1);

    // 8. Better Auth @better-auth/api-key scoping & revocation
    // Commentator cannot request organizer scope
    await request(app.getHttpServer())
      .post('/api/api-keys')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', comCookie)
      .send({ name: 'Escalation attempt', scope: 'organizer' })
      .expect(403);

    const comKey = (
      await request(app.getHttpServer())
        .post('/api/api-keys')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', comCookie)
        .send({ name: 'Commentator MCP', scope: 'read', expiresInDays: 30 })
        .expect(201)
    ).body as { id: string; key: string; scope: string };
    expect(comKey.key.startsWith('sfk_')).toBe(true);
    expect(comKey.scope).toBe('read');

    const orgKey = (
      await request(app.getHttpServer())
        .post('/api/api-keys')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: 'Organizer MCP', scope: 'organizer', expiresInDays: 30 })
        .expect(201)
    ).body as { id: string; key: string; scope: string };

    // Verify endpoint returns effective scope
    const verifyCom = (
      await request(app.getHttpServer())
        .post('/api/auth-context/verify-api-key')
        .send({ apiKey: comKey.key })
        .expect(200)
    ).body as { valid: boolean; scope: string; organizationId: string };
    expect(verifyCom.valid).toBe(true);
    expect(verifyCom.scope).toBe('read');
    expect(verifyCom.organizationId).toBe(org.organizationId);

    // Commentator read key can query analytics
    await request(app.getHttpServer())
      .post('/api/analytics/ask')
      .set('x-api-key', comKey.key)
      .send({
        question: 'Top scorers in the tournament',
        tournamentId: tour.id,
        locale: 'en',
      })
      .expect(201);

    // Create a second fresh tournament to test generate-schedule write scope
    const tour2 = (
      await request(app.getHttpServer())
        .post('/api/tournaments')
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({
          name: `Fresh Tour ${suffix}`,
          slug: `fresh-tour-${suffix}`,
          sportCategory: 'FOOTBALL',
          sportVariant: 'football_5v5',
          format: 'LEAGUE',
        })
        .expect(201)
    ).body as { id: string };
    await request(app.getHttpServer())
      .post(`/api/tournaments/${tour2.id}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'Team X', shortName: 'TMX' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/tournaments/${tour2.id}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'Team Y', shortName: 'TMY' })
      .expect(201);

    // Read key blocked with 403 on write endpoint
    await request(app.getHttpServer())
      .post(`/api/tournaments/${tour2.id}/generate-schedule`)
      .set('x-api-key', comKey.key)
      .send({ replaceScheduled: false })
      .expect(403);

    // Organizer key allowed (200)
    await request(app.getHttpServer())
      .post(`/api/tournaments/${tour2.id}/generate-schedule`)
      .set('x-api-key', orgKey.key)
      .send({ replaceScheduled: false })
      .expect(200);

    // Revoke commentator key -> invalid immediately
    await request(app.getHttpServer())
      .delete(`/api/api-keys/${comKey.id}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', comCookie)
      .expect(200);

    const verifyRevoked = (
      await request(app.getHttpServer())
        .post('/api/auth-context/verify-api-key')
        .send({ apiKey: comKey.key })
        .expect(200)
    ).body as { valid: boolean };
    expect(verifyRevoked.valid).toBe(false);
  });
});
