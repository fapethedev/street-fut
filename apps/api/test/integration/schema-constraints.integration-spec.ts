import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { PgBoss } from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { extractPgError } from '../../src/database/pg-error.util.js';
import {
  matchEvents,
  matches,
  organization,
  teams,
  tournaments,
  user,
} from '../../src/database/schema/index.js';
import {
  startPostgresTestHarness,
  type PostgresTestHarness,
} from '../helpers/pg-testcontainer.js';

describe('PostgreSQL 18 schema migrations, CHECK constraints & pgboss isolation', () => {
  let harness: PostgresTestHarness;

  beforeAll(async () => {
    harness = await startPostgresTestHarness();
  });

  afterAll(async () => {
    await harness?.stop();
  });

  it('applies Drizzle migrations strictly inside public with native uuidv7 PKs', async () => {
    const tablesRes = await harness.db.execute<{ tablename: string }>(sql`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);

    const tableNames = tablesRes.rows.map((r) => r.tablename);
    expect(tableNames).toEqual(
      expect.arrayContaining([
        'user',
        'session',
        'account',
        'verification',
        'organization',
        'member',
        'invitation',
        'rate_limit',
        'tournaments',
        'teams',
        'players',
        'matches',
        'match_events',
        'elo_history',
        'audit_logs',
      ]),
    );
  });

  it('enforces native CHECK constraints and unique constraints directly in PostgreSQL 18', async () => {
    const orgId = `org_${randomUUID()}`;
    const userId = `usr_${randomUUID()}`;

    await harness.db.insert(organization).values({
      id: orgId,
      name: 'Constraint Org',
      slug: `constraint-org-${randomUUID().slice(0, 8)}`,
    });
    await harness.db.insert(user).values({
      id: userId,
      name: 'Referee One',
      email: `ref-${randomUUID().slice(0, 8)}@street-fut.local`,
    });

    const [tournament] = await harness.db
      .insert(tournaments)
      .values({
        organizationId: orgId,
        name: 'Constraint Cup',
        slug: `constraint-cup-${randomUUID().slice(0, 8)}`,
      })
      .returning();

    // Verify PG18 native uuidv7() generated a valid version-7 UUID
    expect(tournament!.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );

    const [teamA, teamB] = await harness.db
      .insert(teams)
      .values([
        { tournamentId: tournament!.id, name: 'Team A' },
        { tournamentId: tournament!.id, name: 'Team B' },
      ])
      .returning();

    // 1. CHECK: home_team_id <> away_team_id -> SQLSTATE 23514
    try {
      await harness.db.insert(matches).values({
        tournamentId: tournament!.id,
        homeTeamId: teamA!.id,
        awayTeamId: teamA!.id,
      });
      expect.unreachable('Should have rejected identical home/away teams');
    } catch (err) {
      expect(extractPgError(err)?.code).toBe('23514');
      expect(extractPgError(err)?.constraint).toBe(
        'matches_distinct_teams_check',
      );
    }

    // 2. CHECK: non-negative scores -> SQLSTATE 23514
    try {
      await harness.db.insert(matches).values({
        tournamentId: tournament!.id,
        homeTeamId: teamA!.id,
        awayTeamId: teamB!.id,
        homeScore: -1,
        awayScore: 0,
      });
      expect.unreachable('Should have rejected negative score');
    } catch (err) {
      expect(extractPgError(err)?.code).toBe('23514');
      expect(extractPgError(err)?.constraint).toBe(
        'matches_non_negative_scores_check',
      );
    }

    // 3. CHECK: leg IN (1, 2) -> SQLSTATE 23514
    try {
      await harness.db.insert(matches).values({
        tournamentId: tournament!.id,
        homeTeamId: teamA!.id,
        awayTeamId: teamB!.id,
        leg: 3,
      });
      expect.unreachable('Should have rejected leg = 3');
    } catch (err) {
      expect(extractPgError(err)?.code).toBe('23514');
      expect(extractPgError(err)?.constraint).toBe('matches_leg_check');
    }

    // 4. UNIQUE: duplicate client_event_id -> SQLSTATE 23505
    const [validMatch] = await harness.db
      .insert(matches)
      .values({
        tournamentId: tournament!.id,
        homeTeamId: teamA!.id,
        awayTeamId: teamB!.id,
      })
      .returning();

    const sharedEventId = randomUUID();
    await harness.db.insert(matchEvents).values({
      matchId: validMatch!.id,
      clientEventId: sharedEventId,
      teamId: teamA!.id,
      refereeUserId: userId,
      type: 'GOAL',
      minute: 12,
    });

    try {
      await harness.db.insert(matchEvents).values({
        matchId: validMatch!.id,
        clientEventId: sharedEventId,
        teamId: teamA!.id,
        refereeUserId: userId,
        type: 'GOAL',
        minute: 12,
      });
      expect.unreachable('Should have rejected duplicate client_event_id');
    } catch (err) {
      expect(extractPgError(err)?.code).toBe('23505');
    }
  });

  it('isolates pg-boss v12 strictly inside the pgboss schema without polluting public', async () => {
    const publicBefore = await harness.db.execute<{ tablename: string }>(sql`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
    `);

    const boss = new PgBoss({
      connectionString: harness.connectionUri,
      schema: 'pgboss',
    });
    await boss.start();
    try {
      const pgbossTables = await harness.db.execute<{ tablename: string }>(sql`
        SELECT tablename FROM pg_tables WHERE schemaname = 'pgboss'
      `);
      const publicAfter = await harness.db.execute<{ tablename: string }>(sql`
        SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
      `);

      expect(pgbossTables.rows.length).toBeGreaterThan(0);
      expect(publicAfter.rows).toEqual(publicBefore.rows);
    } finally {
      await boss.stop();
    }
  });
});
