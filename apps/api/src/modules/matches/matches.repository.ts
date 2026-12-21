import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  computeMatchScoreFromEvents,
  type CorrectMatchInput,
  type CreateMatchEventInput,
  type ListMatchesQuery,
  type SportCategory,
  type SportRulesConfig,
  type SportVariant,
  type TournamentFormat,
} from '@street-fut/shared';
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mapPgErrorToHttpException } from '../../database/pg-error.util.js';
import {
  auditLogs,
  eloHistory,
  matchEvents,
  matches,
  member,
  players,
  teams,
  tournaments,
  user,
} from '../../database/schema/index.js';
import { computeEloUpdate } from '../tournaments/scheduling/elo.js';

export type MatchRow = typeof matches.$inferSelect;
export type MatchEventRow = typeof matchEvents.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;

export interface MatchContext {
  match: MatchRow;
  organizationId: string;
  tournamentName: string;
  tournamentSlug: string;
  tournamentFormat: TournamentFormat;
  sportCategory: SportCategory;
  sportVariant: SportVariant;
  rulesConfig: SportRulesConfig;
  eloKFactor: number;
}

export interface MatchParticipantTeam {
  id: string;
  name: string;
  shortName: string | null;
  players: Array<{
    id: string;
    displayName: string;
    jerseyNumber: number | null;
  }>;
}

export interface MatchParticipants {
  homeTeam: MatchParticipantTeam | null;
  awayTeam: MatchParticipantTeam | null;
  refereeName: string | null;
}

type DbTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class MatchesRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async tournamentExists(tournamentId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return Boolean(row);
  }

  async listByTournament(
    tournamentId: string,
    query: ListMatchesQuery,
  ): Promise<MatchRow[]> {
    const conditions: SQL[] = [eq(matches.tournamentId, tournamentId)];
    if (query.status) {
      conditions.push(eq(matches.status, query.status));
    }
    if (query.round !== undefined) {
      conditions.push(eq(matches.round, query.round));
    }
    if (query.leg !== undefined) {
      conditions.push(eq(matches.leg, query.leg));
    }

    return this.db
      .select()
      .from(matches)
      .where(and(...conditions))
      .orderBy(
        asc(matches.round),
        asc(matches.leg),
        asc(matches.bracketSlot),
        asc(matches.scheduledAt),
        asc(matches.createdAt),
      );
  }

  async listAssignedToUser(
    organizationId: string,
    userId: string,
    includeAllInOrg: boolean,
  ): Promise<
    Array<{
      match: MatchRow;
      tournamentName: string;
      tournamentSlug: string;
      sportCategory: SportCategory;
      sportVariant: SportVariant;
      homeTeamName: string | null;
      homeTeamShortName: string | null;
      awayTeamName: string | null;
      awayTeamShortName: string | null;
    }>
  > {
    const conditions: SQL[] = [eq(tournaments.organizationId, organizationId)];
    if (!includeAllInOrg) {
      conditions.push(eq(matches.refereeUserId, userId));
    }

    const rows = await this.db
      .select({
        match: matches,
        tournamentName: tournaments.name,
        tournamentSlug: tournaments.slug,
        sportCategory: tournaments.sportCategory,
        sportVariant: tournaments.sportVariant,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(and(...conditions))
      .orderBy(
        sql`CASE ${matches.status} WHEN 'LIVE' THEN 0 WHEN 'SCHEDULED' THEN 1 WHEN 'DISPUTED' THEN 2 ELSE 3 END`,
        asc(matches.scheduledAt),
        desc(matches.updatedAt),
      )
      .limit(100);

    const teamIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [r.match.homeTeamId, r.match.awayTeamId])
          .filter((id): id is string => Boolean(id)),
      ),
    );

    const teamRows =
      teamIds.length > 0
        ? await this.db
            .select({
              id: teams.id,
              name: teams.name,
              shortName: teams.shortName,
            })
            .from(teams)
            .where(inArray(teams.id, teamIds))
        : [];
    const teamsMap = new Map(teamRows.map((t) => [t.id, t]));

    return rows.map((row) => {
      const home = row.match.homeTeamId
        ? teamsMap.get(row.match.homeTeamId)
        : undefined;
      const away = row.match.awayTeamId
        ? teamsMap.get(row.match.awayTeamId)
        : undefined;
      return {
        ...row,
        homeTeamName: home?.name ?? null,
        homeTeamShortName: home?.shortName ?? null,
        awayTeamName: away?.name ?? null,
        awayTeamShortName: away?.shortName ?? null,
      };
    });
  }

  async findMatchContext(matchId: string): Promise<MatchContext | null> {
    const [row] = await this.db
      .select({
        match: matches,
        organizationId: tournaments.organizationId,
        tournamentName: tournaments.name,
        tournamentSlug: tournaments.slug,
        tournamentFormat: tournaments.format,
        sportCategory: tournaments.sportCategory,
        sportVariant: tournaments.sportVariant,
        rulesConfig: tournaments.rulesConfig,
        eloKFactor: tournaments.eloKFactor,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(eq(matches.id, matchId))
      .limit(1);

    return row ?? null;
  }

  async findMatchParticipants(match: MatchRow): Promise<MatchParticipants> {
    const teamIds = [match.homeTeamId, match.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );

    const [teamRows, playerRows, refereeRows] = await Promise.all([
      teamIds.length > 0
        ? this.db
            .select({
              id: teams.id,
              name: teams.name,
              shortName: teams.shortName,
            })
            .from(teams)
            .where(inArray(teams.id, teamIds))
        : Promise.resolve([]),
      teamIds.length > 0
        ? this.db
            .select({
              id: players.id,
              teamId: players.teamId,
              displayName: players.displayName,
              jerseyNumber: players.jerseyNumber,
            })
            .from(players)
            .where(inArray(players.teamId, teamIds))
            .orderBy(asc(players.jerseyNumber), asc(players.displayName))
        : Promise.resolve([]),
      match.refereeUserId
        ? this.db
            .select({ name: user.name })
            .from(user)
            .where(eq(user.id, match.refereeUserId))
            .limit(1)
        : Promise.resolve([]),
    ]);

    const playersByTeam = new Map<string, MatchParticipantTeam['players']>();
    for (const p of playerRows) {
      const list = playersByTeam.get(p.teamId) ?? [];
      list.push({
        id: p.id,
        displayName: p.displayName,
        jerseyNumber: p.jerseyNumber,
      });
      playersByTeam.set(p.teamId, list);
    }

    const buildTeam = (teamId: string | null): MatchParticipantTeam | null => {
      if (!teamId) return null;
      const found = teamRows.find((t) => t.id === teamId);
      if (!found) return null;
      return {
        id: found.id,
        name: found.name,
        shortName: found.shortName,
        players: playersByTeam.get(found.id) ?? [],
      };
    };

    return {
      homeTeam: buildTeam(match.homeTeamId),
      awayTeam: buildTeam(match.awayTeamId),
      refereeName: refereeRows[0]?.name ?? null,
    };
  }

  async listEventsForMatch(
    matchId: string,
    includeVoided = false,
  ): Promise<MatchEventRow[]> {
    const where = includeVoided
      ? eq(matchEvents.matchId, matchId)
      : and(eq(matchEvents.matchId, matchId), isNull(matchEvents.voidedAt));

    return this.db
      .select()
      .from(matchEvents)
      .where(where)
      .orderBy(asc(matchEvents.occurredAt), asc(matchEvents.createdAt));
  }

  async getOrganizationMemberRole(
    organizationId: string,
    userId: string,
  ): Promise<string | null> {
    const [row] = await this.db
      .select({ role: member.role })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          eq(member.userId, userId),
        ),
      )
      .limit(1);

    return row?.role ?? null;
  }

  async assignReferee(
    matchId: string,
    refereeUserId: string | null,
  ): Promise<MatchRow | null> {
    try {
      const [updated] = await this.db
        .update(matches)
        .set({ refereeUserId, updatedAt: new Date() })
        .where(eq(matches.id, matchId))
        .returning();
      return updated ?? null;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        foreignKey: 'Assigned referee user does not exist',
      });
    }
  }

  /**
   * Recomputes official `home_score`, `away_score`, and `period_scores` strictly from
   * non-voided `match_events` using the tournament's JSONB `rulesConfig`.
   */
  async recomputeScoresFromEvents(
    tx: DbTransaction,
    matchId: string,
    homeTeamId: string | null,
    awayTeamId: string | null,
    rulesConfig: SportRulesConfig,
  ): Promise<MatchRow> {
    let homeScore = 0;
    let awayScore = 0;
    let periodScores: MatchRow['periodScores'] = [];

    if (homeTeamId && awayTeamId) {
      const activeEvents = await tx
        .select({
          type: matchEvents.type,
          teamId: matchEvents.teamId,
          voidedAt: matchEvents.voidedAt,
        })
        .from(matchEvents)
        .where(
          and(eq(matchEvents.matchId, matchId), isNull(matchEvents.voidedAt)),
        )
        .orderBy(asc(matchEvents.occurredAt), asc(matchEvents.createdAt));

      const computed = computeMatchScoreFromEvents(
        activeEvents,
        homeTeamId,
        awayTeamId,
        rulesConfig,
      );
      homeScore = computed.homeScore;
      awayScore = computed.awayScore;
      periodScores = computed.periodScores;
    }

    const [updated] = await tx
      .update(matches)
      .set({
        homeScore,
        awayScore,
        periodScores,
        updatedAt: new Date(),
      })
      .where(eq(matches.id, matchId))
      .returning();

    return updated!;
  }

  async startMatch(
    matchId: string,
    refereeUserId: string,
  ): Promise<MatchRow> {
    return this.db.transaction(async (tx) => {
      const now = new Date();
      const [updated] = await tx
        .update(matches)
        .set({
          status: 'LIVE',
          startedAt: now,
          refereeUserId,
          updatedAt: now,
        })
        .where(eq(matches.id, matchId))
        .returning();

      await tx.insert(matchEvents).values({
        matchId,
        clientEventId: randomUUID(),
        refereeUserId,
        type: 'MATCH_START',
        minute: 0,
        occurredAt: now,
      });

      return updated!;
    });
  }

  async recordEventIdempotent(
    context: MatchContext,
    refereeUserId: string,
    input: CreateMatchEventInput,
  ): Promise<{
    event: MatchEventRow;
    match: MatchRow;
    deduplicated: boolean;
  }> {
    try {
      return await this.db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(matchEvents)
          .where(eq(matchEvents.clientEventId, input.clientEventId))
          .limit(1);

        if (existing) {
          if (existing.matchId !== context.match.id) {
            throw new ConflictException(
              'clientEventId already belongs to a different match',
            );
          }

          const [currentMatch] = await tx
            .select()
            .from(matches)
            .where(eq(matches.id, context.match.id))
            .limit(1);

          return {
            event: existing,
            match: currentMatch!,
            deduplicated: true,
          };
        }

        const [inserted] = await tx
          .insert(matchEvents)
          .values({
            matchId: context.match.id,
            clientEventId: input.clientEventId,
            teamId: input.teamId ?? null,
            playerId: input.playerId ?? null,
            assistPlayerId: input.assistPlayerId ?? null,
            refereeUserId,
            type: input.type,
            minute: input.minute ?? null,
            payload: input.payload ?? {},
            occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
          })
          .returning();

        const updatedMatch = await this.recomputeScoresFromEvents(
          tx,
          context.match.id,
          context.match.homeTeamId,
          context.match.awayTeamId,
          context.rulesConfig,
        );

        return {
          event: inserted!,
          match: updatedMatch,
          deduplicated: false,
        };
      });
    } catch (error) {
      mapPgErrorToHttpException(error, {
        foreignKey: 'Referenced team or player does not exist',
      });
    }
  }

  async voidEvent(
    context: MatchContext,
    eventId: string,
    audit?: { actorUserId: string; reason: string },
  ): Promise<{ event: MatchEventRow; match: MatchRow } | null> {
    return this.db.transaction(async (tx) => {
      const [voided] = await tx
        .update(matchEvents)
        .set({ voidedAt: new Date() })
        .where(
          and(
            eq(matchEvents.id, eventId),
            eq(matchEvents.matchId, context.match.id),
            isNull(matchEvents.voidedAt),
          ),
        )
        .returning();

      if (!voided) {
        return null;
      }

      const updatedMatch = await this.recomputeScoresFromEvents(
        tx,
        context.match.id,
        context.match.homeTeamId,
        context.match.awayTeamId,
        context.rulesConfig,
      );

      if (audit) {
        await tx.insert(auditLogs).values({
          organizationId: context.organizationId,
          actorUserId: audit.actorUserId,
          entityType: 'match',
          entityId: context.match.id,
          action: 'MATCH_EVENT_VOIDED_POST_CLOSURE',
          beforeState: {
            eventId: voided.id,
            eventType: voided.type,
            homeScore: context.match.homeScore,
            awayScore: context.match.awayScore,
            status: context.match.status,
          },
          afterState: {
            voidedAt: voided.voidedAt?.toISOString() ?? null,
            homeScore: updatedMatch.homeScore,
            awayScore: updatedMatch.awayScore,
            status: updatedMatch.status,
          },
          reason: audit.reason,
        });
      }

      return { event: voided, match: updatedMatch };
    });
  }

  async isUserCaptainOfMatchTeam(
    match: MatchRow,
    userId: string,
  ): Promise<boolean> {
    const teamIds = [match.homeTeamId, match.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );
    if (teamIds.length === 0) {
      return false;
    }

    const rows = await this.db
      .select({ captainUserId: teams.captainUserId })
      .from(teams)
      .where(inArray(teams.id, teamIds));

    return rows.some((row) => row.captainUserId === userId);
  }

  async disputeMatch(
    context: MatchContext,
    actorUserId: string,
    reason: string,
  ): Promise<MatchRow> {
    return this.db.transaction(async (tx) => {
      const now = new Date();
      const [updated] = await tx
        .update(matches)
        .set({ status: 'DISPUTED', updatedAt: now })
        .where(eq(matches.id, context.match.id))
        .returning();

      await tx.insert(auditLogs).values({
        organizationId: context.organizationId,
        actorUserId,
        entityType: 'match',
        entityId: context.match.id,
        action: 'MATCH_DISPUTED',
        beforeState: {
          status: context.match.status,
          homeScore: context.match.homeScore,
          awayScore: context.match.awayScore,
          winnerTeamId: context.match.winnerTeamId,
        },
        afterState: {
          status: updated!.status,
          homeScore: updated!.homeScore,
          awayScore: updated!.awayScore,
          winnerTeamId: updated!.winnerTeamId,
        },
        reason,
      });

      return updated!;
    });
  }

  async correctMatchPostClosure(
    context: MatchContext,
    actorUserId: string,
    input: CorrectMatchInput,
    resolvedWinnerTeamId: string | null,
  ): Promise<MatchRow> {
    return this.db.transaction(async (tx) => {
      const now = new Date();
      const [updated] = await tx
        .update(matches)
        .set({
          homeScore: input.homeScore,
          awayScore: input.awayScore,
          status: input.status,
          winnerTeamId: resolvedWinnerTeamId,
          updatedAt: now,
        })
        .where(eq(matches.id, context.match.id))
        .returning();

      if (
        updated!.nextMatchId &&
        updated!.nextMatchSlot &&
        resolvedWinnerTeamId
      ) {
        const slotPatch =
          updated!.nextMatchSlot === 'HOME'
            ? { homeTeamId: resolvedWinnerTeamId, updatedAt: now }
            : { awayTeamId: resolvedWinnerTeamId, updatedAt: now };

        await tx
          .update(matches)
          .set(slotPatch)
          .where(eq(matches.id, updated!.nextMatchId));
      }

      await tx.insert(auditLogs).values({
        organizationId: context.organizationId,
        actorUserId,
        entityType: 'match',
        entityId: context.match.id,
        action: 'MATCH_POST_CLOSURE_CORRECTION',
        beforeState: {
          status: context.match.status,
          homeScore: context.match.homeScore,
          awayScore: context.match.awayScore,
          winnerTeamId: context.match.winnerTeamId,
        },
        afterState: {
          status: updated!.status,
          homeScore: updated!.homeScore,
          awayScore: updated!.awayScore,
          winnerTeamId: updated!.winnerTeamId,
        },
        reason: input.reason,
      });

      return updated!;
    });
  }

  async listAuditLogsForMatch(matchId: string): Promise<AuditLogRow[]> {
    return this.db
      .select()
      .from(auditLogs)
      .where(
        and(eq(auditLogs.entityType, 'match'), eq(auditLogs.entityId, matchId)),
      )
      .orderBy(desc(auditLogs.createdAt));
  }

  async finishMatch(
    context: MatchContext,
    refereeUserId: string,
    explicitWinnerTeamId?: string | null,
  ): Promise<{
    match: MatchRow;
    promotedToMatchId: string | null;
    homeEloDelta: number | null;
    awayEloDelta: number | null;
  }> {
    return this.db.transaction(async (tx) => {
      const synced = await this.recomputeScoresFromEvents(
        tx,
        context.match.id,
        context.match.homeTeamId,
        context.match.awayTeamId,
        context.rulesConfig,
      );

      let winnerTeamId: string | null = null;
      if (synced.homeScore > synced.awayScore) {
        winnerTeamId = synced.homeTeamId;
      } else if (synced.awayScore > synced.homeScore) {
        winnerTeamId = synced.awayTeamId;
      } else if (explicitWinnerTeamId) {
        winnerTeamId = explicitWinnerTeamId;
      }

      const now = new Date();

      await tx.insert(matchEvents).values({
        matchId: context.match.id,
        clientEventId: randomUUID(),
        refereeUserId,
        type: 'MATCH_END',
        occurredAt: now,
      });

      const [finishedMatch] = await tx
        .update(matches)
        .set({
          status: 'FINISHED',
          finishedAt: now,
          winnerTeamId,
          updatedAt: now,
        })
        .where(eq(matches.id, context.match.id))
        .returning();

      // Auto-promote winner into next knockout bracket match slot if wired
      let promotedToMatchId: string | null = null;
      if (
        finishedMatch!.nextMatchId &&
        finishedMatch!.nextMatchSlot &&
        winnerTeamId
      ) {
        const updateSlot =
          finishedMatch!.nextMatchSlot === 'HOME'
            ? { homeTeamId: winnerTeamId, updatedAt: now }
            : { awayTeamId: winnerTeamId, updatedAt: now };

        await tx
          .update(matches)
          .set(updateSlot)
          .where(eq(matches.id, finishedMatch!.nextMatchId));

        promotedToMatchId = finishedMatch!.nextMatchId;
      }

      // Compute & persist ELO ratings atomically
      let homeEloDelta: number | null = null;
      let awayEloDelta: number | null = null;

      if (finishedMatch!.homeTeamId && finishedMatch!.awayTeamId) {
        const [homeTeam] = await tx
          .select({ id: teams.id, eloRating: teams.eloRating })
          .from(teams)
          .where(eq(teams.id, finishedMatch!.homeTeamId))
          .limit(1);

        const [awayTeam] = await tx
          .select({ id: teams.id, eloRating: teams.eloRating })
          .from(teams)
          .where(eq(teams.id, finishedMatch!.awayTeamId))
          .limit(1);

        if (homeTeam && awayTeam) {
          const elo = computeEloUpdate({
            homeRating: homeTeam.eloRating,
            awayRating: awayTeam.eloRating,
            homeScore: finishedMatch!.homeScore,
            awayScore: finishedMatch!.awayScore,
            kFactor: context.eloKFactor,
          });

          homeEloDelta = elo.homeDelta;
          awayEloDelta = elo.awayDelta;

          await tx
            .update(teams)
            .set({ eloRating: elo.homeRatingAfter, updatedAt: now })
            .where(eq(teams.id, homeTeam.id));

          await tx
            .update(teams)
            .set({ eloRating: elo.awayRatingAfter, updatedAt: now })
            .where(eq(teams.id, awayTeam.id));

          await tx
            .insert(eloHistory)
            .values([
              {
                tournamentId: finishedMatch!.tournamentId,
                matchId: finishedMatch!.id,
                teamId: homeTeam.id,
                ratingBefore: elo.homeRatingBefore,
                ratingAfter: elo.homeRatingAfter,
                delta: elo.homeDelta,
                recordedAt: now,
              },
              {
                tournamentId: finishedMatch!.tournamentId,
                matchId: finishedMatch!.id,
                teamId: awayTeam.id,
                ratingBefore: elo.awayRatingBefore,
                ratingAfter: elo.awayRatingAfter,
                delta: elo.awayDelta,
                recordedAt: now,
              },
            ])
            .onConflictDoUpdate({
              target: [eloHistory.matchId, eloHistory.teamId],
              set: {
                ratingBefore: sql`excluded.rating_before`,
                ratingAfter: sql`excluded.rating_after`,
                delta: sql`excluded.delta`,
                recordedAt: sql`excluded.recorded_at`,
              },
            });
        }
      }

      return {
        match: finishedMatch!,
        promotedToMatchId,
        homeEloDelta,
        awayEloDelta,
      };
    });
  }
}
