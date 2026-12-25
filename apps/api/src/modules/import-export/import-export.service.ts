import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  bulkPlayerImportRowSchema,
  bulkTeamImportRowSchema,
  JOB_QUEUES,
  type AppLocale,
  type BulkColumnMapping,
  type BulkImportRequestInput,
  type BulkPlayerImportRow,
  type BulkTeamImportRow,
  type ImportFormat,
  type ImportRowStatus,
  type ImportTarget,
} from '@street-fut/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  auditLogs,
  players,
  teams,
  tournaments,
} from '../../database/schema/index.js';
import { JobsService } from '../jobs/jobs.service.js';
import type {
  BulkImportCommitResponseDto,
  BulkImportPreviewResponseDto,
  BulkImportPreviewRowDto,
} from './dto/import-export.dto.js';
import { serializeCsv } from './parsers/csv-parser.js';
import {
  buildXlsxBuffer,
  parseTabularFile,
  suggestColumnMapping,
} from './parsers/spreadsheet.util.js';

interface ValidatedImportRow {
  rowNumber: number;
  status: ImportRowStatus;
  team?: BulkTeamImportRow;
  player?: BulkPlayerImportRow;
  teamName: string | null;
  displayName: string | null;
  jerseyNumber: number | null;
  errors: string[];
  raw: Record<string, string>;
}

