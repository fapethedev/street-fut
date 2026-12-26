import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { JOB_QUEUES } from '@street-fut/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { z } from 'zod';
import { DRIZZLE_DB } from '../../../database/database.constants.js';
import type { Database } from '../../../database/database.module.js';
import {
  documents,
  matches,
  matchRecaps,
  players,
  seasonArchives,
  teams,
  tournaments,
} from '../../../database/schema/index.js';
import { JobsService } from '../../jobs/jobs.service.js';
import { StandingsService } from '../../standings/standings.service.js';
import { serializeCsv } from '../parsers/csv-parser.js';
import { buildXlsxBuffer } from '../parsers/spreadsheet.util.js';

const buildArchivePayloadSchema = z.object({
  archiveId: z.uuid(),
});

function sha256Hex(buffer: Buffer | Uint8Array): string {
  return createHash('sha256').update(buffer).digest('hex');
}

@Injectable()
export class BuildArchiveWorker implements OnModuleInit {
  private readonly logger = new Logger(BuildArchiveWorker.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    private readonly jobsService: JobsService,
    private readonly standingsService: StandingsService,
  ) {}

  onModuleInit(): void {
    this.jobsService.registerWorker(
      JOB_QUEUES.BUILD_ARCHIVE,
      async (rawPayload) => {
        const { archiveId } = buildArchivePayloadSchema.parse(rawPayload);
        await this.process(archiveId);
      },
    );
  }

