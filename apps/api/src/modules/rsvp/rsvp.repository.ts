import { Inject, Injectable } from '@nestjs/common';
import type {
  LineupEntryInput,
  PlayerAvailabilityStatus,
  RsvpStatus,
  SportRulesConfig,
} from '@street-fut/shared';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  matches,
  matchLineups,
  matchRsvps,
  member,
  players,
  playerSuspensions,
  teams,
  tournaments,
} from '../../database/schema/index.js';

export interface RsvpMatchContext {
  matchId: string;
  tournamentId: string;
  organizationId: string;
  status: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  rulesConfig: SportRulesConfig;
}

export interface RsvpPlayerContext {
  playerId: string;
  teamId: string;
  userId: string | null;
  tournamentId: string;
  organizationId: string;
  captainUserId: string | null;
  availabilityStatus: PlayerAvailabilityStatus;
  availabilityNote: string | null;
}

@Injectable()
export class RsvpRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async findMatchContext(matchId: string): Promise<RsvpMatchContext | null> {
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

  async findPlayerContext(playerId: string): Promise<RsvpPlayerContext | null> {
    const [row] = await this.db
      .select({
        playerId: players.id,
        teamId: players.teamId,
        userId: players.userId,
        tournamentId: teams.tournamentId,
        organizationId: tournaments.organizationId,
        captainUserId: teams.captainUserId,
        availabilityStatus: players.availabilityStatus,
        availabilityNote: players.availabilityNote,
      })
      .from(players)
      .innerJoin(teams, eq(players.teamId, teams.id))
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(eq(players.id, playerId))
      .limit(1);
    return row ?? null;
  }

  async findPlayerForUserInMatch(
    userId: string,
    teamIds: string[],
  ): Promise<RsvpPlayerContext | null> {
    if (teamIds.length === 0) return null;
    const [row] = await this.db
      .select({
        playerId: players.id,
        teamId: players.teamId,
        userId: players.userId,
        tournamentId: teams.tournamentId,
        organizationId: tournaments.organizationId,
        captainUserId: teams.captainUserId,
        availabilityStatus: players.availabilityStatus,
        availabilityNote: players.availabilityNote,
      })
      .from(players)
      .innerJoin(teams, eq(players.teamId, teams.id))
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(and(eq(players.userId, userId), inArray(players.teamId, teamIds)))
      .limit(1);
    return row ?? null;
  }

