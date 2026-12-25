import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateTeamInput,
  SportCategory,
  SportVariant,
  UpdateTeamInput,
} from '@street-fut/shared';
import { and, asc, count, eq, inArray } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mapPgErrorToHttpException } from '../../database/pg-error.util.js';
import {
  member,
  players,
  teams,
  tournaments,
} from '../../database/schema/index.js';

export type TeamRow = typeof teams.$inferSelect;

@Injectable()
export class TeamsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async tournamentExists(tournamentId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    return Boolean(row);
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

  async listByTournament(tournamentId: string): Promise<TeamRow[]> {
    return this.db
      .select()
      .from(teams)
      .where(eq(teams.tournamentId, tournamentId))
      .orderBy(asc(teams.seed), asc(teams.name));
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

  async listForCaptainOrOrg(
    organizationId: string,
    userId: string,
    includeAllInOrg: boolean,
  ): Promise<
    Array<{
      team: TeamRow;
      tournamentName: string;
      tournamentSlug: string;
      sportCategory: SportCategory;
      sportVariant: SportVariant;
      playersCount: number;
    }>
  > {
    const whereClause = includeAllInOrg
      ? eq(tournaments.organizationId, organizationId)
      : and(
          eq(tournaments.organizationId, organizationId),
          eq(teams.captainUserId, userId),
        );

    const rows = await this.db
      .select({
        team: teams,
        tournamentName: tournaments.name,
        tournamentSlug: tournaments.slug,
        sportCategory: tournaments.sportCategory,
        sportVariant: tournaments.sportVariant,
      })
      .from(teams)
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(whereClause)
      .orderBy(asc(tournaments.name), asc(teams.name))
      .limit(100);

    const teamIds = rows.map((r) => r.team.id);
    const playerCounts =
      teamIds.length > 0
        ? await this.db
            .select({
              teamId: players.teamId,
              value: count(),
            })
            .from(players)
            .where(inArray(players.teamId, teamIds))
            .groupBy(players.teamId)
        : [];
    const countMap = new Map(
      playerCounts.map((row) => [row.teamId, Number(row.value)]),
    );

    return rows.map((row) => ({
      ...row,
      playersCount: countMap.get(row.team.id) ?? 0,
    }));
  }

  async findByIdWithOrg(
    teamId: string,
  ): Promise<{ team: TeamRow; organizationId: string } | null> {
    const [row] = await this.db
      .select({
        team: teams,
        organizationId: tournaments.organizationId,
      })
      .from(teams)
      .innerJoin(tournaments, eq(teams.tournamentId, tournaments.id))
      .where(eq(teams.id, teamId))
      .limit(1);

    return row ?? null;
  }

  async create(tournamentId: string, input: CreateTeamInput): Promise<TeamRow> {
    try {
      const [created] = await this.db
        .insert(teams)
        .values({
          tournamentId,
          name: input.name,
          shortName: input.shortName ?? null,
          captainUserId: input.captainUserId ?? null,
          seed: input.seed ?? null,
          eloRating: input.eloRating,
        })
        .returning();

      return created!;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        unique: `Team "${input.name}" already exists in this tournament`,
      });
    }
  }

  async update(teamId: string, input: UpdateTeamInput): Promise<TeamRow | null> {
    const values: Partial<typeof teams.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.name !== undefined) values.name = input.name;
    if (input.shortName !== undefined) values.shortName = input.shortName;
    if (input.captainUserId !== undefined) {
      values.captainUserId = input.captainUserId;
    }
    if (input.seed !== undefined) values.seed = input.seed;
    if (input.eloRating !== undefined) values.eloRating = input.eloRating;

    try {
      const [updated] = await this.db
        .update(teams)
        .set(values)
        .where(eq(teams.id, teamId))
        .returning();

      return updated ?? null;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        unique: 'Team name already exists in this tournament',
      });
    }
  }

  async delete(teamId: string): Promise<boolean> {
    try {
      const deleted = await this.db
        .delete(teams)
        .where(eq(teams.id, teamId))
        .returning({ id: teams.id });

      return deleted.length > 0;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        foreignKey: 'Cannot delete a team that is referenced by existing matches',
      });
    }
  }
}
