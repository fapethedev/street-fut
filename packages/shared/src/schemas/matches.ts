import { z } from 'zod';
import { matchEventTypeSchema, matchStatusSchema } from './common.js';

export const listMatchesQuerySchema = z.object({
  status: matchStatusSchema.optional(),
  round: z.coerce.number().int().min(1).optional(),
  leg: z.coerce.number().int().min(1).max(2).optional(),
});
export type ListMatchesQuery = z.infer<typeof listMatchesQuerySchema>;

export const assignRefereeSchema = z.object({
  refereeUserId: z.string().trim().min(1).nullable(),
});
export type AssignRefereeInput = z.infer<typeof assignRefereeSchema>;

export const createMatchEventSchema = z.object({
  clientEventId: z.uuid(),
  type: matchEventTypeSchema,
  teamId: z.uuid().nullable().optional(),
  playerId: z.uuid().nullable().optional(),
  assistPlayerId: z.uuid().nullable().optional(),
  minute: z.number().int().min(0).max(300).nullable().optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  occurredAt: z.iso.datetime().optional(),
});
export type CreateMatchEventInput = z.infer<typeof createMatchEventSchema>;

export const finishMatchSchema = z.object({
  winnerTeamId: z.uuid().nullable().optional(),
});
export type FinishMatchInput = z.infer<typeof finishMatchSchema>;

export const disputeMatchSchema = z.object({
  reason: z.string().trim().min(5).max(1000),
});
export type DisputeMatchInput = z.infer<typeof disputeMatchSchema>;

export const correctMatchSchema = z.object({
  homeScore: z.number().int().min(0).max(999),
  awayScore: z.number().int().min(0).max(999),
  status: z.enum(['FINISHED', 'DISPUTED']).default('FINISHED'),
  winnerTeamId: z.uuid().nullable().optional(),
  reason: z.string().trim().min(5).max(1000),
});
export type CorrectMatchInput = z.infer<typeof correctMatchSchema>;

export const voidEventQuerySchema = z.object({
  reason: z.string().trim().min(5).max(1000).optional(),
});
export type VoidEventQuery = z.infer<typeof voidEventQuerySchema>;
