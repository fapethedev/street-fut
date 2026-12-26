import { z } from 'zod';
import { LOCALES } from '../constants/locales.js';
import {
  ARCHIVE_SCOPES,
  IMPORT_FORMATS,
  IMPORT_MODES,
  IMPORT_TARGETS,
  PLAYER_AVAILABILITY_STATUSES,
  SEASON_STATUSES,
} from '../constants/statuses.js';

export const seasonSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Season slug must be lowercase kebab-case alphanumeric',
  );

export const createSeasonSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: seasonSlugSchema,
    startsAt: z.iso.datetime().nullable().optional(),
    endsAt: z.iso.datetime().nullable().optional(),
  })
  .refine(
    (data) =>
      !data.startsAt ||
      !data.endsAt ||
      new Date(data.endsAt).getTime() >= new Date(data.startsAt).getTime(),
    { message: 'endsAt must be after or equal to startsAt', path: ['endsAt'] },
  );
export type CreateSeasonInput = z.infer<typeof createSeasonSchema>;

export const updateSeasonSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: seasonSlugSchema,
    status: z.enum(SEASON_STATUSES),
    startsAt: z.iso.datetime().nullable(),
    endsAt: z.iso.datetime().nullable(),
    archiveLinkedTournaments: z.boolean(),
  })
  .partial()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided',
  });
export type UpdateSeasonInput = z.infer<typeof updateSeasonSchema>;

export const cloneRostersSchema = z.object({
  sourceTournamentId: z.uuid(),
  preserveElo: z.boolean().default(false),
});
export type CloneRostersInput = z.infer<typeof cloneRostersSchema>;

export const requestArchiveSchema = z
  .object({
    scope: z.enum(ARCHIVE_SCOPES),
    tournamentId: z.uuid().optional(),
    seasonId: z.uuid().optional(),
    locale: z.enum(LOCALES).default('fr'),
  })
  .refine(
    (data) =>
      data.scope === 'TOURNAMENT'
        ? Boolean(data.tournamentId)
        : Boolean(data.seasonId),
    {
      message:
        'tournamentId is required for TOURNAMENT archives and seasonId is required for SEASON archives',
    },
  );
export type RequestArchiveInput = z.infer<typeof requestArchiveSchema>;

export const bulkTeamImportRowSchema = z.object({
  teamName: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(1).max(16).nullable().optional(),
  seed: z.coerce.number().int().min(1).max(1024).nullable().optional(),
  eloRating: z.coerce.number().int().min(0).max(5000).optional(),
});
export type BulkTeamImportRow = z.infer<typeof bulkTeamImportRowSchema>;

export const bulkPlayerImportRowSchema = z.object({
  teamName: z.string().trim().min(2).max(120),
  displayName: z.string().trim().min(2).max(120),
  jerseyNumber: z.coerce.number().int().min(0).max(999).nullable().optional(),
  licenseCode: z.string().trim().min(1).max(64).nullable().optional(),
  availabilityStatus: z.enum(PLAYER_AVAILABILITY_STATUSES).optional(),
});
export type BulkPlayerImportRow = z.infer<typeof bulkPlayerImportRowSchema>;

export const bulkColumnMappingSchema = z
  .object({
    teamName: z.string().trim().min(1).optional(),
    shortName: z.string().trim().min(1).optional(),
    seed: z.string().trim().min(1).optional(),
    eloRating: z.string().trim().min(1).optional(),
    displayName: z.string().trim().min(1).optional(),
    jerseyNumber: z.string().trim().min(1).optional(),
    licenseCode: z.string().trim().min(1).optional(),
    availabilityStatus: z.string().trim().min(1).optional(),
  })
  .optional();
export type BulkColumnMapping = z.infer<typeof bulkColumnMappingSchema>;

export const bulkImportRequestSchema = z.object({
  target: z.enum(IMPORT_TARGETS).default('TEAMS_AND_PLAYERS'),
  format: z.enum(IMPORT_FORMATS).default('CSV'),
  fileName: z.string().trim().min(1).max(180),
  /** Base64-encoded CSV or XLSX payload (max ~5 MB decoded). */
  dataBase64: z.string().min(1).max(7_000_000),
  mode: z.enum(IMPORT_MODES).default('UPSERT'),
  skipInvalidRows: z.boolean().default(false),
  columnMapping: bulkColumnMappingSchema,
});
export type BulkImportRequestInput = z.infer<typeof bulkImportRequestSchema>;

export const importTemplateQuerySchema = z.object({
  target: z.enum(IMPORT_TARGETS).default('TEAMS_AND_PLAYERS'),
  format: z.enum(IMPORT_FORMATS).default('CSV'),
});
export type ImportTemplateQuery = z.infer<typeof importTemplateQuerySchema>;

export const exportRosterQuerySchema = z.object({
  format: z.enum(IMPORT_FORMATS).default('CSV'),
});
export type ExportRosterQuery = z.infer<typeof exportRosterQuerySchema>;
