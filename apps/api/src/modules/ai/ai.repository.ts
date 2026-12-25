import { Inject, Injectable } from '@nestjs/common';
import type {
  AiProviderName,
  AppLocale,
  EmbeddingSourceType,
} from '@street-fut/shared';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  analyticsEmbeddings,
  matchCommentary,
  matches,
  matchEvents,
  matchRecaps,
  players,
  playerSuspensions,
  teams,
  tournaments,
} from '../../database/schema/index.js';
import type { MatchRecapSourceData } from './providers/ai-provider.interface.js';

export type MatchRecapRow = typeof matchRecaps.$inferSelect;

@Injectable()
export class AiRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findMatchHeader(matchId: string) {
    const [row] = await this.db
      .select({
        id: matches.id,
        tournamentId: matches.tournamentId,
        organizationId: tournaments.organizationId,
        tournamentName: tournaments.name,
        tournamentSlug: tournaments.slug,
        sportVariant: tournaments.sportVariant,
        rulesConfig: tournaments.rulesConfig,
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
        homeScore: matches.homeScore,
        awayScore: matches.awayScore,
        status: matches.status,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(eq(matches.id, matchId))
      .limit(1);
    return row ?? null;
  }

  async findTournamentHeader(tournamentId: string) {
    const [row] = await this.db
      .select({
        id: tournaments.id,
        organizationId: tournaments.organizationId,
        name: tournaments.name,
        slug: tournaments.slug,
        rulesConfig: tournaments.rulesConfig,
      })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return row ?? null;
  }

  async loadRecapSource(
    matchId: string,
  ): Promise<{
    organizationId: string;
    tournamentId: string;
    tournamentSlug: string;
    source: MatchRecapSourceData;
  } | null> {
    const header = await this.findMatchHeader(matchId);
    if (!header) return null;

    const teamIds = [header.homeTeamId, header.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );

    const [teamRows, playerRows, eventRows, commentaryRows, mvpRows] =
      await Promise.all([
        teamIds.length > 0
          ? this.db
              .select({ id: teams.id, name: teams.name })
              .from(teams)
              .where(inArray(teams.id, teamIds))
          : Promise.resolve([]),
        teamIds.length > 0
          ? this.db
              .select({ id: players.id, displayName: players.displayName })
              .from(players)
              .where(inArray(players.teamId, teamIds))
          : Promise.resolve([]),
        this.db
          .select()
          .from(matchEvents)
          .where(
            and(eq(matchEvents.matchId, matchId), isNull(matchEvents.voidedAt)),
          )
          .orderBy(asc(matchEvents.minute), asc(matchEvents.occurredAt)),
        this.db
          .select({ content: matchCommentary.content })
          .from(matchCommentary)
          .where(eq(matchCommentary.matchId, matchId))
          .orderBy(desc(matchCommentary.createdAt))
          .limit(5),
        this.db.execute(sql`
          SELECT p.display_name, COUNT(v.id)::int AS votes
          FROM match_mvp_votes v
          INNER JOIN players p ON p.id = v.player_id
          WHERE v.match_id = ${matchId}::uuid
          GROUP BY p.display_name
          ORDER BY votes DESC, p.display_name ASC
          LIMIT 1
        `),
      ]);

    const teamMap = new Map(teamRows.map((t) => [t.id, t.name]));
    const playerMap = new Map(playerRows.map((p) => [p.id, p.displayName]));
    const topMvp = mvpRows.rows[0] as { display_name?: string } | undefined;

    return {
      organizationId: header.organizationId,
      tournamentId: header.tournamentId,
      tournamentSlug: header.tournamentSlug,
      source: {
        matchId: header.id,
        tournamentName: header.tournamentName,
        sportVariant: header.sportVariant,
        homeTeamId: header.homeTeamId,
        awayTeamId: header.awayTeamId,
        homeTeamName: header.homeTeamId
          ? (teamMap.get(header.homeTeamId) ?? 'Home')
          : 'Home',
        awayTeamName: header.awayTeamId
          ? (teamMap.get(header.awayTeamId) ?? 'Away')
          : 'Away',
        homeScore: header.homeScore,
        awayScore: header.awayScore,
        periodDurationMinutes: header.rulesConfig?.periodDurationMinutes ?? 20,
        periodsCount: header.rulesConfig?.periodsCount ?? 2,
        events: eventRows.map((ev) => ({
          type: ev.type,
          minute: ev.minute,
          teamId: ev.teamId,
          teamName: ev.teamId ? (teamMap.get(ev.teamId) ?? null) : null,
          playerName: ev.playerId ? (playerMap.get(ev.playerId) ?? null) : null,
          assistPlayerName: ev.assistPlayerId
            ? (playerMap.get(ev.assistPlayerId) ?? null)
            : null,
        })),
        commentaryHighlights: commentaryRows.map((c) => c.content),
        mvpName: topMvp?.display_name ?? null,
      },
    };
  }

  async upsertRecap(input: {
    tournamentId: string;
    matchId: string;
    locale: AppLocale;
    headline: string;
    summary: string;
    highlights: string[];
    provider: AiProviderName;
    modelName: string;
  }): Promise<MatchRecapRow> {
    const now = new Date();
    const [row] = await this.db
      .insert(matchRecaps)
      .values({
        tournamentId: input.tournamentId,
        matchId: input.matchId,
        locale: input.locale,
        headline: input.headline,
        summary: input.summary,
        highlights: input.highlights,
        provider: input.provider,
        modelName: input.modelName,
        generatedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [matchRecaps.matchId, matchRecaps.locale],
        set: {
          headline: input.headline,
          summary: input.summary,
          highlights: input.highlights,
          provider: input.provider,
          modelName: input.modelName,
          updatedAt: now,
        },
      })
      .returning();
    return row!;
  }

  async getRecap(
    matchId: string,
    locale: AppLocale,
  ): Promise<MatchRecapRow | null> {
    const [row] = await this.db
      .select()
      .from(matchRecaps)
      .where(
        and(eq(matchRecaps.matchId, matchId), eq(matchRecaps.locale, locale)),
      )
      .limit(1);
    return row ?? null;
  }

  async upsertEmbedding(input: {
    organizationId: string;
    tournamentId: string;
    matchId: string | null;
    sourceType: EmbeddingSourceType;
    sourceId: string;
    locale: AppLocale;
    contentText: string;
    metadata: Record<string, unknown>;
    embedding: number[];
  }): Promise<void> {
    const now = new Date();
    await this.db
      .insert(analyticsEmbeddings)
      .values({
        organizationId: input.organizationId,
        tournamentId: input.tournamentId,
        matchId: input.matchId,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        locale: input.locale,
        contentText: input.contentText,
        metadata: input.metadata,
        embedding: input.embedding,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          analyticsEmbeddings.sourceType,
          analyticsEmbeddings.sourceId,
          analyticsEmbeddings.locale,
        ],
        set: {
          contentText: input.contentText,
          metadata: input.metadata,
          embedding: input.embedding,
          updatedAt: now,
        },
      });
  }

