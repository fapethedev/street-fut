import { Inject, Injectable } from '@nestjs/common';
import type { CreatePlayerInput, UpdatePlayerInput } from '@street-fut/shared';
import { and, asc, eq } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mapPgErrorToHttpException } from '../../database/pg-error.util.js';
import {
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
