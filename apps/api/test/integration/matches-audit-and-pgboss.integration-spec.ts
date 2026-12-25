import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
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

describe('Matches lifecycle, derived scores, knockout promotion, audit_logs & pg-boss', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;
  let revalidateServer: Server;
  const receivedRevalidations: Array<{ secret: string | undefined; tags: string[] }> = [];

  beforeAll(async () => {
    revalidateServer = createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/internal/revalidate') {
        let raw = '';
        req.on('data', (chunk: Buffer) => {
          raw += chunk.toString('utf8');
        });
        req.on('end', () => {
          const parsed = JSON.parse(raw) as { tags: string[] };
          receivedRevalidations.push({
            secret: req.headers['x-revalidate-secret'] as string | undefined,
            tags: parsed.tags,
          });
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ revalidated: true, tags: parsed.tags }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => revalidateServer.listen(0, '127.0.0.1', resolve));
    const addr = revalidateServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: true,
      webAppUrl: `http://127.0.0.1:${port}`,
      revalidateSecret: 'test-matches-revalidate-secret',
    });
  });

  afterAll(async () => {
    await app?.close();
    await harness?.stop();
    await new Promise<void>((resolve) => revalidateServer?.close(() => resolve()));
  });

  it('runs a full knockout match lifecycle with idempotent events, winner promotion, ELO, dispute and audit_logs', async () => {
    const organizer = await signUpTestUser(app, {
      name: 'Org Boss',
      email: `org-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: 'Knockout League',
      slug: `ko-league-${randomUUID().slice(0, 8)}`,
    });

    // 1. Create KNOCKOUT tournament
    const tournamentRes = await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        name: 'Autumn Knockout',
        slug: `autumn-ko-${randomUUID().slice(0, 8)}`,
        format: 'KNOCKOUT',
      })
      .expect(201);

    const tournamentId = (tournamentRes.body as { id: string }).id;

    // 2. Register 5 teams (seeds 1..5 -> 1 match in round 1, 3 BYEs promoted to round 2)
    for (let i = 1; i <= 5; i++) {
      await request(app.getHttpServer())
        .post(`/api/tournaments/${tournamentId}/teams`)
        .set('Origin', TEST_ORIGIN)
        .set('Cookie', org.cookie)
        .send({ name: `Seed ${i}`, seed: i })
        .expect(201);
    }

    // 3. Generate knockout bracket
    const schedRes = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/generate-schedule`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ replaceScheduled: false })
      .expect(200);

    const scheduleBody = schedRes.body as {
      matchesCreated: number;
      matches: Array<{
        id: string;
        round: number;
        homeTeamId: string | null;
        awayTeamId: string | null;
        nextMatchId: string | null;
        nextMatchSlot: 'HOME' | 'AWAY' | null;
      }>;
    };
    expect(scheduleBody.matchesCreated).toBe(4);

    const round1Match = scheduleBody.matches.find((m) => m.round === 1)!;
    expect(round1Match.homeTeamId).toBeTruthy();
    expect(round1Match.awayTeamId).toBeTruthy();
    expect(round1Match.nextMatchId).toBeTruthy();

    // 4. Start match
    await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    // 5. Record GOAL for home team + replay same clientEventId (must deduplicate!)
    const goal1ClientId = randomUUID();
    const ev1 = await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: goal1ClientId,
        type: 'GOAL',
        teamId: round1Match.homeTeamId,
        minute: 12,
      })
      .expect(201);

    expect(ev1.body).toMatchObject({
      deduplicated: false,
      match: { homeScore: 1, awayScore: 0 },
    });

    const ev1Replay = await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: goal1ClientId,
        type: 'GOAL',
        teamId: round1Match.homeTeamId,
        minute: 12,
      })
      .expect(201);

    expect(ev1Replay.body).toMatchObject({
      deduplicated: true,
      match: { homeScore: 1, awayScore: 0 },
    });

    // 6. Record OWN_GOAL by home team (credits away) + PENALTY_SCORED for home -> 2-1
    const ownGoalRes = await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'OWN_GOAL',
        teamId: round1Match.homeTeamId,
        minute: 30,
      })
      .expect(201);
    expect(ownGoalRes.body).toMatchObject({
      match: { homeScore: 1, awayScore: 1 },
    });

    const penRes = await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'PENALTY_SCORED',
        teamId: round1Match.homeTeamId,
        minute: 75,
      })
      .expect(201);
    expect(penRes.body).toMatchObject({
      match: { homeScore: 2, awayScore: 1 },
    });

    // 7. Finish match -> auto-promotes homeTeamId into nextMatchId + updates ELO
    const finishRes = await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/finish`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({})
      .expect(200);

    expect(finishRes.body).toMatchObject({
      match: {
        status: 'FINISHED',
        homeScore: 2,
        awayScore: 1,
        winnerTeamId: round1Match.homeTeamId,
      },
      promotedToMatchId: round1Match.nextMatchId,
      homeEloDelta: 16,
      awayEloDelta: -16,
    });

    // Verify bracket endpoint reflects promoted winner in Round 2
    const bracketRes = await request(app.getHttpServer())
      .get(`/api/tournaments/${tournamentId}/bracket`)
      .expect(200);

    const rounds = (bracketRes.body as {
      rounds: Array<{
        round: number;
        matches: Array<{
          id: string;
          homeTeam: { id: string } | null;
          awayTeam: { id: string } | null;
        }>;
      }>;
    }).rounds;
    const round2Parent = rounds
      .find((r) => r.round === 2)!
      .matches.find((m) => m.id === round1Match.nextMatchId)!;

    const promotedSlotTeamId =
      round1Match.nextMatchSlot === 'HOME'
        ? round2Parent.homeTeam?.id
        : round2Parent.awayTeam?.id;
    expect(promotedSlotTeamId).toBe(round1Match.homeTeamId);

    // 8. Dispute match + post-closure correction + verify immutable audit_logs
    await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/dispute`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ reason: 'Goal at minute 75 challenged by away captain' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/matches/${round1Match.id}/correct`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        homeScore: 3,
        awayScore: 1,
        status: 'FINISHED',
        reason: 'Video review confirmed extra goal before whistle',
      })
      .expect(200);

    const auditRes = await request(app.getHttpServer())
      .get(`/api/matches/${round1Match.id}/audit-logs`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    const logs = auditRes.body as Array<{
      action: string;
      reason: string;
      beforeState: Record<string, unknown>;
      afterState: Record<string, unknown>;
    }>;

    const manualLogs = logs.filter(
      (entry) => entry.action !== 'DISCIPLINE_EVALUATED',
    );
    expect(manualLogs).toHaveLength(2);
    expect(manualLogs[0]!.action).toBe('MATCH_POST_CLOSURE_CORRECTION');
    expect(manualLogs[0]!.beforeState).toMatchObject({ status: 'DISPUTED', homeScore: 2 });
    expect(manualLogs[0]!.afterState).toMatchObject({ status: 'FINISHED', homeScore: 3 });
    expect(manualLogs[1]!.action).toBe('MATCH_DISPUTED');

    // 9. Verify real pg-boss v12 RevalidateWorker processed web.revalidate-cache on schema pgboss
    const deadline = Date.now() + 10_000;
    while (receivedRevalidations.length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }

    expect(receivedRevalidations.length).toBeGreaterThanOrEqual(1);
    expect(receivedRevalidations[0]?.secret).toBe(
      'test-matches-revalidate-secret',
    );
    expect(receivedRevalidations[0]?.tags).toContain(
      `tournament-id:${tournamentId}`,
    );
  });
});