  /**
   * Computes exact cosine similarity on L2-normalized 384-dim real[] vectors inside PostgreSQL 18.
   * Drop-in swap to pgvector `<=>` HNSW index once the pgvector container image is available.
   */
  async searchEmbeddingsCosine(input: {
    organizationId: string;
    tournamentId?: string;
    locale: AppLocale;
    queryVector: number[];
    limit: number;
  }): Promise<
    Array<{
      source_type: string;
      source_id: string;
      match_id: string | null;
      content_text: string;
      similarity: number;
    }>
  > {
    const vecLiteral = `{${input.queryVector.map((v) => v.toFixed(6)).join(',')}}`;
    const filterTournament = input.tournamentId
      ? sql`AND ae.tournament_id = ${input.tournamentId}::uuid`
      : sql``;

    const res = await this.db.execute(sql`
      SELECT
        ae.source_type,
        ae.source_id,
        ae.match_id,
        ae.content_text,
        COALESCE((
          SELECT SUM(a.val * b.val)
          FROM unnest(ae.embedding) WITH ORDINALITY AS a(val, idx)
          INNER JOIN unnest(${vecLiteral}::real[]) WITH ORDINALITY AS b(val, idx)
            ON a.idx = b.idx
        ), 0)::float8 AS similarity
      FROM analytics_embeddings ae
      WHERE ae.organization_id = ${input.organizationId}
        AND ae.locale = ${input.locale}
        ${filterTournament}
      ORDER BY similarity DESC
      LIMIT ${input.limit}
    `);
    return res.rows as unknown as Array<{
      source_type: string;
      source_id: string;
      match_id: string | null;
      content_text: string;
      similarity: number;
    }>;
  }

