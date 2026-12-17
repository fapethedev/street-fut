import { z } from 'zod';
import {
  LOCALES,
  MATCH_EVENT_TYPES,
  MATCH_STATUSES,
  ORG_ROLES,
  PLATFORM_ROLES,
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
} from '../constants/index.js';

export const localeSchema = z.enum(LOCALES);
export const matchStatusSchema = z.enum(MATCH_STATUSES);
export const tournamentFormatSchema = z.enum(TOURNAMENT_FORMATS);
export const tournamentStatusSchema = z.enum(TOURNAMENT_STATUSES);
export const matchEventTypeSchema = z.enum(MATCH_EVENT_TYPES);
export const orgRoleSchema = z.enum(ORG_ROLES);
export const platformRoleSchema = z.enum(PLATFORM_ROLES);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  timestamp: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const readyResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['up', 'down']),
  pgBoss: z.enum(['up', 'disabled', 'down']),
  timestamp: z.string(),
});
export type ReadyResponse = z.infer<typeof readyResponseSchema>;

export const authContextResponseSchema = z.object({
  user: z.object({
    id: z.string(),
    email: z.string(),
    name: z.string(),
    role: z.string().nullable(),
  }),
  session: z.object({
    id: z.string(),
    activeOrganizationId: z.string().nullable(),
  }),
  locale: localeSchema,
});
export type AuthContextResponse = z.infer<typeof authContextResponseSchema>;