function getMappedValue(
  raw: Record<string, string>,
  columnName: string | undefined,
): string | undefined {
  if (!columnName) return undefined;
  const val = raw[columnName];
  if (val === undefined) return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function decodeBase64Strict(dataBase64: string): Buffer {
  const cleaned = dataBase64.includes(',')
    ? dataBase64.slice(dataBase64.indexOf(',') + 1)
    : dataBase64;
  return Buffer.from(cleaned.trim(), 'base64');
}

function formatZodIssues(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): string[] {
  return issues.map((issue) => {
    const field = issue.path.length > 0 ? issue.path.join('.') : 'row';
    return `${field}: ${issue.message}`;
  });
}

@Injectable()
export class ImportExportService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: Database,
    @Optional() private readonly jobsService?: JobsService,
  ) {}

  private async requireTournamentForOrg(
    tournamentId: string,
    organizationId: string,
  ) {
    const [tour] = await this.db
      .select({
        id: tournaments.id,
        slug: tournaments.slug,
        name: tournaments.name,
        organizationId: tournaments.organizationId,
      })
      .from(tournaments)
      .where(
        and(
          eq(tournaments.id, tournamentId),
          eq(tournaments.organizationId, organizationId),
        ),
      )
      .limit(1);

    if (!tour) {
      throw new NotFoundException('Tournament not found');
    }
    return tour;
  }

  async buildTemplate(
    target: ImportTarget,
    format: ImportFormat,
    locale: AppLocale,
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const isFr = locale === 'fr';
    const headers =
      target === 'TEAMS'
        ? isFr
          ? ['equipe', 'sigle', 'seed', 'elo']
          : ['teamName', 'shortName', 'seed', 'eloRating']
        : target === 'PLAYERS'
          ? isFr
            ? ['equipe', 'joueur', 'maillot', 'licence', 'disponibilite']
            : [
                'teamName',
                'displayName',
                'jerseyNumber',
                'licenseCode',
                'availabilityStatus',
              ]
          : isFr
            ? [
                'equipe',
                'sigle',
                'seed',
                'elo',
                'joueur',
                'maillot',
                'licence',
                'disponibilite',
              ]
            : [
                'teamName',
                'shortName',
                'seed',
                'eloRating',
                'displayName',
                'jerseyNumber',
                'licenseCode',
                'availabilityStatus',
              ];

    const sampleRows =
      target === 'TEAMS'
        ? [
            ['FC Bastille', 'BAS', 1, 1050],
            ['AS Nation', 'NAT', 2, 1000],
          ]
        : target === 'PLAYERS'
          ? [
              ['FC Bastille', 'Yanis Moreau', 9, 'LIC-2026-001', 'AVAILABLE'],
              ['FC Bastille', 'Nadia Benali', 10, 'LIC-2026-002', 'AVAILABLE'],
            ]
          : [
              [
                'FC Bastille',
                'BAS',
                1,
                1050,
                'Yanis Moreau',
                9,
                'LIC-2026-001',
                'AVAILABLE',
              ],
              [
                'AS Nation',
                'NAT',
                2,
                1000,
                'Lina Haddad',
                7,
                'LIC-2026-002',
                'AVAILABLE',
              ],
            ];

    const slugTarget = target.toLowerCase().replaceAll('_', '-');
    if (format === 'XLSX') {
      const buffer = await buildXlsxBuffer([
        {
          name: isFr ? 'Modele' : 'Template',
          headers,
          rows: sampleRows,
        },
      ]);
      return {
        buffer,
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `street-fut-template-${slugTarget}-${locale}.xlsx`,
      };
    }

    const csv = serializeCsv(headers, sampleRows, ';', true);
    return {
      buffer: Buffer.from(csv, 'utf8'),
      mimeType: 'text/csv; charset=utf-8',
      fileName: `street-fut-template-${slugTarget}-${locale}.csv`,
    };
  }

  private async evaluateImportRows(
    tournamentId: string,
    input: BulkImportRequestInput,
  ): Promise<{
    headers: string[];
    suggestedMapping: NonNullable<BulkColumnMapping>;
    appliedMapping: NonNullable<BulkColumnMapping>;
    validatedRows: ValidatedImportRow[];
    teamsDetected: number;
    playersDetected: number;
  }> {
    const buffer = decodeBase64Strict(input.dataBase64);
    const parsed = await parseTabularFile(buffer, input.format);
    const suggestedMapping = suggestColumnMapping(parsed.headers);
    const appliedMapping: NonNullable<BulkColumnMapping> = {
      ...suggestedMapping,
      ...input.columnMapping,
    };

    const existingTeams = await this.db
      .select({
        id: teams.id,
        name: teams.name,
      })
      .from(teams)
      .where(eq(teams.tournamentId, tournamentId));
    const existingTeamIds = existingTeams.map((t) => t.id);
    const existingTeamNames = new Map(
      existingTeams.map((t) => [t.name.trim().toLowerCase(), t]),
    );

    const existingPlayers =
      existingTeamIds.length > 0
        ? await this.db
            .select({
              id: players.id,
              teamId: players.teamId,
              displayName: players.displayName,
              jerseyNumber: players.jerseyNumber,
            })
            .from(players)
            .where(inArray(players.teamId, existingTeamIds))
        : [];

    const existingJerseyKeys = new Set<string>();
    const existingPlayerKeys = new Set<string>();
    const teamNameById = new Map(
      existingTeams.map((t) => [t.id, t.name.trim().toLowerCase()]),
    );
    for (const p of existingPlayers) {
      const teamKey = teamNameById.get(p.teamId);
      if (!teamKey) continue;
      existingPlayerKeys.add(`${teamKey}::${p.displayName.trim().toLowerCase()}`);
      if (p.jerseyNumber !== null) {
        existingJerseyKeys.add(`${teamKey}::${p.jerseyNumber}`);
      }
    }

    const seenTeamNamesInFile = new Set<string>();
    const seenJerseysInFile = new Set<string>();
    const seenPlayersInFile = new Set<string>();
    const validatedRows: ValidatedImportRow[] = [];

    for (let i = 0; i < parsed.rows.length; i += 1) {
      const cells = parsed.rows[i]!;
      const raw: Record<string, string> = {};
      for (let c = 0; c < parsed.headers.length; c += 1) {
        const header = parsed.headers[c]!;
        if (!header) continue;
        raw[header] = cells[c] ?? '';
      }

      const rowNumber = i + 2;
      const errors: string[] = [];
      let status: ImportRowStatus = 'VALID';

      const teamNameVal = getMappedValue(raw, appliedMapping.teamName);
      const shortNameVal = getMappedValue(raw, appliedMapping.shortName);
      const seedVal = getMappedValue(raw, appliedMapping.seed);
      const eloVal = getMappedValue(raw, appliedMapping.eloRating);
      const displayNameVal = getMappedValue(raw, appliedMapping.displayName);
      const jerseyVal = getMappedValue(raw, appliedMapping.jerseyNumber);
      const licenseVal = getMappedValue(raw, appliedMapping.licenseCode);
      const availVal = getMappedValue(raw, appliedMapping.availabilityStatus);

      let validTeam: BulkTeamImportRow | undefined;
      let validPlayer: BulkPlayerImportRow | undefined;

      const teamParsed = bulkTeamImportRowSchema.safeParse({
        teamName: teamNameVal ?? '',
        shortName: shortNameVal ?? null,
        seed: seedVal === undefined ? null : seedVal,
        eloRating: eloVal === undefined ? undefined : eloVal,
      });

      if (!teamParsed.success) {
        errors.push(...formatZodIssues(teamParsed.error.issues));
      } else {
        validTeam = teamParsed.data;
      }

      const teamKey = validTeam?.teamName.trim().toLowerCase() ?? null;
      const includesPlayers =
        input.target === 'PLAYERS' ||
        (input.target === 'TEAMS_AND_PLAYERS' &&
          (displayNameVal !== undefined ||
            jerseyVal !== undefined ||
            licenseVal !== undefined));

      if (input.target === 'TEAMS' && teamKey) {
        if (seenTeamNamesInFile.has(teamKey)) {
          status = 'DUPLICATE';
          errors.push(`Duplicate team "${validTeam!.teamName}" inside file`);
        } else if (
          input.mode === 'CREATE_ONLY' &&
          existingTeamNames.has(teamKey)
        ) {
          status = 'DUPLICATE';
          errors.push(`Team "${validTeam!.teamName}" already exists`);
        }
        seenTeamNamesInFile.add(teamKey);
      } else if (teamKey) {
        seenTeamNamesInFile.add(teamKey);
      }

      if (includesPlayers) {
        const playerParsed = bulkPlayerImportRowSchema.safeParse({
          teamName: teamNameVal ?? '',
          displayName: displayNameVal ?? '',
          jerseyNumber: jerseyVal === undefined ? null : jerseyVal,
          licenseCode: licenseVal ?? null,
          availabilityStatus: availVal?.toUpperCase(),
        });
        if (!playerParsed.success) {
          errors.push(...formatZodIssues(playerParsed.error.issues));
        } else {
          validPlayer = playerParsed.data;
          const pTeamKey = validPlayer.teamName.trim().toLowerCase();
          const pKey = `${pTeamKey}::${validPlayer.displayName.trim().toLowerCase()}`;

          if (seenPlayersInFile.has(pKey)) {
            status = 'DUPLICATE';
            errors.push(
              `Duplicate player "${validPlayer.displayName}" in team "${validPlayer.teamName}"`,
            );
          } else if (
            input.mode === 'CREATE_ONLY' &&
            existingPlayerKeys.has(pKey)
          ) {
            status = 'DUPLICATE';
            errors.push(
              `Player "${validPlayer.displayName}" already exists in "${validPlayer.teamName}"`,
            );
          }
          seenPlayersInFile.add(pKey);

          if (validPlayer.jerseyNumber !== null && validPlayer.jerseyNumber !== undefined) {
            const jKey = `${pTeamKey}::${validPlayer.jerseyNumber}`;
            if (seenJerseysInFile.has(jKey)) {
              status = 'DUPLICATE';
              errors.push(
                `Duplicate jersey #${validPlayer.jerseyNumber} in team "${validPlayer.teamName}"`,
              );
            } else if (
              input.mode === 'CREATE_ONLY' &&
              existingJerseyKeys.has(jKey)
            ) {
              status = 'DUPLICATE';
              errors.push(
                `Jersey #${validPlayer.jerseyNumber} already used in "${validPlayer.teamName}"`,
              );
            }
            seenJerseysInFile.add(jKey);
          }
        }
      }

      if (input.target === 'PLAYERS' && teamKey && !existingTeamNames.has(teamKey)) {
        errors.push(
          `Team "${validTeam?.teamName ?? teamNameVal ?? ''}" does not exist in this tournament (use TEAMS_AND_PLAYERS to auto-create)`,
        );
      }

      if (errors.length > 0 && status !== 'DUPLICATE') {
        status = 'ERROR';
      }

      validatedRows.push({
        rowNumber,
        status,
        team: validTeam,
        player: validPlayer,
        teamName: validTeam?.teamName ?? teamNameVal ?? null,
        displayName: validPlayer?.displayName ?? displayNameVal ?? null,
        jerseyNumber: validPlayer?.jerseyNumber ?? null,
        errors,
        raw,
      });
    }

    const playersDetected = validatedRows.filter(
      (r) => r.status === 'VALID' && Boolean(r.player),
    ).length;

    return {
      headers: parsed.headers,
      suggestedMapping,
      appliedMapping,
      validatedRows,
      teamsDetected: seenTeamNamesInFile.size,
      playersDetected,
    };
  }

  async previewImport(
    tournamentId: string,
    organizationId: string,
    input: BulkImportRequestInput,
  ): Promise<BulkImportPreviewResponseDto> {
    await this.requireTournamentForOrg(tournamentId, organizationId);
    const evaluation = await this.evaluateImportRows(tournamentId, input);

    const rows: BulkImportPreviewRowDto[] = evaluation.validatedRows.map(
      (row) => ({
        rowNumber: row.rowNumber,
        status: row.status,
        teamName: row.teamName,
        displayName: row.displayName,
        jerseyNumber: row.jerseyNumber,
        errors: row.errors,
        raw: row.raw,
      }),
    );

    const validRows = rows.filter((r) => r.status === 'VALID').length;
    const duplicateRows = rows.filter((r) => r.status === 'DUPLICATE').length;
    const errorRows = rows.filter((r) => r.status === 'ERROR').length;

    return {
      target: input.target,
      format: input.format,
      mode: input.mode,
      headers: evaluation.headers,
      suggestedMapping: evaluation.suggestedMapping,
      appliedMapping: evaluation.appliedMapping,
      summary: {
        totalRows: rows.length,
        validRows,
        duplicateRows,
        errorRows,
        teamsDetected: evaluation.teamsDetected,
        playersDetected: evaluation.playersDetected,
      },
      rows: rows.slice(0, 200),
    };
  }

  async commitImport(
    tournamentId: string,
    organizationId: string,
    actorUserId: string,
    input: BulkImportRequestInput,
  ): Promise<BulkImportCommitResponseDto> {
    const tour = await this.requireTournamentForOrg(
      tournamentId,
      organizationId,
    );
    const evaluation = await this.evaluateImportRows(tournamentId, input);

    const invalidRows = evaluation.validatedRows.filter(
      (r) => r.status !== 'VALID',
    );
    if (invalidRows.length > 0 && !input.skipInvalidRows) {
      throw new BadRequestException(
        `Import contains ${invalidRows.length} invalid or duplicate row(s). Fix them or enable skipInvalidRows.`,
      );
    }

    const rowsToImport = evaluation.validatedRows.filter(
      (r) => r.status === 'VALID',
    );
    if (rowsToImport.length === 0) {
      return {
        tournamentId,
        teamsCreated: 0,
        teamsUpdated: 0,
        playersCreated: 0,
        playersUpdated: 0,
        rowsSkipped: invalidRows.length,
      };
    }

    const counts = await this.db.transaction(async (tx) => {
      const existingTeams = await tx
        .select()
        .from(teams)
        .where(eq(teams.tournamentId, tournamentId));
      const teamMap = new Map(
        existingTeams.map((t) => [t.name.trim().toLowerCase(), t]),
      );

      let teamsCreated = 0;
      let teamsUpdated = 0;
      let playersCreated = 0;
      let playersUpdated = 0;

      // 1. Upsert/create unique teams first
      for (const row of rowsToImport) {
        if (!row.team) continue;
        const key = row.team.teamName.trim().toLowerCase();
        const existing = teamMap.get(key);

        if (!existing && input.target !== 'PLAYERS') {
          const [created] = await tx
            .insert(teams)
            .values({
              tournamentId,
              name: row.team.teamName,
              shortName: row.team.shortName ?? null,
              seed: row.team.seed ?? null,
              eloRating: row.team.eloRating ?? 1000,
            })
            .returning();
          teamMap.set(key, created!);
          teamsCreated += 1;
        } else if (existing && input.mode === 'UPSERT' && input.target !== 'PLAYERS') {
          const patch: Partial<typeof teams.$inferInsert> = {};
          if (row.team.shortName !== undefined && row.team.shortName !== null) {
            patch.shortName = row.team.shortName;
          }
          if (row.team.seed !== undefined && row.team.seed !== null) {
            patch.seed = row.team.seed;
          }
          if (row.team.eloRating !== undefined) {
            patch.eloRating = row.team.eloRating;
          }
          if (Object.keys(patch).length > 0) {
            patch.updatedAt = new Date();
            await tx.update(teams).set(patch).where(eq(teams.id, existing.id));
            teamsUpdated += 1;
          }
        }
      }

      // 2. Load existing players for UPSERT matching
      const allTeamIds = Array.from(teamMap.values()).map((t) => t.id);
      const existingPlayers =
        allTeamIds.length > 0
          ? await tx
              .select()
              .from(players)
              .where(inArray(players.teamId, allTeamIds))
          : [];
      const playerByTeamName = new Map(
        existingPlayers.map((p) => [
          `${p.teamId}::${p.displayName.trim().toLowerCase()}`,
          p,
        ]),
      );

      for (const row of rowsToImport) {
        if (!row.player) continue;
        const targetTeam = teamMap.get(row.player.teamName.trim().toLowerCase());
        if (!targetTeam) continue;

        const pKey = `${targetTeam.id}::${row.player.displayName.trim().toLowerCase()}`;
        const existingPlayer = playerByTeamName.get(pKey);

        if (!existingPlayer) {
          const [created] = await tx
            .insert(players)
            .values({
              teamId: targetTeam.id,
              displayName: row.player.displayName,
              jerseyNumber: row.player.jerseyNumber ?? null,
              licenseCode: row.player.licenseCode ?? null,
              availabilityStatus: row.player.availabilityStatus ?? 'AVAILABLE',
            })
            .returning();
          playerByTeamName.set(pKey, created!);
          playersCreated += 1;
        } else if (input.mode === 'UPSERT') {
          const patch: Partial<typeof players.$inferInsert> = {
            updatedAt: new Date(),
          };
          if (
            row.player.jerseyNumber !== undefined &&
            row.player.jerseyNumber !== null
          ) {
            patch.jerseyNumber = row.player.jerseyNumber;
          }
          if (
            row.player.licenseCode !== undefined &&
            row.player.licenseCode !== null
          ) {
            patch.licenseCode = row.player.licenseCode;
          }
          if (row.player.availabilityStatus !== undefined) {
            patch.availabilityStatus = row.player.availabilityStatus;
          }
          await tx
            .update(players)
            .set(patch)
            .where(eq(players.id, existingPlayer.id));
          playersUpdated += 1;
        }
      }

      await tx.insert(auditLogs).values({
        organizationId,
        actorUserId,
        entityType: 'tournament',
        entityId: tournamentId,
        action: 'BULK_IMPORT_COMMITTED',
        beforeState: null,
        afterState: {
          fileName: input.fileName,
          target: input.target,
          format: input.format,
          mode: input.mode,
          teamsCreated,
          teamsUpdated,
          playersCreated,
          playersUpdated,
          rowsSkipped: invalidRows.length,
        },
        reason: `Bulk ${input.format} import from ${input.fileName}`,
      });

      return {
        teamsCreated,
        teamsUpdated,
        playersCreated,
        playersUpdated,
      };
    });

    await this.jobsService
      ?.send(JOB_QUEUES.REVALIDATE_CACHE, {
        tournamentId: tour.id,
        tournamentSlug: tour.slug,
      })
      .catch(() => undefined);

    return {
      tournamentId,
      ...counts,
      rowsSkipped: invalidRows.length,
    };
  }

  async exportRoster(
    tournamentId: string,
    organizationId: string,
    format: ImportFormat,
    locale: AppLocale,
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const tour = await this.requireTournamentForOrg(
      tournamentId,
      organizationId,
    );
    const isFr = locale === 'fr';

    const teamRows = await this.db
      .select()
      .from(teams)
      .where(eq(teams.tournamentId, tournamentId))
      .orderBy(asc(teams.seed), asc(teams.name));
    const teamIds = teamRows.map((t) => t.id);

    const playerRows =
      teamIds.length > 0
        ? await this.db
            .select()
            .from(players)
            .where(inArray(players.teamId, teamIds))
            .orderBy(asc(players.jerseyNumber), asc(players.displayName))
        : [];
    const teamById = new Map(teamRows.map((t) => [t.id, t]));

    if (format === 'XLSX') {
      const buffer = await buildXlsxBuffer([
        {
          name: isFr ? 'Equipes' : 'Teams',
          headers: isFr
            ? ['equipe', 'sigle', 'seed', 'elo']
            : ['teamName', 'shortName', 'seed', 'eloRating'],
          rows: teamRows.map((t) => [
            t.name,
            t.shortName ?? '',
            t.seed,
            t.eloRating,
          ]),
        },
        {
          name: isFr ? 'Joueurs' : 'Players',
          headers: isFr
            ? ['equipe', 'joueur', 'maillot', 'licence', 'disponibilite']
            : [
                'teamName',
                'displayName',
                'jerseyNumber',
                'licenseCode',
                'availabilityStatus',
              ],
          rows: playerRows.map((p) => [
            teamById.get(p.teamId)?.name ?? '',
            p.displayName,
            p.jerseyNumber,
            p.licenseCode ?? '',
            p.availabilityStatus,
          ]),
        },
      ]);
      return {
        buffer,
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `${tour.slug}-roster.xlsx`,
      };
    }

    const headers = isFr
      ? [
          'equipe',
          'sigle',
          'seed',
          'elo',
          'joueur',
          'maillot',
          'licence',
          'disponibilite',
        ]
      : [
          'teamName',
          'shortName',
          'seed',
          'eloRating',
          'displayName',
          'jerseyNumber',
          'licenseCode',
          'availabilityStatus',
        ];

    const rows: Array<Array<string | number | null>> = [];
    const teamsWithPlayers = new Set<string>();
    for (const p of playerRows) {
      const t = teamById.get(p.teamId);
      if (!t) continue;
      teamsWithPlayers.add(t.id);
      rows.push([
        t.name,
        t.shortName ?? '',
        t.seed,
        t.eloRating,
        p.displayName,
        p.jerseyNumber,
        p.licenseCode ?? '',
        p.availabilityStatus,
      ]);
    }
    for (const t of teamRows) {
      if (teamsWithPlayers.has(t.id)) continue;
      rows.push([t.name, t.shortName ?? '', t.seed, t.eloRating, '', null, '', '']);
    }

    return {
      buffer: Buffer.from(serializeCsv(headers, rows, ';', true), 'utf8'),
      mimeType: 'text/csv; charset=utf-8',
      fileName: `${tour.slug}-roster.csv`,
    };
  }
}