  async queryGoalsConcededAfterMinute(
    organizationId: string,
    tournamentId: string | undefined,
    minuteThreshold: number,
    limit: number,
  ) {
    const tourFilter = tournamentId
      ? sql`AND m.tournament_id = ${tournamentId}::uuid`
      : sql``;
    const res = await this.db.execute(sql`
      WITH conceded AS (
        SELECT
          CASE
            WHEN me.type = 'OWN_GOAL' THEN me.team_id
            WHEN me.team_id = m.home_team_id THEN m.away_team_id
            ELSE m.home_team_id
          END AS conceding_team_id
        FROM match_events me
        INNER JOIN matches m ON m.id = me.match_id
        INNER JOIN tournaments tr ON tr.id = m.tournament_id
        WHERE tr.organization_id = ${organizationId}
          ${tourFilter}
          AND me.voided_at IS NULL
          AND me.minute >= ${minuteThreshold}
          AND me.type IN ('GOAL', 'PENALTY_SCORED', 'OWN_GOAL', 'SEVEN_METER_SCORED')
      )
      SELECT
        t.id AS team_id,
        t.name AS team_name,
        COUNT(*)::int AS goals_conceded
      FROM conceded c
      INNER JOIN teams t ON t.id = c.conceding_team_id
      GROUP BY t.id, t.name
      ORDER BY goals_conceded DESC, t.name ASC
      LIMIT ${limit}
    `);
    return res.rows as Array<Record<string, unknown>>;
  }

  async queryGoalsByPeriod(
    organizationId: string,
    tournamentId: string | undefined,
    limit: number,
  ) {
    const tourFilter = tournamentId
      ? sql`AND m.tournament_id = ${tournamentId}::uuid`
      : sql``;
    const res = await this.db.execute(sql`
      SELECT
        t.name AS team_name,
        COUNT(*) FILTER (WHERE COALESCE(me.minute, 0) <= 45)::int AS first_half,
        COUNT(*) FILTER (WHERE COALESCE(me.minute, 0) > 45)::int AS second_half,
        COUNT(*)::int AS total
      FROM match_events me
      INNER JOIN matches m ON m.id = me.match_id
      INNER JOIN tournaments tr ON tr.id = m.tournament_id
      INNER JOIN teams t ON t.id = me.team_id
      WHERE tr.organization_id = ${organizationId}
        ${tourFilter}
        AND me.voided_at IS NULL
        AND me.type IN ('GOAL', 'PENALTY_SCORED', 'FREE_THROW_1PT', 'FIELD_GOAL_2PT', 'THREE_POINTER_3PT', 'POINT_SCORED', 'SEVEN_METER_SCORED')
      GROUP BY t.name
      ORDER BY total DESC, t.name ASC
      LIMIT ${limit}
    `);
    return res.rows as Array<Record<string, unknown>>;
  }

  async queryDisciplineByTeam(
    organizationId: string,
    tournamentId: string | undefined,
    limit: number,
  ) {
    const tourFilter = tournamentId
      ? sql`AND m.tournament_id = ${tournamentId}::uuid`
      : sql``;
    const res = await this.db.execute(sql`
      SELECT
        t.name AS team_name,
        COUNT(*) FILTER (WHERE me.type = 'YELLOW_CARD')::int AS yellow_cards,
        COUNT(*) FILTER (WHERE me.type IN ('RED_CARD', 'BLUE_CARD'))::int AS red_cards,
        COUNT(*) FILTER (WHERE me.type = 'TWO_MINUTE_SUSPENSION')::int AS two_min_suspensions
      FROM match_events me
      INNER JOIN matches m ON m.id = me.match_id
      INNER JOIN tournaments tr ON tr.id = m.tournament_id
      INNER JOIN teams t ON t.id = me.team_id
      WHERE tr.organization_id = ${organizationId}
        ${tourFilter}
        AND me.voided_at IS NULL
        AND me.type IN ('YELLOW_CARD', 'RED_CARD', 'BLUE_CARD', 'TWO_MINUTE_SUSPENSION')
      GROUP BY t.name
      ORDER BY red_cards DESC, yellow_cards DESC, t.name ASC
      LIMIT ${limit}
    `);
    return res.rows as Array<Record<string, unknown>>;
  }

