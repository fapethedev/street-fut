import { Inject, Injectable } from '@nestjs/common';
import type {
  CreatePlayerInput,
  SportCategory,
  SportVariant,
  UpdatePlayerInput,
} from '@street-fut/shared';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mapPgErrorToHttpException } from '../../database/pg-error.util.js';
import {
  matchEvents,
  member,
  players,
  teams,
  tournaments,
} from '../../database/schema/index.js';

export type PlayerRow = typeof players.$inferSelect;

export interface TeamAccessContext {
  teamId: string;
  tournamentId: string;
  organizationId: string;
  captainUserId: string | null;
}

export interface PlayerAccessContext extends TeamAccessContext {
  player: PlayerRow;
}

@Injectable()
export class PlayersRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async teamExists(teamId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: teams.id })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    return Boolean(row);
  }

  async listByTeam(teamId: string): Promise<PlayerRow[]> {
    return this.db
      .select()
      .from(players)
      .where(eq(players.teamId, teamId))
      .orderBy(asc(players.jerseyNumber), asc(players.displayName));
  }

  async listByUserId(userId: string): Promise<
    Array<{
      player: PlayerRow;
      teamName: string;
      teamShortName: string | null;
      tournamentId: string;
      tournamentName: string;
      tournamentSlug: string;
      sportCategory: SportCategory;
      sportVariant: SportVariant;
      goalsOrPoints: number;
      assists: number;
      yellowCards: number;
      redCards: number;
    }>
  > {
    const rows = await this.db
      .select({
        player: players,
        teamName: teams.name,
        teamShortName: teams.shortName,
        tournamentId: tournaments.id,
        tournamentName: tournaments.name,
        tournamentSlug: tournaments.slug,
        sportCategory: tournaments.sportCategory,
        sportVariant: tournaments.sportVariant,
      })
      .from(players)
      .innerJoin(teams, eq(players.teamId, teams.id))
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(eq(players.userId, userId))
      .orderBy(asc(tournaments.name), asc(teams.name));

    const playerIds = rows.map((r) => r.player.id);
    const statsByPlayer = new Map<
      string,
      {
        goalsOrPoints: number;
        assists: number;
        yellowCards: number;
        redCards: number;
      }
    >();

    if (playerIds.length > 0) {
      const eventStats = await this.db
        .select({
          playerId: matchEvents.playerId,
          goalsOrPoints: sql<number>`COALESCE(SUM(CASE
            WHEN ${matchEvents.type} IN ('GOAL', 'PENALTY_SCORED', 'SEVEN_METER_SCORED', 'POINT_SCORED', 'ACE', 'BLOCK_POINT', 'ATTACK_KILL', 'FREE_THROW_1PT') THEN 1
            WHEN ${matchEvents.type} IN ('FIELD_GOAL_2PT', 'DOUBLE_GOAL_2PT') THEN 2
            WHEN ${matchEvents.type} = 'THREE_POINTER_3PT' THEN 3
            ELSE 0 END), 0)::int`,
          yellowCards: sql<number>`COUNT(*) FILTER (WHERE ${matchEvents.type} = 'YELLOW_CARD')::int`,
          redCards: sql<number>`COUNT(*) FILTER (WHERE ${matchEvents.type} IN ('RED_CARD', 'BLUE_CARD'))::int`,
        })
        .from(matchEvents)
        .where(
          and(
            inArray(matchEvents.playerId, playerIds),
            isNull(matchEvents.voidedAt),
          ),
        )
        .groupBy(matchEvents.playerId);

      const assistStats = await this.db
        .select({
          playerId: matchEvents.assistPlayerId,
          assists: sql<number>`COUNT(*)::int`,
        })
        .from(matchEvents)
        .where(
          and(
            inArray(matchEvents.assistPlayerId, playerIds),
            isNull(matchEvents.voidedAt),
          ),
        )
        .groupBy(matchEvents.assistPlayerId);

      for (const row of eventStats) {
        if (!row.playerId) continue;
        statsByPlayer.set(row.playerId, {
          goalsOrPoints: Number(row.goalsOrPoints ?? 0),
          assists: 0,
          yellowCards: Number(row.yellowCards ?? 0),
          redCards: Number(row.redCards ?? 0),
        });
      }
      for (const row of assistStats) {
        if (!row.playerId) continue;
        const prev = statsByPlayer.get(row.playerId) ?? {
          goalsOrPoints: 0,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
        };
        prev.assists = Number(row.assists ?? 0);
        statsByPlayer.set(row.playerId, prev);
      }
    }

    return rows.map((row) => {
      const stats = statsByPlayer.get(row.player.id) ?? {
        goalsOrPoints: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
      };
      return {
        ...row,
        ...stats,
      };
    });
  }

  async findTeamContext(teamId: string): Promise<TeamAccessContext | null> {
    const [row] = await this.db
      .select({
        teamId: teams.id,
        tournamentId: teams.tournamentId,
        organizationId: tournaments.organizationId,
        captainUserId: teams.captainUserId,
      })
      .from(teams)
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(eq(teams.id, teamId))
      .limit(1);

    return row ?? null;
  }

  async findPlayerContext(
    playerId: string,
  ): Promise<PlayerAccessContext | null> {
    const [row] = await this.db
      .select({
        player: players,
        teamId: teams.id,
        tournamentId: teams.tournamentId,
        organizationId: tournaments.organizationId,
        captainUserId: teams.captainUserId,
      })
      .from(players)
      .innerJoin(teams, eq(players.teamId, teams.id))
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(eq(players.id, playerId))
      .limit(1);

    return row ?? null;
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

  async create(teamId: string, input: CreatePlayerInput): Promise<PlayerRow> {
    try {
      const [created] = await this.db
        .insert(players)
        .values({
          teamId,
          displayName: input.displayName,
          jerseyNumber: input.jerseyNumber ?? null,
          licenseCode: input.licenseCode ?? null,
          userId: input.userId ?? null,
        })
        .returning();

      return created!;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        unique: 'Jersey number is already assigned in this team',
      });
    }
  }

  async update(
    playerId: string,
    input: UpdatePlayerInput,
  ): Promise<PlayerRow | null> {
    const values: Partial<typeof players.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.displayName !== undefined) values.displayName = input.displayName;
    if (input.jerseyNumber !== undefined) {
      values.jerseyNumber = input.jerseyNumber;
    }
    if (input.licenseCode !== undefined) values.licenseCode = input.licenseCode;
    if (input.userId !== undefined) values.userId = input.userId;

    try {
      const [updated] = await this.db
        .update(players)
        .set(values)
        .where(eq(players.id, playerId))
        .returning();

      return updated ?? null;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        unique: 'Jersey number is already assigned in this team',
      });
    }
  }

  async delete(playerId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(players)
      .where(eq(players.id, playerId))
      .returning({ id: players.id });
    return deleted.length > 0;
  }
}