  async process(archiveId: string): Promise<void> {
    const [archive] = await this.db
      .select({
        id: seasonArchives.id,
        organizationId: seasonArchives.organizationId,
        seasonId: seasonArchives.seasonId,
        tournamentId: seasonArchives.tournamentId,
        scope: seasonArchives.scope,
        locale: seasonArchives.locale,
        status: seasonArchives.status,
      })
      .from(seasonArchives)
      .where(eq(seasonArchives.id, archiveId))
      .limit(1);

    if (!archive) {
      this.logger.warn('Archive record not found; skipping job', { archiveId });
      return;
    }
    if (archive.status === 'READY') {
      this.logger.debug('Archive already READY; skipping duplicate job', {
        archiveId,
      });
      return;
    }

    try {
      const targetTournaments =
        archive.scope === 'TOURNAMENT' && archive.tournamentId
          ? await this.db
              .select()
              .from(tournaments)
              .where(
                and(
                  eq(tournaments.id, archive.tournamentId),
                  eq(tournaments.organizationId, archive.organizationId),
                ),
              )
          : archive.seasonId
            ? await this.db
                .select()
                .from(tournaments)
                .where(
                  and(
                    eq(tournaments.seasonId, archive.seasonId),
                    eq(tournaments.organizationId, archive.organizationId),
                  ),
                )
                .orderBy(asc(tournaments.createdAt))
            : [];

      const zipEntries: Zippable = {};
      const manifestFiles: Array<{ path: string; sizeBytes: number; sha256: string }> =
        [];
      const snapshotTournaments: Array<Record<string, unknown>> = [];

      let totalTeams = 0;
      let totalPlayers = 0;
      let totalMatches = 0;
      let totalPdfs = 0;

      const addEntry = (path: string, data: Uint8Array) => {
        zipEntries[path] = data;
        manifestFiles.push({
          path,
          sizeBytes: data.byteLength,
          sha256: sha256Hex(data),
        });
      };

      for (const tour of targetTournaments) {
        const [teamRows, matchRows, standings, scorers, elo, recaps, docRows] =
          await Promise.all([
            this.db
              .select()
              .from(teams)
              .where(eq(teams.tournamentId, tour.id))
              .orderBy(asc(teams.seed), asc(teams.name)),
            this.db
              .select()
              .from(matches)
              .where(eq(matches.tournamentId, tour.id))
              .orderBy(asc(matches.round), asc(matches.leg)),
            this.standingsService.getTournamentStandings(tour.id),
            this.standingsService.getTopScorers(tour.id, 100),
            this.standingsService.getEloRankings(tour.id),
            this.db
              .select()
              .from(matchRecaps)
              .where(eq(matchRecaps.tournamentId, tour.id)),
            this.db
              .select({
                id: documents.id,
                fileName: documents.fileName,
                content: documents.content,
              })
              .from(documents)
              .where(
                and(
                  eq(documents.tournamentId, tour.id),
                  eq(documents.status, 'READY'),
                ),
              ),
          ]);

        const teamIds = teamRows.map((t) => t.id);
        const playerRows =
          teamIds.length > 0
            ? await this.db
                .select()
                .from(players)
                .where(inArray(players.teamId, teamIds))
                .orderBy(asc(players.jerseyNumber), asc(players.displayName))
            : [];
        const teamNameById = new Map(teamRows.map((t) => [t.id, t.name]));

        totalTeams += teamRows.length;
        totalPlayers += playerRows.length;
        totalMatches += matchRows.length;

        const teamsCsv = serializeCsv(
          ['id', 'name', 'shortName', 'seed', 'eloRating'],
          teamRows.map((t) => [t.id, t.name, t.shortName, t.seed, t.eloRating]),
        );
        const playersCsv = serializeCsv(
          ['id', 'team', 'displayName', 'jerseyNumber', 'licenseCode', 'availabilityStatus'],
          playerRows.map((p) => [
            p.id,
            teamNameById.get(p.teamId) ?? '',
            p.displayName,
            p.jerseyNumber,
            p.licenseCode,
            p.availabilityStatus,
          ]),
        );
        const matchesCsv = serializeCsv(
          ['id', 'round', 'leg', 'status', 'homeTeam', 'homeScore', 'awayScore', 'awayTeam', 'finishedAt'],
          matchRows.map((m) => [
            m.id,
            m.round,
            m.leg,
            m.status,
            m.homeTeamId ? (teamNameById.get(m.homeTeamId) ?? '') : '',
            m.homeScore,
            m.awayScore,
            m.awayTeamId ? (teamNameById.get(m.awayTeamId) ?? '') : '',
            m.finishedAt ? m.finishedAt.toISOString() : '',
          ]),
        );
        const standingsCsv = serializeCsv(
          ['position', 'team', 'played', 'won', 'drawn', 'lost', 'goalsFor', 'goalsAgainst', 'goalDifference', 'points'],
          standings.standings.map((s) => [
            s.position,
            s.teamName,
            s.played,
            s.won,
            s.drawn,
            s.lost,
            s.goalsFor,
            s.goalsAgainst,
            s.goalDifference,
            s.points,
          ]),
        );
        const scorersCsv = serializeCsv(
          ['rank', 'player', 'team', 'goals', 'assists', 'yellowCards', 'redCards'],
          scorers.scorers.map((s) => [
            s.rank,
            s.displayName,
            s.teamName,
            s.goals,
            s.assists,
            s.yellowCards,
            s.redCards,
          ]),
        );

        addEntry(`csv/${tour.slug}-teams.csv`, strToU8(teamsCsv));
        addEntry(`csv/${tour.slug}-players.csv`, strToU8(playersCsv));
        addEntry(`csv/${tour.slug}-matches.csv`, strToU8(matchesCsv));
        addEntry(`csv/${tour.slug}-standings.csv`, strToU8(standingsCsv));
        addEntry(`csv/${tour.slug}-scorers.csv`, strToU8(scorersCsv));

        const xlsxBuffer = await buildXlsxBuffer([
          {
            name: 'Standings',
            headers: ['Pos', 'Team', 'Played', 'Won', 'Drawn', 'Lost', 'GF', 'GA', 'GD', 'Pts'],
            rows: standings.standings.map((s) => [
              s.position,
              s.teamName,
              s.played,
              s.won,
              s.drawn,
              s.lost,
              s.goalsFor,
              s.goalsAgainst,
              s.goalDifference,
              s.points,
            ]),
          },
          {
            name: 'Top Scorers',
            headers: ['Rank', 'Player', 'Team', 'Goals', 'Assists', 'Yellow', 'Red'],
            rows: scorers.scorers.map((s) => [
              s.rank,
              s.displayName,
              s.teamName,
              s.goals,
              s.assists,
              s.yellowCards,
              s.redCards,
            ]),
          },
          {
            name: 'ELO',
            headers: ['Rank', 'Team', 'Rating'],
            rows: elo.rankings.map((r) => [r.rank, r.teamName, r.currentElo]),
          },
        ]);
        addEntry(`xlsx/${tour.slug}-summary.xlsx`, new Uint8Array(xlsxBuffer));

        for (const doc of docRows) {
          if (!doc.content) continue;
          const safeDocName = doc.fileName.replaceAll(/[^a-zA-Z0-9._-]/g, '-');
          addEntry(
            `pdfs/${tour.slug}-${doc.id.slice(0, 6)}-${safeDocName}`,
            new Uint8Array(doc.content),
          );
          totalPdfs += 1;
        }

        snapshotTournaments.push({
          id: tour.id,
          name: tour.name,
          slug: tour.slug,
          format: tour.format,
          status: tour.status,
          sportVariant: tour.sportVariant,
          teamsCount: teamRows.length,
          playersCount: playerRows.length,
          matchesCount: matchRows.length,
          standings: standings.standings,
          topScorers: scorers.scorers,
          eloRankings: elo.rankings,
          recaps: recaps.map((r) => ({
            matchId: r.matchId,
            locale: r.locale,
            headline: r.headline,
            summary: r.summary,
          })),
        });
      }

      const generatedAt = new Date();
      const summarySnapshot: Record<string, unknown> = {
        scope: archive.scope,
        locale: archive.locale,
        tournamentsCount: targetTournaments.length,
        teamsCount: totalTeams,
        playersCount: totalPlayers,
        matchesCount: totalMatches,
        pdfsCount: totalPdfs,
        generatedAt: generatedAt.toISOString(),
      };

      const snapshotJson = JSON.stringify(
        {
          version: '1.5.0',
          summary: summarySnapshot,
          tournaments: snapshotTournaments,
        },
        null,
        2,
      );
      addEntry('snapshot.json', strToU8(snapshotJson));

      const manifestJson = JSON.stringify(
        {
          version: '1.5.0',
          archiveId: archive.id,
          scope: archive.scope,
          locale: archive.locale,
          generatedAt: generatedAt.toISOString(),
          files: manifestFiles,
        },
        null,
        2,
      );
      addEntry('manifest.json', strToU8(manifestJson));

      const zipped = Buffer.from(zipSync(zipEntries, { level: 6 }));
      const digest = sha256Hex(zipped);

      await this.db
        .update(seasonArchives)
        .set({
          status: 'READY',
          sizeBytes: zipped.byteLength,
          storageDriver: 'postgres',
          sha256: digest,
          summarySnapshot,
          content: zipped,
          errorMessage: null,
          generatedAt,
          updatedAt: new Date(),
        })
        .where(eq(seasonArchives.id, archive.id));

      this.logger.log('Archive ZIP bundle generated and persisted', {
        archiveId: archive.id,
        sizeBytes: zipped.byteLength,
        tournamentsCount: targetTournaments.length,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Archive build failed';
      await this.db
        .update(seasonArchives)
        .set({
          status: 'FAILED',
          errorMessage: message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(eq(seasonArchives.id, archive.id));
      throw error;
    }
  }
}
