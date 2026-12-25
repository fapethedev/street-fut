import { Inject, Injectable } from '@nestjs/common';
import type {
  PlayerAvailabilityStatus,
  SportRulesConfig,
} from '@street-fut/shared';
import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  auditLogs,
  matches,
  matchEvents,
  players,
  playerSuspensions,
  teams,
  tournaments,
} from '../../database/schema/index.js';
import { evaluateMatchDiscipline } from './discipline-evaluator.js';

export interface DisciplineMatchContext {
  matchId: string;
  tournamentId: string;
  organizationId: string;
  status: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  rulesConfig: SportRulesConfig;
}

export interface AbsencePlayerRow {
  playerId: string;
  teamId: string;
  teamName: string;
  displayName: string;
  jerseyNumber: number | null;
  status: PlayerAvailabilityStatus;
  reason: string | null;
  suspensionMatchesRemaining: number;
}

@Injectable()
export class DisciplineRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findMatchContext(
    matchId: string,
  ): Promise<DisciplineMatchContext | null> {
    const [row] = await this.db
      .select({
        matchId: matches.id,
        tournamentId: matches.tournamentId,
        organizationId: tournaments.organizationId,
        status: matches.status,
        homeTeamId: matches.homeTeamId,
        awayTeamId: matches.awayTeamId,
        rulesConfig: tournaments.rulesConfig,
      })
      .from(matches)
      .innerJoin(tournaments, eq(matches.tournamentId, tournaments.id))
      .where(eq(matches.id, matchId))
      .limit(1);
    return row ?? null;
  }

  async tournamentBelongsToOrg(
    tournamentId: string,
    organizationId: string,
  ): Promise<boolean> {
    const [row] = await this.db
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(
        and(
          eq(tournaments.id, tournamentId),
          eq(tournaments.organizationId, organizationId),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async listSuspensionsByTournament(tournamentId: string) {
    return this.db
      .select({
        id: playerSuspensions.id,
        tournamentId: playerSuspensions.tournamentId,
        playerId: playerSuspensions.playerId,
        playerName: players.displayName,
        jerseyNumber: players.jerseyNumber,
        teamId: teams.id,
        teamName: teams.name,
        sourceMatchId: playerSuspensions.sourceMatchId,
        reason: playerSuspensions.reason,
        matchesTotal: playerSuspensions.matchesTotal,
        matchesServed: playerSuspensions.matchesServed,
        active: playerSuspensions.active,
        createdAt: playerSuspensions.createdAt,
        resolvedAt: playerSuspensions.resolvedAt,
      })
      .from(playerSuspensions)
      .innerJoin(players, eq(playerSuspensions.playerId, players.id))
      .innerJoin(teams, eq(players.teamId, teams.id))
      .where(eq(playerSuspensions.tournamentId, tournamentId))
      .orderBy(desc(playerSuspensions.active), desc(playerSuspensions.createdAt));
  }

  async getMatchAbsences(matchId: string): Promise<{
    homeAbsences: AbsencePlayerRow[];
    awayAbsences: AbsencePlayerRow[];
  } | null> {
    const ctx = await this.findMatchContext(matchId);
    if (!ctx) return null;

    const teamIds = [ctx.homeTeamId, ctx.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );
    if (teamIds.length === 0) {
      return { homeAbsences: [], awayAbsences: [] };
    }

    const [teamRows, playerRows] = await Promise.all([
      this.db
        .select({ id: teams.id, name: teams.name })
        .from(teams)
        .where(inArray(teams.id, teamIds)),
      this.db
        .select({
          id: players.id,
          teamId: players.teamId,
          displayName: players.displayName,
          jerseyNumber: players.jerseyNumber,
          availabilityStatus: players.availabilityStatus,
          availabilityNote: players.availabilityNote,
        })
        .from(players)
        .where(inArray(players.teamId, teamIds))
        .orderBy(asc(players.jerseyNumber), asc(players.displayName)),
    ]);

    const playerIds = playerRows.map((p) => p.id);
    const activeSuspensions =
      playerIds.length > 0
        ? await this.db
            .select({
              playerId: playerSuspensions.playerId,
              reason: playerSuspensions.reason,
              matchesTotal: playerSuspensions.matchesTotal,
              matchesServed: playerSuspensions.matchesServed,
            })
            .from(playerSuspensions)
            .where(
              and(
                inArray(playerSuspensions.playerId, playerIds),
                eq(playerSuspensions.active, true),
              ),
            )
        : [];

    const teamNameMap = new Map(teamRows.map((t) => [t.id, t.name]));
    const suspMap = new Map<string, { remaining: number; reason: string }>();
    for (const s of activeSuspensions) {
      const rem = Math.max(0, s.matchesTotal - s.matchesServed);
      const prev = suspMap.get(s.playerId);
      suspMap.set(s.playerId, {
        remaining: (prev?.remaining ?? 0) + rem,
        reason: prev?.reason ?? s.reason,
      });
    }

    const mapped: AbsencePlayerRow[] = [];
    for (const p of playerRows) {
      const susp = suspMap.get(p.id);
      const isSuspended =
        p.availabilityStatus === 'SUSPENDED' || (susp?.remaining ?? 0) > 0;
      if (isSuspended || p.availabilityStatus !== 'AVAILABLE') {
        mapped.push({
          playerId: p.id,
          teamId: p.teamId,
          teamName: teamNameMap.get(p.teamId) ?? '',
          displayName: p.displayName,
          jerseyNumber: p.jerseyNumber,
          status: isSuspended ? 'SUSPENDED' : p.availabilityStatus,
          reason: isSuspended
            ? (susp?.reason ?? p.availabilityNote)
            : p.availabilityNote,
          suspensionMatchesRemaining: susp?.remaining ?? 0,
        });
      }
    }

    return {
      homeAbsences: mapped.filter((a) => a.teamId === ctx.homeTeamId),
      awayAbsences: mapped.filter((a) => a.teamId === ctx.awayTeamId),
    };
  }

  async evaluateMatchTransactionally(matchId: string): Promise<{
    createdSuspensions: number;
    advancedSuspensions: number;
    alreadyEvaluated: boolean;
  }> {
    const ctx = await this.findMatchContext(matchId);
    if (!ctx || ctx.status !== 'FINISHED') {
      return {
        createdSuspensions: 0,
        advancedSuspensions: 0,
        alreadyEvaluated: false,
      };
    }

    return this.db.transaction(async (tx) => {
      // Idempotency guard against pg-boss retries
      const existingMarker = await tx
        .select({ id: auditLogs.id })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.entityType, 'match'),
            eq(auditLogs.entityId, matchId),
            eq(auditLogs.action, 'DISCIPLINE_EVALUATED'),
          ),
        )
        .limit(1);

      if (existingMarker.length > 0) {
        return {
          createdSuspensions: 0,
          advancedSuspensions: 0,
          alreadyEvaluated: true,
        };
      }

      const now = new Date();
      let advancedSuspensions = 0;
      let createdSuspensions = 0;

      const teamIds = [ctx.homeTeamId, ctx.awayTeamId].filter(
        (id): id is string => Boolean(id),
      );

      // 1. Advance active suspensions for participating teams (excluding suspensions triggered BY this match)
      if (teamIds.length > 0) {
        const activeTeamSuspensions = await tx
          .select({
            id: playerSuspensions.id,
            playerId: playerSuspensions.playerId,
            matchesTotal: playerSuspensions.matchesTotal,
            matchesServed: playerSuspensions.matchesServed,
            sourceMatchId: playerSuspensions.sourceMatchId,
          })
          .from(playerSuspensions)
          .innerJoin(players, eq(playerSuspensions.playerId, players.id))
          .where(
            and(
              eq(playerSuspensions.tournamentId, ctx.tournamentId),
              eq(playerSuspensions.active, true),
              inArray(players.teamId, teamIds),
            ),
          );

        for (const s of activeTeamSuspensions) {
          if (s.sourceMatchId === matchId) continue;
          const nextServed = Math.min(s.matchesTotal, s.matchesServed + 1);
          const resolved = nextServed >= s.matchesTotal;

          await tx
            .update(playerSuspensions)
            .set({
              matchesServed: nextServed,
              active: !resolved,
              resolvedAt: resolved ? now : null,
            })
            .where(eq(playerSuspensions.id, s.id));
          advancedSuspensions += 1;

          if (resolved) {
            // Check if player has any OTHER remaining active suspension
            const otherActive = await tx
              .select({ id: playerSuspensions.id })
              .from(playerSuspensions)
              .where(
                and(
                  eq(playerSuspensions.playerId, s.playerId),
                  eq(playerSuspensions.active, true),
                  ne(playerSuspensions.id, s.id),
                ),
              )
              .limit(1);

            if (otherActive.length === 0) {
              // Restore to AVAILABLE ONLY if currently SUSPENDED (do not overwrite INJURED)
              await tx
                .update(players)
                .set({
                  availabilityStatus: 'AVAILABLE',
                  availabilityNote: null,
                  updatedAt: now,
                })
                .where(
                  and(
                    eq(players.id, s.playerId),
                    eq(players.availabilityStatus, 'SUSPENDED'),
                  ),
                );
            }
          }
        }
      }

      // 2. Gather events from this match + prior yellow card totals in the tournament
      const currentEvents = await tx
        .select({
          playerId: matchEvents.playerId,
          type: matchEvents.type,
        })
        .from(matchEvents)
        .where(
          and(eq(matchEvents.matchId, matchId), isNull(matchEvents.voidedAt)),
        );

      const yellowPlayerIds = Array.from(
        new Set(
          currentEvents
            .filter((e) => e.type === 'YELLOW_CARD' && Boolean(e.playerId))
            .map((e) => e.playerId as string),
        ),
      );

      const priorYellowCounts = new Map<string, number>();
      if (yellowPlayerIds.length > 0) {
        const priorRows = await tx
          .select({
            playerId: matchEvents.playerId,
            count: sql<number>`COUNT(*)::int`,
          })
          .from(matchEvents)
          .innerJoin(matches, eq(matchEvents.matchId, matches.id))
          .where(
            and(
              eq(matches.tournamentId, ctx.tournamentId),
              ne(matchEvents.matchId, matchId),
              eq(matchEvents.type, 'YELLOW_CARD'),
              isNull(matchEvents.voidedAt),
              inArray(matchEvents.playerId, yellowPlayerIds),
            ),
          )
          .groupBy(matchEvents.playerId);

        for (const r of priorRows) {
          if (r.playerId) {
            priorYellowCounts.set(r.playerId, Number(r.count ?? 0));
          }
        }
      }

      const proposals = evaluateMatchDiscipline({
        rules: ctx.rulesConfig.disciplinary,
        matchEvents: currentEvents,
        priorYellowCardCounts: priorYellowCounts,
      });

      for (const proposal of proposals) {
        await tx.insert(playerSuspensions).values({
          tournamentId: ctx.tournamentId,
          playerId: proposal.playerId,
          sourceMatchId: matchId,
          reason: proposal.reason,
          matchesTotal: proposal.matchesTotal,
          matchesServed: 0,
          active: true,
          createdAt: now,
        });

        await tx
          .update(players)
          .set({
            availabilityStatus: 'SUSPENDED',
            availabilityNote: proposal.reason,
            updatedAt: now,
          })
          .where(eq(players.id, proposal.playerId));

        createdSuspensions += 1;
      }

      // 3. Persist idempotency marker in audit_logs
      await tx.insert(auditLogs).values({
        organizationId: ctx.organizationId,
        actorUserId: null,
        entityType: 'match',
        entityId: matchId,
        action: 'DISCIPLINE_EVALUATED',
        afterState: {
          createdSuspensions,
          advancedSuspensions,
        },
        reason: 'Automatic post-match disciplinary evaluation',
        createdAt: now,
      });

      return {
        createdSuspensions,
        advancedSuspensions,
        alreadyEvaluated: false,
      };
    });
  }

  async createManualSuspension(input: {
    tournamentId: string;
    organizationId: string;
    actorUserId: string;
    playerId: string;
    matchesTotal: number;
    reason: string;
    sourceMatchId?: string | null;
  }): Promise<string | null> {
    const now = new Date();
    return this.db.transaction(async (tx) => {
      const [playerRow] = await tx
        .select({ id: players.id, tournamentId: teams.tournamentId })
        .from(players)
        .innerJoin(teams, eq(players.teamId, teams.id))
        .where(
          and(
            eq(players.id, input.playerId),
            eq(teams.tournamentId, input.tournamentId),
          ),
        )
        .limit(1);

      if (!playerRow) {
        return null;
      }

      const [created] = await tx
        .insert(playerSuspensions)
        .values({
          tournamentId: input.tournamentId,
          playerId: input.playerId,
          sourceMatchId: input.sourceMatchId ?? null,
          reason: input.reason,
          matchesTotal: input.matchesTotal,
          matchesServed: 0,
          active: true,
          createdAt: now,
        })
        .returning({ id: playerSuspensions.id });

      await tx
        .update(players)
        .set({
          availabilityStatus: 'SUSPENDED',
          availabilityNote: input.reason,
          updatedAt: now,
        })
        .where(eq(players.id, input.playerId));

      await tx.insert(auditLogs).values({
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        entityType: 'suspension',
        entityId: created!.id,
        action: 'SUSPENSION_CREATED_MANUAL',
        afterState: {
          playerId: input.playerId,
          matchesTotal: input.matchesTotal,
          reason: input.reason,
        },
        reason: input.reason,
        createdAt: now,
      });

      return created!.id;
    });
  }

  async liftSuspension(
    suspensionId: string,
    organizationId: string,
    actorUserId: string,
    reason: string,
  ): Promise<boolean> {
    const now = new Date();
    return this.db.transaction(async (tx) => {
      const [found] = await tx
        .select({
          id: playerSuspensions.id,
          playerId: playerSuspensions.playerId,
          tournamentId: playerSuspensions.tournamentId,
          orgId: tournaments.organizationId,
        })
        .from(playerSuspensions)
        .innerJoin(
          tournaments,
          eq(playerSuspensions.tournamentId, tournaments.id),
        )
        .where(eq(playerSuspensions.id, suspensionId))
        .limit(1);

      if (!found || found.orgId !== organizationId) {
        return false;
      }

      await tx
        .update(playerSuspensions)
        .set({
          active: false,
          resolvedAt: now,
        })
        .where(eq(playerSuspensions.id, suspensionId));

      const remainingActive = await tx
        .select({ id: playerSuspensions.id })
        .from(playerSuspensions)
        .where(
          and(
            eq(playerSuspensions.playerId, found.playerId),
            eq(playerSuspensions.active, true),
            ne(playerSuspensions.id, suspensionId),
          ),
        )
        .limit(1);

      if (remainingActive.length === 0) {
        await tx
          .update(players)
          .set({
            availabilityStatus: 'AVAILABLE',
            availabilityNote: null,
            updatedAt: now,
          })
          .where(
            and(
              eq(players.id, found.playerId),
              eq(players.availabilityStatus, 'SUSPENDED'),
            ),
          );
      }

      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId,
        entityType: 'suspension',
        entityId: suspensionId,
        action: 'SUSPENSION_LIFTED_MANUAL',
        afterState: { playerId: found.playerId },
        reason,
        createdAt: now,
      });

      return true;
    });
  }
}