  async queryHomeAwayEfficiency(
    organizationId: string,
    tournamentId: string | undefined,
    limit: number,
  ) {
    const tourFilter = tournamentId
      ? sql`AND m.tournament_id = ${tournamentId}::uuid`
      : sql``;
    const res = await this.db.execute(sql`
      SELECT
        t.name AS team_name,
        COUNT(*) FILTER (WHERE m.home_team_id = t.id)::int AS home_played,
        COALESCE(SUM(m.home_score) FILTER (WHERE m.home_team_id = t.id), 0)::int AS home_goals_for,
        COUNT(*) FILTER (WHERE m.away_team_id = t.id)::int AS away_played,
        COALESCE(SUM(m.away_score) FILTER (WHERE m.away_team_id = t.id), 0)::int AS away_goals_for
      FROM teams t
      INNER JOIN tournaments tr ON tr.id = t.tournament_id
      LEFT JOIN matches m
        ON m.tournament_id = t.tournament_id
       AND m.status = 'FINISHED'
       AND (m.home_team_id = t.id OR m.away_team_id = t.id)
      WHERE tr.organization_id = ${organizationId}
        ${tourFilter}
      GROUP BY t.name
      ORDER BY (home_goals_for + away_goals_for) DESC, t.name ASC
      LIMIT ${limit}
    `);
    return res.rows as Array<Record<string, unknown>>;
  }

  async queryTeamRecentForm(
    organizationId: string,
    tournamentId: string | undefined,
    recentCount: number,
    limit: number,
  ) {
    const tourFilter = tournamentId
      ? sql`AND m.tournament_id = ${tournamentId}::uuid`
      : sql``;
    const res = await this.db.execute(sql`
      WITH played AS (
        SELECT
          m.home_team_id AS team_id,
          m.finished_at,
          CASE WHEN m.home_score > m.away_score THEN 'W'
               WHEN m.home_score = m.away_score THEN 'D'
               ELSE 'L' END AS outcome,
          ROW_NUMBER() OVER (PARTITION BY m.home_team_id ORDER BY m.finished_at DESC NULLS LAST) AS rn
        FROM matches m
        INNER JOIN tournaments tr ON tr.id = m.tournament_id
        WHERE tr.organization_id = ${organizationId} ${tourFilter} AND m.status = 'FINISHED'
        UNION ALL
        SELECT
          m.away_team_id AS team_id,
          m.finished_at,
          CASE WHEN m.away_score > m.home_score THEN 'W'
               WHEN m.away_score = m.home_score THEN 'D'
               ELSE 'L' END AS outcome,
          ROW_NUMBER() OVER (PARTITION BY m.away_team_id ORDER BY m.finished_at DESC NULLS LAST) AS rn
        FROM matches m
        INNER JOIN tournaments tr ON tr.id = m.tournament_id
        WHERE tr.organization_id = ${organizationId} ${tourFilter} AND m.status = 'FINISHED'
      )
      SELECT
        t.id AS team_id,
        t.name AS team_name,
        ARRAY_AGG(p.outcome ORDER BY p.finished_at DESC NULLS LAST) AS last_results
      FROM played p
      INNER JOIN teams t ON t.id = p.team_id
      WHERE p.rn <= ${recentCount}
      GROUP BY t.id, t.name
      ORDER BY t.name ASC
      LIMIT ${limit}
    `);
    return res.rows as Array<Record<string, unknown>>;
  }

