import { Inject, Injectable } from '@nestjs/common';
import {
  PICKEM_CORRECT_OUTCOME_POINTS,
  PICKEM_EXACT_SCORE_POINTS,
  type MatchStatus,
  type PeriodScore,
  type SportRulesConfig,
} from '@street-fut/shared';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  matches,
  matchMvpVotes,
  matchPredictions,
  players,
  teams,
  tournaments,
} from '../../database/schema/index.js';

export type MatchPredictionRow = typeof matchPredictions.$inferSelect;

export interface FanMatchContext {
  id: string;
  tournamentId: string;
  organizationId: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  status: MatchStatus;
  homeScore: number;
  awayScore: number;
  periodScores: PeriodScore[] | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  rulesConfig: SportRulesConfig | null;
}

export interface PickemLeaderboardSqlRow {
  rank: number;
  dense_rank: number;
  user_id: string;
  user_name: string;
  total_points: number;
  exact_hits: number;
  outcome_hits: number;
  total_predictions: number;
  scored_predictions: number;
}

export interface MvpCandidateSqlRow {
  rank: number;
  player_id: string;
  display_name: string;
  jersey_number: number | null;
  team_id: string;
  team_name: string;
  votes: number;
}

@Injectable()
export class FanEngagementRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findMatchContext(matchId: string): Promise<FanMatchContext | null> {
    const [row] = await this.db
      .select({
        id: matches.id,
        tournamentId: matches.tournamentId,
        organizationId: tournaments.organizationId,
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
        status: matches.status,
        homeScore: matches.homeScore,
        awayScore: matches.awayScore,
        periodScores: matches.periodScores,
        startedAt: matches.startedAt,
        finishedAt: matches.finishedAt,
        rulesConfig: tournaments.rulesConfig,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(eq(matches.id, matchId))
      .limit(1);
    return row ?? null;
  }

  async tournamentExists(tournamentId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return Boolean(row);
  }

  async upsertPrediction(input: {
    tournamentId: string;
    matchId: string;
    userId: string;
    predictedHomeScore: number;
    predictedAwayScore: number;
  }): Promise<MatchPredictionRow> {
    const now = new Date();
    const [row] = await this.db
      .insert(matchPredictions)
      .values({
        tournamentId: input.tournamentId,
        matchId: input.matchId,
        userId: input.userId,
        predictedHomeScore: input.predictedHomeScore,
        predictedAwayScore: input.predictedAwayScore,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [matchPredictions.matchId, matchPredictions.userId],
        set: {
          predictedHomeScore: input.predictedHomeScore,
          predictedAwayScore: input.predictedAwayScore,
          updatedAt: now,
        },
      })
      .returning();
    return row!;
  }

  async listUserPredictions(
    tournamentId: string,
    userId: string,
  ): Promise<MatchPredictionRow[]> {
    return this.db
      .select()
      .from(matchPredictions)
      .where(
        and(
          eq(matchPredictions.tournamentId, tournamentId),
          eq(matchPredictions.userId, userId),
        ),
      )
      .orderBy(desc(matchPredictions.updatedAt));
  }

  async scorePredictionsForMatch(
    matchId: string,
    actualHome: number,
    actualAway: number,
  ): Promise<void> {
    const actualSign = Math.sign(actualHome - actualAway);
    await this.db.execute(sql`
      UPDATE match_predictions
      SET
        points_awarded = CASE
          WHEN predicted_home_score = ${actualHome}
           AND predicted_away_score = ${actualAway}
            THEN ${PICKEM_EXACT_SCORE_POINTS}
          WHEN SIGN(predicted_home_score - predicted_away_score) = ${actualSign}
            THEN ${PICKEM_CORRECT_OUTCOME_POINTS}
          ELSE 0
        END,
        scored_at = NOW(),
        updated_at = NOW()
      WHERE match_id = ${matchId}::uuid
    `);
  }

  async getPickemLeaderboard(
    tournamentId: string,
  ): Promise<PickemLeaderboardSqlRow[]> {
    const res = await this.db.execute(sql`
      WITH aggregated AS (
        SELECT
          mp.user_id,
          u.name AS user_name,
          COALESCE(SUM(mp.points_awarded), 0)::int AS total_points,
          COUNT(*) FILTER (WHERE mp.points_awarded = ${PICKEM_EXACT_SCORE_POINTS})::int AS exact_hits,
          COUNT(*) FILTER (WHERE mp.points_awarded >= ${PICKEM_CORRECT_OUTCOME_POINTS})::int AS outcome_hits,
          COUNT(*)::int AS total_predictions,
          COUNT(*) FILTER (WHERE mp.points_awarded IS NOT NULL)::int AS scored_predictions
        FROM match_predictions mp
        INNER JOIN "user" u ON u.id = mp.user_id
        WHERE mp.tournament_id = ${tournamentId}::uuid
        GROUP BY mp.user_id, u.name
      )
      SELECT
        RANK() OVER (
          ORDER BY total_points DESC, exact_hits DESC, outcome_hits DESC, user_name ASC
        )::int AS rank,
        DENSE_RANK() OVER (
          ORDER BY total_points DESC, exact_hits DESC, outcome_hits DESC
        )::int AS dense_rank,
        user_id,
        user_name,
        total_points,
        exact_hits,
        outcome_hits,
        total_predictions,
        scored_predictions
      FROM aggregated
      ORDER BY rank ASC, user_name ASC
    `);
    return res.rows as unknown as PickemLeaderboardSqlRow[];
  }

  async isPlayerInMatchTeams(
    playerId: string,
    teamIds: string[],
  ): Promise<boolean> {
    if (teamIds.length === 0) return false;
    const [row] = await this.db
      .select({ id: players.id })
      .from(players)
      .where(and(eq(players.id, playerId), inArray(players.teamId, teamIds)))
      .limit(1);
    return Boolean(row);
  }

  async insertMvpVote(input: {
    tournamentId: string;
    matchId: string;
    playerId: string;
    voterUserId: string | null;
    voterFingerprint: string | null;
  }): Promise<void> {
    await this.db.insert(matchMvpVotes).values({
      tournamentId: input.tournamentId,
      matchId: input.matchId,
      playerId: input.playerId,
      voterUserId: input.voterUserId,
      voterFingerprint: input.voterFingerprint,
    });
  }

  async getMvpCandidates(
    matchId: string,
    teamIds: string[],
  ): Promise<MvpCandidateSqlRow[]> {
    if (teamIds.length === 0) return [];
    const teamIdArray = sql.join(
      teamIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const res = await this.db.execute(sql`
      WITH vote_counts AS (
        SELECT
          p.id AS player_id,
          p.display_name,
          p.jersey_number,
          t.id AS team_id,
          t.name AS team_name,
          COUNT(v.id)::int AS votes
        FROM players p
        INNER JOIN teams t ON t.id = p.team_id
        LEFT JOIN match_mvp_votes v
          ON v.player_id = p.id
         AND v.match_id = ${matchId}::uuid
        WHERE p.team_id IN (${teamIdArray})
        GROUP BY p.id, p.display_name, p.jersey_number, t.id, t.name
      )
      SELECT
        DENSE_RANK() OVER (ORDER BY votes DESC, display_name ASC)::int AS rank,
        player_id,
        display_name,
        jersey_number,
        team_id,
        team_name,
        votes
      FROM vote_counts
      ORDER BY votes DESC, display_name ASC
    `);
    return res.rows as unknown as MvpCandidateSqlRow[];
  }
}
