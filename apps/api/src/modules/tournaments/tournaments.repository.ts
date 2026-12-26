import { Inject, Injectable } from '@nestjs/common';
import {
  mergeSportRules,
  resolveSportCategoryFromVariant,
  type CreateTournamentInput,
  type ListTournamentsQuery,
  type UpdateTournamentInput,
} from '@street-fut/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  type SQL,
} from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mapPgErrorToHttpException } from '../../database/pg-error.util.js';
import { matches, teams, tournaments } from '../../database/schema/index.js';
import type { KnockoutBracketMatch } from './scheduling/knockout-bracket.js';
import type { RoundRobinMatch } from './scheduling/round-robin.js';

export type TournamentRow = typeof tournaments.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;

@Injectable()
export class TournamentsRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async list(query: ListTournamentsQuery): Promise<{
    items: TournamentRow[];
    total: number;
  }> {
    const conditions: SQL[] = [];

    if (query.status) {
      conditions.push(eq(tournaments.status, query.status));
    }
    if (query.format) {
      conditions.push(eq(tournaments.format, query.format));
    }
    if (query.sportCategory) {
      conditions.push(eq(tournaments.sportCategory, query.sportCategory));
    }
    if (query.sportVariant) {
      conditions.push(eq(tournaments.sportVariant, query.sportVariant));
    }
    if (query.seasonId) {
      conditions.push(eq(tournaments.seasonId, query.seasonId));
    }
    if (query.organizationId) {
      conditions.push(eq(tournaments.organizationId, query.organizationId));
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      const searchCond = or(
        ilike(tournaments.name, pattern),
        ilike(tournaments.slug, pattern),
        ilike(tournaments.sportOrGame, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.limit;

    const sortColumn = (() => {
      switch (query.sortBy) {
        case 'name':
          return tournaments.name;
        case 'status':
          return tournaments.status;
        case 'startsAt':
          return tournaments.startsAt;
        case 'createdAt':
        default:
          return tournaments.createdAt;
      }
    })();

    const primaryOrder =
      query.sortOrder === 'asc' ? asc(sortColumn) : desc(sortColumn);

    const [items, totalRows] = await Promise.all([
      this.db
        .select()
        .from(tournaments)
        .where(where)
        .orderBy(primaryOrder, desc(tournaments.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.db.select({ total: count() }).from(tournaments).where(where),
    ]);

    return {
      items,
      total: Number(totalRows[0]?.total ?? 0),
    };
  }

  async findBySlugWithCounts(slug: string): Promise<{
    tournament: TournamentRow;
    teamsCount: number;
    matchesCount: number;
  } | null> {
    const [tournament] = await this.db
      .select()
      .from(tournaments)
      .where(eq(tournaments.slug, slug))
      .limit(1);

    if (!tournament) {
      return null;
    }

    const [teamCountRows, matchCountRows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(teams)
        .where(eq(teams.tournamentId, tournament.id)),
      this.db
        .select({ total: count() })
        .from(matches)
        .where(eq(matches.tournamentId, tournament.id)),
    ]);

    return {
      tournament,
      teamsCount: Number(teamCountRows[0]?.total ?? 0),
      matchesCount: Number(matchCountRows[0]?.total ?? 0),
    };
  }

  async findByIdForOrganization(
    id: string,
    organizationId: string,
  ): Promise<TournamentRow | null> {
    const [row] = await this.db
      .select()
      .from(tournaments)
      .where(
        and(
          eq(tournaments.id, id),
          eq(tournaments.organizationId, organizationId),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async create(
    organizationId: string,
    input: CreateTournamentInput,
  ): Promise<TournamentRow> {
    const sportVariant = input.sportVariant ?? 'football_5v5';
    const sportCategory =
      input.sportCategory ?? resolveSportCategoryFromVariant(sportVariant);
    const rulesConfig = mergeSportRules(sportVariant, input.rulesConfig);

    const pointsWin = input.pointsWin ?? rulesConfig.pointsWin;
    const pointsDraw = input.pointsDraw ?? rulesConfig.pointsDraw;
    const pointsLoss = input.pointsLoss ?? rulesConfig.pointsLoss;
    const syncedRules = {
      ...rulesConfig,
      pointsWin,
      pointsDraw,
      pointsLoss,
    };

    try {
      const [created] = await this.db
        .insert(tournaments)
        .values({
          organizationId,
          seasonId: input.seasonId ?? null,
          name: input.name,
          slug: input.slug,
          description: input.description ?? null,
          sportOrGame: input.sportOrGame,
          sportCategory,
          sportVariant,
          rulesConfig: syncedRules,
          format: input.format,
          defaultLocale: input.defaultLocale,
          isDoubleRoundRobin: input.isDoubleRoundRobin,
          pointsWin,
          pointsDraw,
          pointsLoss,
          eloKFactor: input.eloKFactor,
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          endsAt: input.endsAt ? new Date(input.endsAt) : null,
        })
        .returning();

      return created!;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        unique: `Tournament slug "${input.slug}" is already in use`,
      });
    }
  }

  async updateForOrganization(
    id: string,
    organizationId: string,
    input: UpdateTournamentInput,
  ): Promise<TournamentRow | null> {
    const existing = await this.findByIdForOrganization(id, organizationId);
    if (!existing) {
      return null;
    }

    const values: Partial<typeof tournaments.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.name !== undefined) values.name = input.name;
    if (input.slug !== undefined) values.slug = input.slug;
    if (input.seasonId !== undefined) values.seasonId = input.seasonId;
    if (input.description !== undefined) values.description = input.description;
    if (input.sportOrGame !== undefined) values.sportOrGame = input.sportOrGame;

    const nextVariant = input.sportVariant ?? existing.sportVariant;
    if (input.sportVariant !== undefined) {
      values.sportVariant = nextVariant;
      values.sportCategory =
        input.sportCategory ?? resolveSportCategoryFromVariant(nextVariant);
    } else if (input.sportCategory !== undefined) {
      values.sportCategory = input.sportCategory;
    }

    if (input.sportVariant !== undefined || input.rulesConfig !== undefined) {
      const base =
        input.sportVariant !== undefined &&
        input.sportVariant !== existing.sportVariant
          ? mergeSportRules(nextVariant, input.rulesConfig)
          : mergeSportRules(nextVariant, {
              ...existing.rulesConfig,
              ...input.rulesConfig,
              disciplinary: {
                ...existing.rulesConfig.disciplinary,
                ...input.rulesConfig?.disciplinary,
              },
            });
      values.rulesConfig = base;
      if (input.pointsWin === undefined) values.pointsWin = base.pointsWin;
      if (input.pointsDraw === undefined) values.pointsDraw = base.pointsDraw;
      if (input.pointsLoss === undefined) values.pointsLoss = base.pointsLoss;
    }

    if (input.format !== undefined) values.format = input.format;
    if (input.status !== undefined) values.status = input.status;
    if (input.defaultLocale !== undefined) {
      values.defaultLocale = input.defaultLocale;
    }
    if (input.isDoubleRoundRobin !== undefined) {
      values.isDoubleRoundRobin = input.isDoubleRoundRobin;
    }
    if (input.pointsWin !== undefined) values.pointsWin = input.pointsWin;
    if (input.pointsDraw !== undefined) values.pointsDraw = input.pointsDraw;
    if (input.pointsLoss !== undefined) values.pointsLoss = input.pointsLoss;
    if (input.eloKFactor !== undefined) values.eloKFactor = input.eloKFactor;
    if (input.startsAt !== undefined) {
      values.startsAt = input.startsAt ? new Date(input.startsAt) : null;
    }
    if (input.endsAt !== undefined) {
      values.endsAt = input.endsAt ? new Date(input.endsAt) : null;
    }

    try {
      const [updated] = await this.db
        .update(tournaments)
        .set(values)
        .where(
          and(
            eq(tournaments.id, id),
            eq(tournaments.organizationId, organizationId),
          ),
        )
        .returning();

      return updated ?? null;
    } catch (error) {
      mapPgErrorToHttpException(error, {
        unique: 'Tournament slug is already in use',
      });
    }
  }

  async deleteForOrganization(
    id: string,
    organizationId: string,
  ): Promise<boolean> {
    const deleted = await this.db
      .delete(tournaments)
      .where(
        and(
          eq(tournaments.id, id),
          eq(tournaments.organizationId, organizationId),
        ),
      )
      .returning({ id: tournaments.id });

    return deleted.length > 0;
  }

  async listTeamsForSchedule(
    tournamentId: string,
  ): Promise<Array<{ id: string; seed: number | null }>> {
    return this.db
      .select({ id: teams.id, seed: teams.seed })
      .from(teams)
      .where(eq(teams.tournamentId, tournamentId))
      .orderBy(asc(teams.seed), asc(teams.createdAt));
  }

  async getMatchScheduleState(tournamentId: string): Promise<{
    total: number;
    nonScheduled: number;
  }> {
    const [totalRows, lockedRows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(matches)
        .where(eq(matches.tournamentId, tournamentId)),
      this.db
        .select({ total: count() })
        .from(matches)
        .where(
          and(
            eq(matches.tournamentId, tournamentId),
            inArray(matches.status, ['LIVE', 'FINISHED', 'DISPUTED']),
          ),
        ),
    ]);

    return {
      total: Number(totalRows[0]?.total ?? 0),
      nonScheduled: Number(lockedRows[0]?.total ?? 0),
    };
  }

  async persistRoundRobinSchedule(
    tournamentId: string,
    schedule: readonly RoundRobinMatch[],
    replaceScheduled: boolean,
  ): Promise<MatchRow[]> {
    return this.db.transaction(async (tx) => {
      if (replaceScheduled) {
        await tx
          .delete(matches)
          .where(
            and(
              eq(matches.tournamentId, tournamentId),
              eq(matches.status, 'SCHEDULED'),
            ),
          );
      }

      const inserted = await tx
        .insert(matches)
        .values(
          schedule.map((m) => ({
            tournamentId,
            homeTeamId: m.homeTeamId,
            awayTeamId: m.awayTeamId,
            round: m.round,
            leg: m.leg,
            status: 'SCHEDULED' as const,
          })),
        )
        .returning();

      await tx
        .update(tournaments)
        .set({ status: 'IN_PROGRESS', updatedAt: new Date() })
        .where(eq(tournaments.id, tournamentId));

      return inserted;
    });
  }

  async persistKnockoutSchedule(
    tournamentId: string,
    bracket: readonly KnockoutBracketMatch[],
    replaceScheduled: boolean,
  ): Promise<MatchRow[]> {
    return this.db.transaction(async (tx) => {
      if (replaceScheduled) {
        await tx
          .delete(matches)
          .where(
            and(
              eq(matches.tournamentId, tournamentId),
              eq(matches.status, 'SCHEDULED'),
            ),
          );
      }

      // Pass 1: insert all bracket nodes to obtain generated PG18 uuidv7 IDs
      const inserted = await tx
        .insert(matches)
        .values(
          bracket.map((node) => ({
            tournamentId,
            homeTeamId: node.homeTeamId,
            awayTeamId: node.awayTeamId,
            round: node.round,
            leg: 1,
            bracketSlot: node.bracketSlot,
            nextMatchSlot: node.nextMatchSlot,
            status: 'SCHEDULED' as const,
          })),
        )
        .returning();

      // Pass 2: wire each child match's `nextMatchId` to its parent match UUID
      const finalRows: MatchRow[] = [...inserted];
      for (let i = 0; i < bracket.length; i++) {
        const node = bracket[i]!;
        if (node.nextMatchIndex === null) continue;

        const childRow = inserted[i]!;
        const parentRow = inserted[node.nextMatchIndex]!;

        const [updatedChild] = await tx
          .update(matches)
          .set({ nextMatchId: parentRow.id })
          .where(eq(matches.id, childRow.id))
          .returning();

        if (updatedChild) {
          finalRows[i] = updatedChild;
        }
      }

      await tx
        .update(tournaments)
        .set({ status: 'IN_PROGRESS', updatedAt: new Date() })
        .where(eq(tournaments.id, tournamentId));

      return finalRows;
    });
  }
}