  async getTeamCaptain(teamId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ captainUserId: teams.captainUserId })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    return row?.captainUserId ?? null;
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

  async upsertRsvp(
    matchId: string,
    playerId: string,
    status: RsvpStatus,
    note: string | null,
  ) {
    const now = new Date();
    const [row] = await this.db
      .insert(matchRsvps)
      .values({
        matchId,
        playerId,
        status,
        note,
        respondedAt: now,
      })
      .onConflictDoUpdate({
        target: [matchRsvps.matchId, matchRsvps.playerId],
        set: {
          status,
          note,
          respondedAt: now,
        },
      })
      .returning();
    return row!;
  }

  async updatePlayerAvailability(
    playerId: string,
    status: PlayerAvailabilityStatus,
    note: string | null,
  ) {
    const now = new Date();
    const [row] = await this.db
      .update(players)
      .set({
        availabilityStatus: status,
        availabilityNote: note,
        updatedAt: now,
      })
      .where(eq(players.id, playerId))
      .returning({
        playerId: players.id,
        availabilityStatus: players.availabilityStatus,
        availabilityNote: players.availabilityNote,
        updatedAt: players.updatedAt,
      });
    return row ?? null;
  }

  async getTeamPlayersWithSuspensionState(teamId: string) {
    const playerRows = await this.db
      .select({
        id: players.id,
        teamId: players.teamId,
        displayName: players.displayName,
        jerseyNumber: players.jerseyNumber,
        availabilityStatus: players.availabilityStatus,
        availabilityNote: players.availabilityNote,
      })
      .from(players)
      .where(eq(players.teamId, teamId))
      .orderBy(asc(players.jerseyNumber), asc(players.displayName));

    const playerIds = playerRows.map((p) => p.id);
    const activeMap = new Map<string, number>();

    if (playerIds.length > 0) {
      const suspensions = await this.db
        .select({
          playerId: playerSuspensions.playerId,
          remaining: sql<number>`COALESCE(SUM(GREATEST(${playerSuspensions.matchesTotal} - ${playerSuspensions.matchesServed}, 0)), 0)::int`,
        })
        .from(playerSuspensions)
        .where(
          and(
            inArray(playerSuspensions.playerId, playerIds),
            eq(playerSuspensions.active, true),
          ),
        )
        .groupBy(playerSuspensions.playerId);

      for (const s of suspensions) {
        activeMap.set(s.playerId, Number(s.remaining ?? 0));
      }
    }

    return playerRows.map((p) => {
      const remaining = activeMap.get(p.id) ?? 0;
      return {
        ...p,
        isSuspended: p.availabilityStatus === 'SUSPENDED' || remaining > 0,
        suspensionMatchesRemaining: remaining,
      };
    });
  }

  async replaceTeamLineup(
    matchId: string,
    teamId: string,
    entries: LineupEntryInput[],
    confirmedByUserId: string,
  ): Promise<void> {
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx
        .delete(matchLineups)
        .where(
          and(
            eq(matchLineups.matchId, matchId),
            eq(matchLineups.teamId, teamId),
          ),
        );

      if (entries.length > 0) {
        await tx.insert(matchLineups).values(
          entries.map((entry) => ({
            matchId,
            teamId,
            playerId: entry.playerId,
            role: entry.role,
            confirmedByUserId,
            createdAt: now,
            updatedAt: now,
          })),
        );
      }
    });
  }

  async getMatchLineupsBundle(context: RsvpMatchContext) {
    const teamIds = [context.homeTeamId, context.awayTeamId].filter(
      (id): id is string => Boolean(id),
    );
    if (teamIds.length === 0) {
      return { homeTeam: null, awayTeam: null };
    }

    const [teamRows, playerRows, rsvpRows, lineupRows] = await Promise.all([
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
      this.db
        .select()
        .from(matchRsvps)
        .where(eq(matchRsvps.matchId, context.matchId)),
      this.db
        .select()
        .from(matchLineups)
        .where(eq(matchLineups.matchId, context.matchId)),
    ]);

    const playerIds = playerRows.map((p) => p.id);
    const activeMap = new Map<string, number>();
    if (playerIds.length > 0) {
      const suspensions = await this.db
        .select({
          playerId: playerSuspensions.playerId,
          remaining: sql<number>`COALESCE(SUM(GREATEST(${playerSuspensions.matchesTotal} - ${playerSuspensions.matchesServed}, 0)), 0)::int`,
        })
        .from(playerSuspensions)
        .where(
          and(
            inArray(playerSuspensions.playerId, playerIds),
            eq(playerSuspensions.active, true),
          ),
        )
        .groupBy(playerSuspensions.playerId);

      for (const s of suspensions) {
        activeMap.set(s.playerId, Number(s.remaining ?? 0));
      }
    }

    const rsvpMap = new Map(rsvpRows.map((r) => [r.playerId, r.status]));
    const lineupMap = new Map(lineupRows.map((l) => [l.playerId, l.role]));
    const teamMap = new Map(teamRows.map((t) => [t.id, t]));

    const buildTeam = (teamId: string | null) => {
      if (!teamId) return null;
      const team = teamMap.get(teamId);
      if (!team) return null;
      return {
        teamId: team.id,
        teamName: team.name,
        players: playerRows
          .filter((p) => p.teamId === team.id)
          .map((p) => {
            const remaining = activeMap.get(p.id) ?? 0;
            return {
              playerId: p.id,
              teamId: p.teamId,
              displayName: p.displayName,
              jerseyNumber: p.jerseyNumber,
              availabilityStatus: p.availabilityStatus,
              availabilityNote: p.availabilityNote,
              rsvpStatus: rsvpMap.get(p.id) ?? ('PENDING' as RsvpStatus),
              lineupRole: lineupMap.get(p.id) ?? null,
              isSuspended: p.availabilityStatus === 'SUSPENDED' || remaining > 0,
              suspensionMatchesRemaining: remaining,
            };
          }),
      };
    };

    return {
      homeTeam: buildTeam(context.homeTeamId),
      awayTeam: buildTeam(context.awayTeamId),
    };
  }
}
