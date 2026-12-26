import { z } from 'zod';
import {
  sportCategorySchema,
  sportRulesConfigPatchSchema,
  sportVariantSchema,
} from '../sports/schemas.js';
import {
  localeSchema,
  paginationQuerySchema,
  tournamentFormatSchema,
  tournamentStatusSchema,
} from './common.js';

export const uuidParamSchema = z.uuid();

export const tournamentSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug must be lowercase kebab-case alphanumeric',
  );

export const createTournamentSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    slug: tournamentSlugSchema,
    seasonId: z.uuid().nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    sportOrGame: z.string().trim().min(2).max(80).default('football'),
    sportCategory: sportCategorySchema.optional(),
    sportVariant: sportVariantSchema.default('football_5v5'),
    rulesConfig: sportRulesConfigPatchSchema.optional(),
    format: tournamentFormatSchema.default('LEAGUE'),
    defaultLocale: localeSchema.default('fr'),
    isDoubleRoundRobin: z.boolean().default(false),
    pointsWin: z.number().int().min(0).max(100).optional(),
    pointsDraw: z.number().int().min(0).max(100).optional(),
    pointsLoss: z.number().int().min(0).max(100).optional(),
    eloKFactor: z.number().int().min(1).max(200).default(32),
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
export type CreateTournamentInput = z.infer<typeof createTournamentSchema>;

export const updateTournamentSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    slug: tournamentSlugSchema,
    seasonId: z.uuid().nullable(),
    description: z.string().trim().max(2000).nullable(),
    sportOrGame: z.string().trim().min(2).max(80),
    sportCategory: sportCategorySchema,
    sportVariant: sportVariantSchema,
    rulesConfig: sportRulesConfigPatchSchema,
    format: tournamentFormatSchema,
    status: tournamentStatusSchema,
    defaultLocale: localeSchema,
    isDoubleRoundRobin: z.boolean(),
    pointsWin: z.number().int().min(0).max(100),
    pointsDraw: z.number().int().min(0).max(100),
    pointsLoss: z.number().int().min(0).max(100),
    eloKFactor: z.number().int().min(1).max(200),
    startsAt: z.iso.datetime().nullable(),
    endsAt: z.iso.datetime().nullable(),
  })
  .partial()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided',
  });
export type UpdateTournamentInput = z.infer<typeof updateTournamentSchema>;

export const TOURNAMENT_SORT_FIELDS = [
  'createdAt',
  'name',
  'status',
  'startsAt',
] as const;
export type TournamentSortField = (typeof TOURNAMENT_SORT_FIELDS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export const listTournamentsQuerySchema = paginationQuerySchema.extend({
  status: tournamentStatusSchema.optional(),
  format: tournamentFormatSchema.optional(),
  sportCategory: sportCategorySchema.optional(),
  sportVariant: sportVariantSchema.optional(),
  seasonId: z.uuid().optional(),
  organizationId: z.string().trim().min(1).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  sortBy: z.enum(TOURNAMENT_SORT_FIELDS).default('createdAt'),
  sortOrder: z.enum(SORT_ORDERS).default('desc'),
});
export type ListTournamentsQuery = z.infer<typeof listTournamentsQuerySchema>;

export const generateScheduleSchema = z.object({
  replaceScheduled: z.boolean().default(false),
});
export type GenerateScheduleInput = z.infer<typeof generateScheduleSchema>;

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(1).max(16).nullable().optional(),
  captainUserId: z.string().trim().min(1).nullable().optional(),
  seed: z.number().int().min(1).max(1024).nullable().optional(),
  eloRating: z.number().int().min(0).max(5000).default(1000),
});
export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    shortName: z.string().trim().min(1).max(16).nullable(),
    captainUserId: z.string().trim().min(1).nullable(),
    seed: z.number().int().min(1).max(1024).nullable(),
    eloRating: z.number().int().min(0).max(5000),
  })
  .partial()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided',
  });
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;

export const createPlayerSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  jerseyNumber: z.number().int().min(0).max(999).nullable().optional(),
  licenseCode: z.string().trim().min(1).max(64).nullable().optional(),
  userId: z.string().trim().min(1).nullable().optional(),
});
export type CreatePlayerInput = z.infer<typeof createPlayerSchema>;

export const updatePlayerSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120),
    jerseyNumber: z.number().int().min(0).max(999).nullable(),
    licenseCode: z.string().trim().min(1).max(64).nullable(),
    userId: z.string().trim().min(1).nullable(),
  })
  .partial()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided',
  });
export type UpdatePlayerInput = z.infer<typeof updatePlayerSchema>;
