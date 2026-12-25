import { z } from 'zod';
import {
  COMMENTARY_KINDS,
  LINEUP_ROLES,
  PLAYER_AVAILABILITY_STATUSES,
  RSVP_STATUSES,
  SIGNATURE_ROLES,
} from '../constants/statuses.js';

export const upsertRsvpSchema = z.object({
  playerId: z.uuid().optional(),
  status: z.enum(RSVP_STATUSES),
  note: z.string().trim().max(240).nullable().optional(),
});
export type UpsertRsvpInput = z.infer<typeof upsertRsvpSchema>;

export const updatePlayerAvailabilitySchema = z.object({
  status: z.enum(PLAYER_AVAILABILITY_STATUSES),
  note: z.string().trim().max(240).nullable().optional(),
});
export type UpdatePlayerAvailabilityInput = z.infer<
  typeof updatePlayerAvailabilitySchema
>;

export const lineupEntrySchema = z.object({
  playerId: z.uuid(),
  role: z.enum(LINEUP_ROLES),
});
export type LineupEntryInput = z.infer<typeof lineupEntrySchema>;

export const upsertMatchLineupSchema = z.object({
  teamId: z.uuid(),
  entries: z.array(lineupEntrySchema).max(40),
});
export type UpsertMatchLineupInput = z.infer<typeof upsertMatchLineupSchema>;

export const createMatchSignatureSchema = z.object({
  signerRole: z.enum(SIGNATURE_ROLES),
  signerName: z.string().trim().min(2).max(120),
  /** PNG data URL or raw base64 PNG image (max ~256 KB binary). */
  signatureDataUrl: z.string().trim().min(32).max(400_000),
});
export type CreateMatchSignatureInput = z.infer<
  typeof createMatchSignatureSchema
>;

export const createCommentarySchema = z.object({
  kind: z.enum(COMMENTARY_KINDS).default('TEXT'),
  content: z.string().trim().min(1).max(1000),
  minute: z.number().int().min(0).max(200).nullable().optional(),
  mediaAssetId: z.uuid().nullable().optional(),
});
export type CreateCommentaryInput = z.infer<typeof createCommentarySchema>;

export const createSuspensionOverrideSchema = z.object({
  playerId: z.uuid(),
  matchesTotal: z.number().int().min(1).max(20).default(1),
  reason: z.string().trim().min(5).max(300),
  sourceMatchId: z.uuid().nullable().optional(),
});
export type CreateSuspensionOverrideInput = z.infer<
  typeof createSuspensionOverrideSchema
>;

export const liftSuspensionSchema = z.object({
  reason: z.string().trim().min(5).max(300),
});
export type LiftSuspensionInput = z.infer<typeof liftSuspensionSchema>;
