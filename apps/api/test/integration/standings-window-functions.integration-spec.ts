import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  eloHistory,
  matchEvents,
  matches,
  organization,
  players,
  teams,
  tournaments,
  user,
} from '../../src/database/schema/index.js';
import {
  createIntegrationApp,
  startPostgresTestHarness,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

describe('PostgreSQL 18 Window Functions: standings (H2H), top scorers, ELO & bracket', () => {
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

  it('ranks standings with head-to-head tie-breaker ahead of overall goal difference, plus top scorers and ELO', async () => {
    const orgId = `org_${randomUUID()}`;
    const refId = `usr_${randomUUID()}`;

    await harness.db.insert(organization).values({
      id: orgId,
      name: 'Window League Org',
      slug: `window-org-${randomUUID().slice(0, 8)}`,
    });
    await harness.db.insert(user).values({
      id: refId,
      name: 'Ref Window',
      email: `ref-win-${randomUUID().slice(0, 8)}@street-fut.local`,
    });

    const [tournament] = await harness.db
      .insert(tournaments)
      .values({
        organizationId: orgId,
        name: 'Winter League',
        slug: `winter-league-${randomUUID().slice(0, 8)}`,
        format: 'LEAGUE',
        status: 'IN_PROGRESS',
        pointsWin: 3,
        pointsDraw: 1,
        pointsLoss: 0,
      })
      .returning();

    // 4 teams: Alpha & Beta both finish on 6 pts.
    // Beta has BETTER overall GD (+5) than Alpha (+2),
    // BUT Alpha beat Beta head-to-head (2-1) -> Alpha MUST rank #1!
    const [alpha, beta, gamma, delta] = await harness.db
      .insert(teams)
      .values([
        { tournamentId: tournament!.id, name: 'Alpha FC', eloRating: 1030 },
        { tournamentId: tournament!.id, name: 'Beta FC', eloRating: 1020 },
        { tournamentId: tournament!.id, name: 'Gamma FC', eloRating: 990 },
        { tournamentId: tournament!.id, name: 'Delta FC', eloRating: 960 },
      ])
      .returning();

    const [pAlpha1, pAlpha2, pBeta1] = await harness.db
      .insert(players)
      .values([
        { teamId: alpha!.id, displayName: 'Alice Striker', jerseyNumber: 9 },
        { teamId: alpha!.id, displayName: 'Alex Playmaker', jerseyNumber: 10 },
        { teamId: beta!.id, displayName: 'Bob Finisher', jerseyNumber: 11 },
      ])
      .returning();

    const t1 = new Date('2026-10-01T18:00:00.000Z');
    const t2 = new Date('2026-10-02T18:00:00.000Z');
    const t3 = new Date('2026-10-03T18:00:00.000Z');

    const insertedMatches = await harness.db
      .insert(matches)
      .values([
        // Alpha beats Beta 2-1 (H2H decisive!)
        {
          tournamentId: tournament!.id,
          homeTeamId: alpha!.id,
          awayTeamId: beta!.id,
          winnerTeamId: alpha!.id,
          status: 'FINISHED',
          homeScore: 2,
          awayScore: 1,
          finishedAt: t1,
        },
        // Alpha beats Gamma 1-0 -> Alpha: 6 pts, GF 3, GA 1, GD +2
        {
          tournamentId: tournament!.id,
          homeTeamId: alpha!.id,
          awayTeamId: gamma!.id,
          winnerTeamId: alpha!.id,
          status: 'FINISHED',
          homeScore: 1,
          awayScore: 0,
          finishedAt: t2,
        },
        // Beta beats Gamma 3-0
        {
          tournamentId: tournament!.id,
          homeTeamId: beta!.id,
          awayTeamId: gamma!.id,
          winnerTeamId: beta!.id,
          status: 'FINISHED',
          homeScore: 3,
          awayScore: 0,
          finishedAt: t2,
        },
        // Beta beats Delta 3-0 -> Beta: 6 pts, GF 7, GA 2, GD +5
        {
          tournamentId: tournament!.id,
          homeTeamId: beta!.id,
          awayTeamId: delta!.id,
          winnerTeamId: beta!.id,
          status: 'FINISHED',
          homeScore: 3,
          awayScore: 0,
          finishedAt: t3,
        },
        // Gamma beats Delta 1-0 -> Gamma: 3 pts, Delta: 0 pts
        {
          tournamentId: tournament!.id,
          homeTeamId: gamma!.id,
          awayTeamId: delta!.id,
          winnerTeamId: gamma!.id,
          status: 'FINISHED',
          homeScore: 1,
          awayScore: 0,
          finishedAt: t3,
        },
      ])
      .returning();

    // Events for top scorers + assists + voided event exclusion
    await harness.db.insert(matchEvents).values([
      {
        matchId: insertedMatches[0]!.id,
        clientEventId: randomUUID(),
        teamId: alpha!.id,
        playerId: pAlpha1!.id,
        assistPlayerId: pAlpha2!.id,
        refereeUserId: refId,
        type: 'GOAL',
        minute: 10,
      },
      {
        matchId: insertedMatches[0]!.id,
        clientEventId: randomUUID(),
        teamId: alpha!.id,
        playerId: pAlpha1!.id,
        assistPlayerId: pAlpha2!.id,
        refereeUserId: refId,
        type: 'PENALTY_SCORED',
        minute: 40,
      },
      {
        matchId: insertedMatches[1]!.id,
        clientEventId: randomUUID(),
        teamId: alpha!.id,
        playerId: pAlpha1!.id,
        refereeUserId: refId,
        type: 'GOAL',
        minute: 55,
      },
      // Voided goal should NOT count
      {
        matchId: insertedMatches[2]!.id,
        clientEventId: randomUUID(),
        teamId: beta!.id,
        playerId: pBeta1!.id,
        refereeUserId: refId,
        type: 'GOAL',
        minute: 60,
        voidedAt: new Date(),
      },
      {
        matchId: insertedMatches[2]!.id,
        clientEventId: randomUUID(),
        teamId: beta!.id,
        playerId: pBeta1!.id,
        refereeUserId: refId,
        type: 'GOAL',
        minute: 70,
      },
      {
        matchId: insertedMatches[2]!.id,
        clientEventId: randomUUID(),
        teamId: beta!.id,
        playerId: pBeta1!.id,
        refereeUserId: refId,
        type: 'YELLOW_CARD',
        minute: 80,
      },
    ]);

    // Seed ELO history across two timestamps for Alpha to test SUM() OVER cumulative delta
    await harness.db.insert(eloHistory).values([
      {
        tournamentId: tournament!.id,
        matchId: insertedMatches[0]!.id,
        teamId: alpha!.id,
        ratingBefore: 1000,
        ratingAfter: 1016,
        delta: 16,
        recordedAt: t1,
      },
      {
        tournamentId: tournament!.id,
        matchId: insertedMatches[1]!.id,
        teamId: alpha!.id,
        ratingBefore: 1016,
        ratingAfter: 1030,
        delta: 14,
        recordedAt: t2,
      },
      {
        tournamentId: tournament!.id,
        matchId: insertedMatches[0]!.id,
        teamId: beta!.id,
        ratingBefore: 1000,
        ratingAfter: 984,
        delta: -16,
        recordedAt: t1,
      },
      {
        tournamentId: tournament!.id,
        matchId: insertedMatches[2]!.id,
        teamId: beta!.id,
        ratingBefore: 984,
        ratingAfter: 1020,
        delta: 36,
        recordedAt: t2,
      },
    ]);

    // 1. Verify standings H2H tie-breaker + form
    const standingsRes = await request(app.getHttpServer())
      .get(`/api/tournaments/${tournament!.id}/standings`)
      .expect(200);

    const standings = (standingsRes.body as {
      standings: Array<{
        position: number;
        teamName: string;
        points: number;
        h2hPoints: number;
        goalDifference: number;
        recentForm: string[];
      }>;
    }).standings;

    expect(standings.map((s) => s.teamName)).toEqual([
      'Alpha FC',
      'Beta FC',
      'Gamma FC',
      'Delta FC',
    ]);
    expect(standings[0]).toMatchObject({
      position: 1,
      points: 6,
      h2hPoints: 3,
      goalDifference: 2,
      recentForm: ['W', 'W'],
    });
    expect(standings[1]).toMatchObject({
      position: 2,
      points: 6,
      h2hPoints: 0,
      goalDifference: 5,
      recentForm: ['W', 'W', 'L'],
    });

    // 2. Verify top scorers + assists + voided exclusion
    const scorersRes = await request(app.getHttpServer())
      .get(`/api/tournaments/${tournament!.id}/top-scorers`)
      .expect(200);

    const scorers = (scorersRes.body as {
      scorers: Array<{
        rank: number;
        displayName: string;
        goals: number;
        assists: number;
        yellowCards: number;
      }>;
    }).scorers;

    expect(scorers[0]).toMatchObject({
      rank: 1,
      displayName: 'Alice Striker',
      goals: 3,
      assists: 0,
    });
    expect(scorers[1]).toMatchObject({
      rank: 2,
      displayName: 'Bob Finisher',
      goals: 1,
      yellowCards: 1,
    });
    expect(scorers[2]).toMatchObject({
      rank: 3,
      displayName: 'Alex Playmaker',
      goals: 0,
      assists: 2,
    });

    // 3. Verify ELO rankings with SUM(delta) OVER
    const eloRes = await request(app.getHttpServer())
      .get(`/api/tournaments/${tournament!.id}/elo`)
      .expect(200);

    const rankings = (eloRes.body as {
      rankings: Array<{
        rank: number;
        teamName: string;
        currentElo: number;
        cumulativeDelta: number;
        lastDelta: number;
        matchesRated: number;
      }>;
    }).rankings;

    expect(rankings[0]).toMatchObject({
      rank: 1,
      teamName: 'Alpha FC',
      currentElo: 1030,
      cumulativeDelta: 30,
      lastDelta: 14,
      matchesRated: 2,
    });
    expect(rankings[1]).toMatchObject({
      rank: 2,
      teamName: 'Beta FC',
      currentElo: 1020,
      cumulativeDelta: 20,
      lastDelta: 36,
      matchesRated: 2,
    });
  });
});
