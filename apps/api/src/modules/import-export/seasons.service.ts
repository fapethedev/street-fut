import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  JOB_QUEUES,
  type CloneRostersInput,
  type CreateSeasonInput,
  type RequestArchiveInput,
  type UpdateSeasonInput,
} from '@street-fut/shared';
import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import { mapPgErrorToHttpException } from '../../database/pg-error.util.js';
import {
  auditLogs,
  players,
  seasonArchives,
  seasons,
  teams,
  tournaments,
} from '../../database/schema/index.js';
import { JobsService } from '../jobs/jobs.service.js';
import type {
  CloneRostersResponseDto,
  SeasonArchiveDto,
  SeasonDto,
} from './dto/import-export.dto.js';

type SeasonRow = typeof seasons.$inferSelect;
type ArchiveMetadataRow = Omit<typeof seasonArchives.$inferSelect, 'content'>;

function toSeasonDto(row: SeasonRow, tournamentsCount: number): SeasonDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    slug: row.slug,
    status: row.status,
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    tournamentsCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toArchiveDto(row: ArchiveMetadataRow): SeasonArchiveDto {
  return {
    id: row.id,
    organizationId: row.organizationId,
    seasonId: row.seasonId,
    tournamentId: row.tournamentId,
    scope: row.scope,
    locale: row.locale,
    status: row.status,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    storageDriver: row.storageDriver,
    sha256: row.sha256,
    summarySnapshot: row.summarySnapshot,
    errorMessage: row.errorMessage,
    generatedAt: row.generatedAt ? row.generatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class SeasonsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    @Optional() private readonly jobsService?: JobsService,
  ) {}

  async listSeasons(organizationId: string): Promise<SeasonDto[]> {
    const rows = await this.db
      .select()
      .from(seasons)
      .where(eq(seasons.organizationId, organizationId))
      .orderBy(desc(seasons.createdAt));

    const seasonIds = rows.map((r) => r.id);
    const counts =
      seasonIds.length > 0
        ? await this.db
            .select({
              seasonId: tournaments.seasonId,
              total: count(),
            })
            .from(tournaments)
            .where(inArray(tournaments.seasonId, seasonIds))
            .groupBy(tournaments.seasonId)
        : [];
    const countMap = new Map(
      counts
        .filter((c): c is { seasonId: string; total: number } => Boolean(c.seasonId))
        .map((c) => [c.seasonId, Number(c.total)]),
    );

    return rows.map((row) => toSeasonDto(row, countMap.get(row.id) ?? 0));
  }

  async createSeason(
    organizationId: string,
    input: CreateSeasonInput,
  ): Promise<SeasonDto> {
    try {
      const [created] = await this.db
        .insert(seasons)
        .values({
          organizationId,
          name: input.name,
          slug: input.slug,
          status: 'ACTIVE',
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          endsAt: input.endsAt ? new Date(input.endsAt) : null,
        })
        .returning();
      return toSeasonDto(created!, 0);
    } catch (error) {
      mapPgErrorToHttpException(error, {
        unique: `Season slug "${input.slug}" already exists in this organization`,
      });
    }
  }

  async updateSeason(
    seasonId: string,
    organizationId: string,
    actorUserId: string,
    input: UpdateSeasonInput,
  ): Promise<SeasonDto> {
    const [existing] = await this.db
      .select()
      .from(seasons)
      .where(
        and(eq(seasons.id, seasonId), eq(seasons.organizationId, organizationId)),
      )
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Season not found');
    }

    const now = new Date();
    const updated = await this.db.transaction(async (tx) => {
      const values: Partial<typeof seasons.$inferInsert> = {
        updatedAt: now,
      };
      if (input.name !== undefined) values.name = input.name;
      if (input.slug !== undefined) values.slug = input.slug;
      if (input.startsAt !== undefined) {
        values.startsAt = input.startsAt ? new Date(input.startsAt) : null;
      }
      if (input.endsAt !== undefined) {
        values.endsAt = input.endsAt ? new Date(input.endsAt) : null;
      }
      if (input.status !== undefined) {
        values.status = input.status;
        values.archivedAt = input.status === 'ARCHIVED' ? now : null;
      }

      try {
        const [row] = await tx
          .update(seasons)
          .set(values)
          .where(
            and(
              eq(seasons.id, seasonId),
              eq(seasons.organizationId, organizationId),
            ),
          )
          .returning();

        if (input.status === 'ARCHIVED' && input.archiveLinkedTournaments) {
          await tx
            .update(tournaments)
            .set({ status: 'ARCHIVED', updatedAt: now })
            .where(
              and(
                eq(tournaments.seasonId, seasonId),
                eq(tournaments.organizationId, organizationId),
              ),
            );
        }

        if (input.status === 'ARCHIVED' && existing.status !== 'ARCHIVED') {
          await tx.insert(auditLogs).values({
            organizationId,
            actorUserId,
            entityType: 'season',
            entityId: seasonId,
            action: 'SEASON_ARCHIVED',
            beforeState: { status: existing.status },
            afterState: {
              status: 'ARCHIVED',
              archiveLinkedTournaments: Boolean(input.archiveLinkedTournaments),
            },
            reason: 'Season archived by organizer',
          });
        }

        return row!;
      } catch (error) {
        mapPgErrorToHttpException(error, {
          unique: 'Season slug already exists in this organization',
        });
      }
    });

    const [tCount] = await this.db
      .select({ total: count() })
      .from(tournaments)
      .where(eq(tournaments.seasonId, seasonId));

    return toSeasonDto(updated, Number(tCount?.total ?? 0));
  }

  async cloneRosters(
    targetTournamentId: string,
    organizationId: string,
    actorUserId: string,
    input: CloneRostersInput,
  ): Promise<CloneRostersResponseDto> {
    if (targetTournamentId === input.sourceTournamentId) {
      throw new BadRequestException(
        'Source and target tournaments must be different',
      );
    }

    const [sourceTour, targetTour] = await Promise.all([
      this.db
        .select({ id: tournaments.id, name: tournaments.name })
        .from(tournaments)
        .where(
          and(
            eq(tournaments.id, input.sourceTournamentId),
            eq(tournaments.organizationId, organizationId),
          ),
        )
        .limit(1)
        .then((r) => r[0]),
      this.db
        .select({
          id: tournaments.id,
          slug: tournaments.slug,
          name: tournaments.name,
        })
        .from(tournaments)
        .where(
          and(
            eq(tournaments.id, targetTournamentId),
            eq(tournaments.organizationId, organizationId),
          ),
        )
        .limit(1)
        .then((r) => r[0]),
    ]);

    if (!sourceTour || !targetTour) {
      throw new NotFoundException(
        'Source or target tournament not found in active organization',
      );
    }

    const result = await this.db.transaction(async (tx) => {
      const sourceTeams = await tx
        .select()
        .from(teams)
        .where(eq(teams.tournamentId, sourceTour.id))
        .orderBy(asc(teams.seed), asc(teams.name));

      const existingTargetTeams = await tx
        .select({ name: teams.name })
        .from(teams)
        .where(eq(teams.tournamentId, targetTour.id));
      const existingNames = new Set(
        existingTargetTeams.map((t) => t.name.trim().toLowerCase()),
      );

      const sourceTeamIds = sourceTeams.map((t) => t.id);
      const sourcePlayers =
        sourceTeamIds.length > 0
          ? await tx
              .select()
              .from(players)
              .where(inArray(players.teamId, sourceTeamIds))
              .orderBy(asc(players.jerseyNumber), asc(players.displayName))
          : [];
      const playersBySourceTeam = new Map<string, typeof sourcePlayers>();
      for (const p of sourcePlayers) {
        const list = playersBySourceTeam.get(p.teamId) ?? [];
        list.push(p);
        playersBySourceTeam.set(p.teamId, list);
      }

      let teamsCloned = 0;
      let teamsSkipped = 0;
      let playersCloned = 0;

      for (const srcTeam of sourceTeams) {
        if (existingNames.has(srcTeam.name.trim().toLowerCase())) {
          teamsSkipped += 1;
          continue;
        }

        const [newTeam] = await tx
          .insert(teams)
          .values({
            tournamentId: targetTour.id,
            captainUserId: srcTeam.captainUserId,
            name: srcTeam.name,
            shortName: srcTeam.shortName,
            seed: srcTeam.seed,
            eloRating: input.preserveElo ? srcTeam.eloRating : 1000,
          })
          .returning();

        teamsCloned += 1;
        const roster = playersBySourceTeam.get(srcTeam.id) ?? [];
        if (roster.length > 0) {
          await tx.insert(players).values(
            roster.map((p) => ({
              teamId: newTeam!.id,
              userId: p.userId,
              displayName: p.displayName,
              jerseyNumber: p.jerseyNumber,
              licenseCode: p.licenseCode,
              // Past-season suspensions/injuries never carry over to a cloned season roster
              availabilityStatus: 'AVAILABLE' as const,
              availabilityNote: null,
            })),
          );
          playersCloned += roster.length;
        }
      }

      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId,
        entityType: 'tournament',
        entityId: targetTour.id,
        action: 'ROSTERS_CLONED',
        beforeState: { sourceTournamentId: sourceTour.id },
        afterState: {
          teamsCloned,
          teamsSkipped,
          playersCloned,
          preserveElo: input.preserveElo,
          resetAvailabilityToAvailable: true,
        },
        reason: `Cloned rosters from ${sourceTour.name}`,
      });

      return { teamsCloned, teamsSkipped, playersCloned };
    });

    await this.jobsService
      ?.send(JOB_QUEUES.REVALIDATE_CACHE, {
        tournamentId: targetTour.id,
        tournamentSlug: targetTour.slug,
      })
      .catch(() => undefined);

    return {
      sourceTournamentId: sourceTour.id,
      targetTournamentId: targetTour.id,
      ...result,
      preserveElo: input.preserveElo,
    };
  }

  async requestArchive(
    organizationId: string,
    actorUserId: string,
    input: RequestArchiveInput,
  ): Promise<SeasonArchiveDto> {
    let baseSlug = 'archive';
    let seasonId: string | null = null;
    let tournamentId: string | null = null;

    if (input.scope === 'TOURNAMENT') {
      const [tour] = await this.db
        .select({
          id: tournaments.id,
          slug: tournaments.slug,
          seasonId: tournaments.seasonId,
        })
        .from(tournaments)
        .where(
          and(
            eq(tournaments.id, input.tournamentId!),
            eq(tournaments.organizationId, organizationId),
          ),
        )
        .limit(1);
      if (!tour) {
        throw new NotFoundException('Tournament not found');
      }
      tournamentId = tour.id;
      seasonId = tour.seasonId;
      baseSlug = tour.slug;
    } else {
      const [season] = await this.db
        .select({ id: seasons.id, slug: seasons.slug })
        .from(seasons)
        .where(
          and(
            eq(seasons.id, input.seasonId!),
            eq(seasons.organizationId, organizationId),
          ),
        )
        .limit(1);
      if (!season) {
        throw new NotFoundException('Season not found');
      }
      seasonId = season.id;
      baseSlug = `season-${season.slug}`;
    }

    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `${baseSlug}-archive-${stamp}-${input.locale}.zip`.replaceAll(
      /[^a-zA-Z0-9._-]/g,
      '-',
    );

    const [created] = await this.db
      .insert(seasonArchives)
      .values({
        organizationId,
        seasonId,
        tournamentId,
        scope: input.scope,
        locale: input.locale,
        status: 'PENDING',
        fileName,
        mimeType: 'application/zip',
        sizeBytes: 0,
        storageDriver: 'postgres',
        requestedByUserId: actorUserId,
      })
      .returning({
        id: seasonArchives.id,
        organizationId: seasonArchives.organizationId,
        seasonId: seasonArchives.seasonId,
        tournamentId: seasonArchives.tournamentId,
        scope: seasonArchives.scope,
        locale: seasonArchives.locale,
        status: seasonArchives.status,
        fileName: seasonArchives.fileName,
        mimeType: seasonArchives.mimeType,
        sizeBytes: seasonArchives.sizeBytes,
        storageDriver: seasonArchives.storageDriver,
        storageKey: seasonArchives.storageKey,
        sha256: seasonArchives.sha256,
        summarySnapshot: seasonArchives.summarySnapshot,
        errorMessage: seasonArchives.errorMessage,
        requestedByUserId: seasonArchives.requestedByUserId,
        generatedAt: seasonArchives.generatedAt,
        createdAt: seasonArchives.createdAt,
        updatedAt: seasonArchives.updatedAt,
      });

    await this.jobsService?.send(
      JOB_QUEUES.BUILD_ARCHIVE,
      { archiveId: created!.id },
      { singletonKey: `archive:${created!.id}` },
    );

    return toArchiveDto(created!);
  }

  async listArchives(organizationId: string): Promise<SeasonArchiveDto[]> {
    const rows = await this.db
      .select({
        id: seasonArchives.id,
        organizationId: seasonArchives.organizationId,
        seasonId: seasonArchives.seasonId,
        tournamentId: seasonArchives.tournamentId,
        scope: seasonArchives.scope,
        locale: seasonArchives.locale,
        status: seasonArchives.status,
        fileName: seasonArchives.fileName,
        mimeType: seasonArchives.mimeType,
        sizeBytes: seasonArchives.sizeBytes,
        storageDriver: seasonArchives.storageDriver,
        storageKey: seasonArchives.storageKey,
        sha256: seasonArchives.sha256,
        summarySnapshot: seasonArchives.summarySnapshot,
        errorMessage: seasonArchives.errorMessage,
        requestedByUserId: seasonArchives.requestedByUserId,
        generatedAt: seasonArchives.generatedAt,
        createdAt: seasonArchives.createdAt,
        updatedAt: seasonArchives.updatedAt,
      })
      .from(seasonArchives)
      .where(eq(seasonArchives.organizationId, organizationId))
      .orderBy(desc(seasonArchives.createdAt))
      .limit(100);

    return rows.map(toArchiveDto);
  }

  async getArchiveForDownload(
    archiveId: string,
    organizationId: string,
  ): Promise<{
    fileName: string;
    mimeType: string;
    sha256: string | null;
    content: Buffer;
  }> {
    const [row] = await this.db
      .select({
        id: seasonArchives.id,
        status: seasonArchives.status,
        fileName: seasonArchives.fileName,
        mimeType: seasonArchives.mimeType,
        sha256: seasonArchives.sha256,
        content: seasonArchives.content,
      })
      .from(seasonArchives)
      .where(
        and(
          eq(seasonArchives.id, archiveId),
          eq(seasonArchives.organizationId, organizationId),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException('Archive not found');
    }
    if (row.status !== 'READY' || !row.content) {
      throw new BadRequestException('Archive is not ready for download yet');
    }

    return {
      fileName: row.fileName,
      mimeType: row.mimeType,
      sha256: row.sha256,
      content: row.content,
    };
  }
}
