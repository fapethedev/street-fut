import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { tournaments } from '../../database/schema/index.js';

export interface StandingSqlRow {
  position: number;
  dense_rank: number;
  team_id: string;
  team_name: string;
  short_name: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  goal_difference: number;
  points: number;
  h2h_points: number;
  h2h_goal_difference: number;
  elo_rating: number;
  recent_form: string[] | null;
}

@Injectable()
export class StandingsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async tournamentExists(tournamentId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return Boolean(row);
  }

  /**
   * Computes full league standings directly inside PostgreSQL 18 using CTEs and
   * SQL Window Functions (`RANK()`, `DENSE_RANK()`, `ROW_NUMBER()`), including
   * head-to-head tie-breaking among teams tied on points and last-5 form.
   */
  async getTournamentStandings(
    tournamentId: string,
  ): Promise<StandingSqlRow[]> {
    const result = await this.db.execute(sql`
      WITH scoring AS (
        SELECT id, points_win, points_draw, points_loss
        FROM tournaments
        WHERE id = ${tournamentId}::uuid
      ),
      team_matches AS (
        SELECT
          m.id AS match_id,
          m.home_team_id AS team_id,
          m.away_team_id AS opponent_id,
          m.home_score AS goals_for,
          m.away_score AS goals_against,
          m.finished_at,
          CASE
            WHEN m.home_score > m.away_score THEN s.points_win
            WHEN m.home_score = m.away_score THEN s.points_draw
            ELSE s.points_loss
          END AS points,
          CASE
            WHEN m.home_score > m.away_score THEN 'W'
            WHEN m.home_score = m.away_score THEN 'D'
            ELSE 'L'
          END AS outcome
        FROM matches m
        INNER JOIN scoring s ON s.id = m.tournament_id
        WHERE m.tournament_id = ${tournamentId}::uuid
          AND m.status = 'FINISHED'
          AND m.home_team_id IS NOT NULL
          AND m.away_team_id IS NOT NULL

        UNION ALL

        SELECT
          m.id AS match_id,
          m.away_team_id AS team_id,
          m.home_team_id AS opponent_id,
          m.away_score AS goals_for,
          m.home_score AS goals_against,
          m.finished_at,
          CASE
            WHEN m.away_score > m.home_score THEN s.points_win
            WHEN m.away_score = m.home_score THEN s.points_draw
            ELSE s.points_loss
          END AS points,
          CASE
            WHEN m.away_score > m.home_score THEN 'W'
            WHEN m.away_score = m.home_score THEN 'D'
            ELSE 'L'
          END AS outcome
        FROM matches m
        INNER JOIN scoring s ON s.id = m.tournament_id
        WHERE m.tournament_id = ${tournamentId}::uuid
          AND m.status = 'FINISHED'
          AND m.home_team_id IS NOT NULL
          AND m.away_team_id IS NOT NULL
      ),
      aggregated AS (
        SELECT
          t.id AS team_id,
          t.name AS team_name,
          t.short_name,
          t.elo_rating,
          COUNT(tm.match_id)::int AS played,
          COALESCE(SUM(CASE WHEN tm.outcome = 'W' THEN 1 ELSE 0 END), 0)::int AS won,
          COALESCE(SUM(CASE WHEN tm.outcome = 'D' THEN 1 ELSE 0 END), 0)::int AS drawn,
          COALESCE(SUM(CASE WHEN tm.outcome = 'L' THEN 1 ELSE 0 END), 0)::int AS lost,
          COALESCE(SUM(tm.goals_for), 0)::int AS goals_for,
          COALESCE(SUM(tm.goals_against), 0)::int AS goals_against,
          COALESCE(SUM(tm.goals_for - tm.goals_against), 0)::int AS goal_difference,
          COALESCE(SUM(tm.points), 0)::int AS points
        FROM teams t
        LEFT JOIN team_matches tm ON tm.team_id = t.id
        WHERE t.tournament_id = ${tournamentId}::uuid
        GROUP BY t.id, t.name, t.short_name, t.elo_rating
      ),
      h2h AS (
        SELECT
          tm.team_id,
          COALESCE(SUM(tm.points), 0)::int AS h2h_points,
          COALESCE(SUM(tm.goals_for - tm.goals_against), 0)::int AS h2h_goal_difference
        FROM team_matches tm
        INNER JOIN aggregated a1 ON a1.team_id = tm.team_id
        INNER JOIN aggregated a2 ON a2.team_id = tm.opponent_id
        WHERE a1.points = a2.points
        GROUP BY tm.team_id
      ),
      numbered_form AS (
        SELECT
          tm.team_id,
          tm.outcome,
          ROW_NUMBER() OVER (
            PARTITION BY tm.team_id
            ORDER BY tm.finished_at DESC NULLS LAST, tm.match_id DESC
          ) AS rn
        FROM team_matches tm
      ),
      recent_form AS (
        SELECT
          team_id,
          ARRAY_AGG(outcome ORDER BY rn ASC) AS outcomes
        FROM numbered_form
        WHERE rn <= 5
        GROUP BY team_id
      ),
      combined AS (
        SELECT
          a.team_id,
          a.team_name,
          a.short_name,
          a.elo_rating,
          a.played,
          a.won,
          a.drawn,
          a.lost,
          a.goals_for,
          a.goals_against,
          a.goal_difference,
          a.points,
          COALESCE(h.h2h_points, 0)::int AS h2h_points,
          COALESCE(h.h2h_goal_difference, 0)::int AS h2h_goal_difference,
          COALESCE(rf.outcomes, ARRAY[]::text[]) AS recent_form
        FROM aggregated a
        LEFT JOIN h2h h ON h.team_id = a.team_id
        LEFT JOIN recent_form rf ON rf.team_id = a.team_id
      )
      SELECT
        RANK() OVER (
          ORDER BY
            points DESC,
            h2h_points DESC,
            h2h_goal_difference DESC,
            goal_difference DESC,
            goals_for DESC,
            team_name ASC
        )::int AS position,
        DENSE_RANK() OVER (
          ORDER BY
            points DESC,
            h2h_points DESC,
            h2h_goal_difference DESC,
            goal_difference DESC,
            goals_for DESC
        )::int AS dense_rank,
        team_id,
        team_name,
        short_name,
        played,
        won,
        drawn,
        lost,
        goals_for,
        goals_against,
        goal_difference,
        points,
        h2h_points,
        h2h_goal_difference,
        elo_rating,
        recent_form
      FROM combined
      ORDER BY position ASC, team_name ASC
    `);

    return result.rows as unknown as StandingSqlRow[];
  }
}
