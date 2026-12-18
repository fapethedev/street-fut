import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RealtimeService } from '../../src/modules/realtime/realtime.service.js';
import {
  createAndActivateOrganization,
  createIntegrationApp,
  signUpTestUser,
  startPostgresTestHarness,
  TEST_ORIGIN,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

describe('Realtime SSE backed by PostgreSQL LISTEN/NOTIFY', () => {
  let harness: PostgresTestHarness;
  let app: NestExpressApplication;
  let baseUrl: string;

  beforeAll(async () => {
    harness = await startPostgresTestHarness();
    app = await createIntegrationApp(harness.connectionUri, {
      pgBossEnabled: false,
      realtimeEnabled: true,
    });
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    baseUrl = url.replace('[::1]', '127.0.0.1');
  });

  afterAll(async () => {
    await app?.close();
    await harness?.stop();
  });

  it('delivers live match events over SSE via real PostgreSQL pg_notify and shuts down cleanly', async () => {
    const realtime = app.get(RealtimeService);
    expect(realtime.isListening()).toBe(true);

    const organizer = await signUpTestUser(app, {
      name: 'Live Organizer',
      email: `live-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const org = await createAndActivateOrganization(app, organizer.cookie, {
      name: 'Live League',
      slug: `live-league-${randomUUID().slice(0, 8)}`,
    });

    const tourRes = await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        name: 'Realtime Cup',
        slug: `realtime-cup-${randomUUID().slice(0, 8)}`,
        format: 'LEAGUE',
      })
      .expect(201);
    const tournamentId = (tourRes.body as { id: string }).id;

    const teamARes = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'FC Live Home', shortName: 'HOM' })
      .expect(201);
    const teamAId = (teamARes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ name: 'FC Live Away', shortName: 'AWY' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/teams/${teamAId}/players`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        displayName: 'Karim Striker',
        jerseyNumber: 9,
      })
      .expect(201);

    const schedRes = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/generate-schedule`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({ replaceScheduled: false })
      .expect(200);
    const matchId = (
      schedRes.body as { matches: Array<{ id: string }> }
    ).matches[0]!.id;

    // Verify enriched match detail returns team rosters in 1 request
    const detailRes = await request(app.getHttpServer())
      .get(`/api/matches/${matchId}`)
      .expect(200);
    expect(detailRes.body).toMatchObject({
      tournamentName: 'Realtime Cup',
      homeTeam: expect.objectContaining({ name: expect.any(String) }),
      awayTeam: expect.objectContaining({ name: expect.any(String) }),
    });

    // Open a real SSE stream
    const abortController = new AbortController();
    const sseResponse = await fetch(`${baseUrl}/api/realtime/matches/${matchId}`, {
      signal: abortController.signal,
      headers: { accept: 'text/event-stream' },
    });
    expect(sseResponse.status).toBe(200);
    expect(sseResponse.headers.get('content-type')).toContain(
      'text/event-stream',
    );

    const reader = sseResponse.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const waitForSubstring = async (needle: string, timeoutMs = 8_000) => {
      const deadline = Date.now() + timeoutMs;
      while (!buffer.includes(needle) && Date.now() < deadline) {
        const chunk = await Promise.race([
          reader.read(),
          new Promise<{ done: true; value: undefined }>((resolve) =>
            setTimeout(() => resolve({ done: true, value: undefined }), 500),
          ),
        ]);
        if (chunk.value) {
          buffer += decoder.decode(chunk.value, { stream: true });
        }
      }
      expect(buffer).toContain(needle);
    };

    // Wait for initial connected event
    await waitForSubstring('event: connected');

    // Start match and record a GOAL -> must stream live via PostgreSQL LISTEN/NOTIFY
    await request(app.getHttpServer())
      .post(`/api/matches/${matchId}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .expect(200);

    await waitForSubstring('event: match.started');

    const detailAfterStart = await request(app.getHttpServer())
      .get(`/api/matches/${matchId}`)
      .expect(200);
    const homeTeamId = (detailAfterStart.body as { homeTeamId: string })
      .homeTeamId;

    await request(app.getHttpServer())
      .post(`/api/matches/${matchId}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', org.cookie)
      .send({
        clientEventId: randomUUID(),
        type: 'GOAL',
        teamId: homeTeamId,
        minute: 18,
      })
      .expect(201);

    await waitForSubstring('event: match.event_recorded');
    expect(buffer).toContain('"homeScore":1');

    abortController.abort();
    await reader.cancel().catch(() => undefined);
  });
});
