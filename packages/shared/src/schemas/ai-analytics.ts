import { z } from 'zod';
import { LOCALES } from '../constants/locales.js';
import {
  ANALYTICS_INTENTS,
  API_KEY_SCOPES,
} from '../constants/statuses.js';

export const askAnalyticsSchema = z.object({
  question: z.string().trim().min(3).max(400),
  tournamentId: z.uuid().optional(),
  locale: z.enum(LOCALES).default('fr'),
});
export type AskAnalyticsInput = z.infer<typeof askAnalyticsSchema>;

export const analyticsQueryIntentSchema = z.object({
  intent: z.enum(ANALYTICS_INTENTS),
  minuteThreshold: z.number().int().min(0).max(200).optional(),
  limit: z.number().int().min(1).max(25).default(10),
  recentMatchesCount: z.number().int().min(1).max(15).default(5),
  teamNameFilter: z.string().trim().max(120).optional(),
  searchQuery: z.string().trim().max(400).optional(),
});
export type AnalyticsQueryIntent = z.infer<typeof analyticsQueryIntentSchema>;

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  scope: z.enum(API_KEY_SCOPES).default('read'),
  expiresInDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const verifyApiKeySchema = z.object({
  apiKey: z.string().trim().min(10).max(256),
});
export type VerifyApiKeyInput = z.infer<typeof verifyApiKeySchema>;

export const matchRecapQuerySchema = z.object({
  locale: z.enum(LOCALES).optional(),
});
export type MatchRecapQuery = z.infer<typeof matchRecapQuerySchema>;
