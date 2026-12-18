import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { member, user } from '../../src/database/schema/index.js';
import {
  createAndActivateOrganization,
  createIntegrationApp,
  setActiveOrganization,
  signUpTestUser,
  startPostgresTestHarness,
  TEST_ORIGIN,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

describe('Better Auth RBAC (@AllowAnonymous, @Roles, @OrgRoles & tenant isolation)', () => {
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

  it('enforces platform admin vs organization roles (organizer, referee, captain) and cross-org isolation', async () => {
    // Anonymous access check
    await request(app.getHttpServer()).get('/api/tournaments').expect(200);
    await request(app.getHttpServer()).get('/api/auth-context/me').expect(401);
    await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .send({ name: 'Anon Cup', slug: 'anon-cup' })
      .expect(401);

    // Sign up 4 users: OrgA Organizer, OrgA Referee, OrgA Captain, OrgB Organizer
    const orgAOwner = await signUpTestUser(app, {
      name: 'OrgA Organizer',
      email: `orga-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const refUser = await signUpTestUser(app, {
      name: 'OrgA Referee',
      email: `refa-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const captainUser = await signUpTestUser(app, {
      name: 'OrgA Captain',
      email: `capa-${randomUUID().slice(0, 8)}@street-fut.local`,
    });
    const orgBOwner = await signUpTestUser(app, {
      name: 'OrgB Organizer',
      email: `orgb-${randomUUID().slice(0, 8)}@street-fut.local`,
    });

    const orgA = await createAndActivateOrganization(app, orgAOwner.cookie, {
      name: 'League A',
      slug: `league-a-${randomUUID().slice(0, 8)}`,
    });
    const orgB = await createAndActivateOrganization(app, orgBOwner.cookie, {
      name: 'League B',
      slug: `league-b-${randomUUID().slice(0, 8)}`,
    });

    // Attach referee and captain to Org A and activate Org A in their sessions
    await harness.db.insert(member).values([
      {
        id: `mem_${randomUUID()}`,
        organizationId: orgA.organizationId,
        userId: refUser.userId,
        role: 'referee',
      },
      {
        id: `mem_${randomUUID()}`,
        organizationId: orgA.organizationId,
        userId: captainUser.userId,
        role: 'captain',
      },
    ]);

    const refCookie = await setActiveOrganization(
      app,
      refUser.cookie,
      orgA.organizationId,
    );
    const captainCookie = await setActiveOrganization(
      app,
      captainUser.cookie,
      orgA.organizationId,
    );

    // 1. Platform @Roles(['admin']) rejects regular organizer (403)
    await request(app.getHttpServer())
      .get('/api/auth-context/admin-check')
      .set('Cookie', orgA.cookie)
      .expect(403);

    // Promote orgAOwner to platform admin and verify 200
    await harness.db
      .update(user)
      .set({ role: 'admin' })
      .where(eq(user.id, orgAOwner.userId));

    await request(app.getHttpServer())
      .get('/api/auth-context/admin-check')
      .set('Cookie', orgA.cookie)
      .expect(200);

    // 2. @OrgRoles(['organizer']) rejects referee & captain on tournament creation (403)
    await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', refCookie)
      .send({ name: 'Ref Cup', slug: 'ref-cup' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', captainCookie)
      .send({ name: 'Cap Cup', slug: 'cap-cup' })
      .expect(403);

    // Organizer creates tournament + 2 teams (team1 assigned to captainUser, team2 unassigned)
    const tournamentRes = await request(app.getHttpServer())
      .post('/api/tournaments')
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', orgA.cookie)
      .send({
        name: 'RBAC League',
        slug: `rbac-league-${randomUUID().slice(0, 8)}`,
        format: 'LEAGUE',
      })
      .expect(201);
    const tournamentId = (tournamentRes.body as { id: string }).id;

    const team1Res = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', orgA.cookie)
      .send({ name: 'Captain Team', captainUserId: captainUser.userId })
      .expect(201);
    const team1Id = (team1Res.body as { id: string }).id;

    const team2Res = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/teams`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', orgA.cookie)
      .send({ name: 'Other Team' })
      .expect(201);
    const team2Id = (team2Res.body as { id: string }).id;

    // 3. Captain can add player to OWN team (201) but is FORBIDDEN on other team (403)
    await request(app.getHttpServer())
      .post(`/api/teams/${team1Id}/players`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', captainCookie)
      .send({ displayName: 'Own Player', jerseyNumber: 7 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/teams/${team2Id}/players`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', captainCookie)
      .send({ displayName: 'Forbidden Player', jerseyNumber: 8 })
      .expect(403);

    // 4. Cross-organization isolation: Org B organizer gets 404 on Org A tournament mutation
    await request(app.getHttpServer())
      .patch(`/api/tournaments/${tournamentId}`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', orgB.cookie)
      .send({ name: 'Hijacked Name' })
      .expect(404);

    // 5. Referee can start and officiate assigned match
    const scheduleRes = await request(app.getHttpServer())
      .post(`/api/tournaments/${tournamentId}/generate-schedule`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', orgA.cookie)
      .send({ replaceScheduled: false })
      .expect(200);
    const matchId = (scheduleRes.body as { matches: Array<{ id: string }> })
      .matches[0]!.id;

    await request(app.getHttpServer())
      .patch(`/api/matches/${matchId}/assign-referee`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', orgA.cookie)
      .send({ refereeUserId: refUser.userId })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/matches/${matchId}/start`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', refCookie)
      .expect(200);

    // Captain cannot record match events (403)
    await request(app.getHttpServer())
      .post(`/api/matches/${matchId}/events`)
      .set('Origin', TEST_ORIGIN)
      .set('Cookie', captainCookie)
      .send({
        clientEventId: randomUUID(),
        type: 'GOAL',
        teamId: team1Id,
      })
      .expect(403);
  });
});
