import { z } from 'zod';
import { SPONSOR_TIERS } from '../constants/statuses.js';

const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'URL must start with http:// or https://' },
  );

export const createSponsorSchema = z.object({
  tournamentId: z.uuid().nullable().optional(),
  name: z.string().trim().min(1).max(120),
  tier: z.enum(SPONSOR_TIERS).default('PARTNER'),
  websiteUrl: httpUrlSchema.nullable().optional(),
  logoMediaId: z.uuid().nullable().optional(),
  displayOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});
export type CreateSponsorInput = z.infer<typeof createSponsorSchema>;

export const updateSponsorSchema = z
  .object({
    tournamentId: z.uuid().nullable().optional(),
    name: z.string().trim().min(1).max(120).optional(),
    tier: z.enum(SPONSOR_TIERS).optional(),
    websiteUrl: httpUrlSchema.nullable().optional(),
    logoMediaId: z.uuid().nullable().optional(),
    displayOrder: z.coerce.number().int().min(0).max(999).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one sponsor field must be provided',
  });
export type UpdateSponsorInput = z.infer<typeof updateSponsorSchema>;

export const listSponsorsQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
});
export type ListSponsorsQuery = z.infer<typeof listSponsorsQuerySchema>;
