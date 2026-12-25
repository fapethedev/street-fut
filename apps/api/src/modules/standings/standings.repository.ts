import { Inject, Injectable } from '@nestjs/common';
import type { MatchStatus, TournamentFormat } from '@street-fut/shared';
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

export interface TopScorerSqlRow {
  rank: number;
  player_id: string;
  display_name: string;
  jersey_number: number | null;
  team_id: string;
  team_name: string;
  goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
}

export interface EloRankingSqlRow {
  rank: number;
  team_id: string;
  team_name: string;
  short_name: string | null;
  current_elo: number;
  cumulative_delta: number;
  last_delta: number;
  peak_elo: number;
  matches_rated: number;
}

export interface BracketMatchSqlRow {
  id: string;
  round: number;
  bracket_slot: number | null;
  status: MatchStatus;
  home_score: number;
  away_score: number;
  winner_team_id: string | null;
  next_match_id: string | null;
  next_match_slot: string | null;
  home_team_id: string | null;
  home_team_name: string | null;
  home_team_short_name: string | null;
  home_team_seed: number | null;
  away_team_id: string | null;
  away_team_name: string | null;
  away_team_short_name: string | null;
  away_team_seed: number | null;
}

@Injectable()
export class StandingsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findTournamentHeader(
    tournamentId: string,
  ): Promise<{ id: string; format: TournamentFormat } | null> {
    const [row] = await this.db
      .select({ id: tournaments.id, format: tournaments.format })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return row ?? null;
  }

  async tournamentExists(tournamentId: string): Promise<boolean> {
    const row = await this.findTournamentHeader(tournamentId);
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

  /**
   * Computes top scorers and assist leaders via PostgreSQL Window Function `DENSE_RANK()`.
   */
  async getTopScorers(
    tournamentId: string,
    limit = 20,
  ): Promise<TopScorerSqlRow[]> {
    const result = await this.db.execute(sql`
      WITH goal_events AS (
        SELECT
          me.player_id,
          COALESCE(SUM(
            CASE
              WHEN me.type IN (
                'GOAL',
                'PENALTY_SCORED',
                'SEVEN_METER_SCORED',
                'FREE_THROW_1PT',
                'POINT_SCORED',
                'ACE',
                'BLOCK_POINT',
                'ATTACK_KILL'
              ) THEN 1
              WHEN me.type IN ('FIELD_GOAL_2PT', 'DOUBLE_GOAL_2PT') THEN 2
              WHEN me.type = 'THREE_POINTER_3PT' THEN 3
              ELSE 0
            END
          ), 0)::int AS goals
        FROM match_events me
        INNER JOIN matches m ON m.id = me.match_id
        WHERE m.tournament_id = ${tournamentId}::uuid
          AND me.voided_at IS NULL
          AND me.player_id IS NOT NULL
        GROUP BY me.player_id
        HAVING COALESCE(SUM(
          CASE
            WHEN me.type IN (
              'GOAL',
              'PENALTY_SCORED',
              'SEVEN_METER_SCORED',
              'FREE_THROW_1PT',
              'POINT_SCORED',
              'ACE',
              'BLOCK_POINT',
              'ATTACK_KILL'
            ) THEN 1
            WHEN me.type IN ('FIELD_GOAL_2PT', 'DOUBLE_GOAL_2PT') THEN 2
            WHEN me.type = 'THREE_POINTER_3PT' THEN 3
            ELSE 0
          END
        ), 0) > 0
      ),
      assist_events AS (
        SELECT
          assister_id AS player_id,
          COUNT(*)::int AS assists
        FROM (
          SELECT me.assist_player_id AS assister_id
          FROM match_events me
          INNER JOIN matches m ON m.id = me.match_id
          WHERE m.tournament_id = ${tournamentId}::uuid
            AND me.voided_at IS NULL
            AND me.type IN (
              'GOAL',
              'PENALTY_SCORED',
              'SEVEN_METER_SCORED',
              'DOUBLE_GOAL_2PT',
              'FIELD_GOAL_2PT',
              'THREE_POINTER_3PT'
            )
            AND me.assist_player_id IS NOT NULL

          UNION ALL

          SELECT me.player_id AS assister_id
          FROM match_events me
          INNER JOIN matches m ON m.id = me.match_id
          WHERE m.tournament_id = ${tournamentId}::uuid
            AND me.voided_at IS NULL
            AND me.type = 'ASSIST'
            AND me.player_id IS NOT NULL
        ) all_assists
        GROUP BY assister_id
      ),
      card_events AS (
        SELECT
          me.player_id,
          SUM(CASE WHEN me.type = 'YELLOW_CARD' THEN 1 ELSE 0 END)::int AS yellow_cards,
          SUM(CASE WHEN me.type IN ('RED_CARD', 'BLUE_CARD') THEN 1 ELSE 0 END)::int AS red_cards
        FROM match_events me
        INNER JOIN matches m ON m.id = me.match_id
        WHERE m.tournament_id = ${tournamentId}::uuid
          AND me.voided_at IS NULL
          AND me.type IN ('YELLOW_CARD', 'RED_CARD', 'BLUE_CARD')
          AND me.player_id IS NOT NULL
        GROUP BY me.player_id
      ),
      player_stats AS (
        SELECT
          p.id AS player_id,
          p.display_name,
          p.jersey_number,
          t.id AS team_id,
          t.name AS team_name,
          COALESCE(g.goals, 0)::int AS goals,
          COALESCE(a.assists, 0)::int AS assists,
          COALESCE(c.yellow_cards, 0)::int AS yellow_cards,
          COALESCE(c.red_cards, 0)::int AS red_cards
        FROM players p
        INNER JOIN teams t ON t.id = p.team_id
        LEFT JOIN goal_events g ON g.player_id = p.id
        LEFT JOIN assist_events a ON a.player_id = p.id
        LEFT JOIN card_events c ON c.player_id = p.id
        WHERE t.tournament_id = ${tournamentId}::uuid
          AND (COALESCE(g.goals, 0) > 0 OR COALESCE(a.assists, 0) > 0)
      )
      SELECT
        DENSE_RANK() OVER (
          ORDER BY goals DESC, assists DESC, display_name ASC
        )::int AS rank,
        player_id,
        display_name,
        jersey_number,
        team_id,
        team_name,
        goals,
        assists,
        yellow_cards,
        red_cards
      FROM player_stats
      ORDER BY rank ASC, goals DESC, assists DESC, display_name ASC
      LIMIT ${limit}
    `);

    return result.rows as unknown as TopScorerSqlRow[];
  }

  /**
   * Computes tournament ELO leaderboard using Window Functions (`RANK()`, `SUM() OVER`, `ROW_NUMBER()`).
   */
  async getEloRankings(tournamentId: string): Promise<EloRankingSqlRow[]> {
    const result = await this.db.execute(sql`
      WITH running_history AS (
        SELECT
          eh.team_id,
          eh.delta,
          eh.rating_after,
          SUM(eh.delta) OVER (
            PARTITION BY eh.team_id
            ORDER BY eh.recorded_at ASC, eh.id ASC
          )::int AS running_delta,
          MAX(eh.rating_after) OVER (PARTITION BY eh.team_id)::int AS peak_after,
          COUNT(*) OVER (PARTITION BY eh.team_id)::int AS matches_rated,
          ROW_NUMBER() OVER (
            PARTITION BY eh.team_id
            ORDER BY eh.recorded_at DESC, eh.id DESC
          ) AS latest_rn
        FROM elo_history eh
        WHERE eh.tournament_id = ${tournamentId}::uuid
      ),
      latest_by_team AS (
        SELECT
          team_id,
          delta AS last_delta,
          running_delta AS cumulative_delta,
          peak_after,
          matches_rated
        FROM running_history
        WHERE latest_rn = 1
      )
      SELECT
        RANK() OVER (
          ORDER BY t.elo_rating DESC, COALESCE(l.cumulative_delta, 0) DESC, t.name ASC
        )::int AS rank,
        t.id AS team_id,
        t.name AS team_name,
        t.short_name,
        t.elo_rating::int AS current_elo,
        COALESCE(l.cumulative_delta, 0)::int AS cumulative_delta,
        COALESCE(l.last_delta, 0)::int AS last_delta,
        GREATEST(t.elo_rating, COALESCE(l.peak_after, t.elo_rating))::int AS peak_elo,
        COALESCE(l.matches_rated, 0)::int AS matches_rated
      FROM teams t
      LEFT JOIN latest_by_team l ON l.team_id = t.id
      WHERE t.tournament_id = ${tournamentId}::uuid
      ORDER BY rank ASC, t.name ASC
    `);

    return result.rows as unknown as EloRankingSqlRow[];
  }

  async getBracketMatches(tournamentId: string): Promise<BracketMatchSqlRow[]> {
    const result = await this.db.execute(sql`
      SELECT
        m.id,
        m.round,
        m.bracket_slot,
        m.status,
        m.home_score,
        m.away_score,
        m.winner_team_id,
        m.next_match_id,
        m.next_match_slot,
        ht.id AS home_team_id,
        ht.name AS home_team_name,
        ht.short_name AS home_team_short_name,
        ht.seed AS home_team_seed,
        at.id AS away_team_id,
        at.name AS away_team_name,
        at.short_name AS away_team_short_name,
        at.seed AS away_team_seed
      FROM matches m
      LEFT JOIN teams ht ON ht.id = m.home_team_id
      LEFT JOIN teams at ON at.id = m.away_team_id
      WHERE m.tournament_id = ${tournamentId}::uuid
      ORDER BY m.round ASC, m.bracket_slot ASC NULLS LAST, m.created_at ASC
    `);

    return result.rows as unknown as BracketMatchSqlRow[];
  }
}