  async queryTopScorers(
    organizationId: string,
    tournamentId: string | undefined,
    limit: number,
  ) {
    const tourFilter = tournamentId
      ? sql`AND m.tournament_id = ${tournamentId}::uuid`
      : sql``;
    const res = await this.db.execute(sql`
      SELECT
        p.display_name AS player_name,
        t.name AS team_name,
        COUNT(*) FILTER (WHERE me.type IN ('GOAL', 'PENALTY_SCORED', 'SEVEN_METER_SCORED'))::int AS goals,
        COUNT(*) FILTER (WHERE me.type = 'ASSIST')::int AS assists
      FROM match_events me
      INNER JOIN matches m ON m.id = me.match_id
      INNER JOIN tournaments tr ON tr.id = m.tournament_id
      INNER JOIN players p ON p.id = me.player_id
      INNER JOIN teams t ON t.id = p.team_id
      WHERE tr.organization_id = ${organizationId}
        ${tourFilter}
        AND me.voided_at IS NULL
        AND me.player_id IS NOT NULL
      GROUP BY p.display_name, t.name
      ORDER BY goals DESC, assists DESC, p.display_name ASC
      LIMIT ${limit}
    `);
    return res.rows as Array<Record<string, unknown>>;
  }

  async querySuspensionRisks(tournamentId: string) {
    const tour = await this.findTournamentHeader(tournamentId);
    if (!tour) return null;
    const yellowThreshold =
      tour.rulesConfig?.disciplinary?.yellowCardsForSuspension ?? 3;

    const [cardRows, activeSuspensions] = await Promise.all([
      this.db.execute(sql`
        SELECT
          p.id AS player_id,
          p.display_name,
          p.jersey_number,
          t.id AS team_id,
          t.name AS team_name,
          COUNT(*) FILTER (WHERE me.type = 'YELLOW_CARD' AND me.voided_at IS NULL)::int AS yellow_cards,
          COUNT(*) FILTER (WHERE me.type IN ('RED_CARD', 'BLUE_CARD') AND me.voided_at IS NULL)::int AS red_cards
        FROM players p
        INNER JOIN teams t ON t.id = p.team_id
        LEFT JOIN match_events me ON me.player_id = p.id
        WHERE t.tournament_id = ${tournamentId}::uuid
        GROUP BY p.id, p.display_name, p.jersey_number, t.id, t.name
      `),
      this.db
        .select({
          playerId: playerSuspensions.playerId,
          matchesTotal: playerSuspensions.matchesTotal,
          matchesServed: playerSuspensions.matchesServed,
        })
        .from(playerSuspensions)
        .where(
          and(
            eq(playerSuspensions.tournamentId, tournamentId),
            eq(playerSuspensions.active, true),
          ),
        ),
    ]);

    const suspMap = new Map(
      activeSuspensions.map((s) => [
        s.playerId,
        Math.max(0, s.matchesTotal - s.matchesServed),
      ]),
    );

    const rows = (
      cardRows.rows as unknown as Array<{
        player_id: string;
        display_name: string;
        jersey_number: number | null;
        team_id: string;
        team_name: string;
        yellow_cards: number;
        red_cards: number;
      }>
    )
      .map((r) => {
        const remaining = suspMap.get(r.player_id) ?? 0;
        const remainder = yellowThreshold > 0 ? r.yellow_cards % yellowThreshold : 0;
        const atRiskNextCard =
          remaining === 0 &&
          yellowThreshold > 0 &&
          remainder === yellowThreshold - 1;
        return {
          playerId: r.player_id,
          displayName: r.display_name,
          jerseyNumber: r.jersey_number,
          teamId: r.team_id,
          teamName: r.team_name,
          yellowCards: r.yellow_cards,
          redCards: r.red_cards,
          yellowThreshold,
          isCurrentlySuspended: remaining > 0,
          matchesRemaining: remaining,
          atRiskNextCard,
        };
      })
      .filter((r) => r.isCurrentlySuspended || r.atRiskNextCard)
      .sort(
        (a, b) =>
          Number(b.isCurrentlySuspended) - Number(a.isCurrentlySuspended) ||
          b.yellowCards - a.yellowCards,
      );

    return rows;
  }
}
