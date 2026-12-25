import { z } from 'zod';
import { TICKET_PAYMENT_STATUSES } from '../constants/statuses.js';

export const createTicketTierSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).nullable().optional(),
  priceCents: z.coerce.number().int().min(0).max(10_000_000).default(0),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Currency must be an ISO 4217 3-letter code')
    .default('EUR'),
  capacity: z.coerce.number().int().min(1).max(500_000).nullable().optional(),
  isPublic: z.boolean().default(true),
  isActive: z.boolean().default(true),
});
export type CreateTicketTierInput = z.infer<typeof createTicketTierSchema>;

export const updateTicketTierSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(300).nullable().optional(),
    priceCents: z.coerce.number().int().min(0).max(10_000_000).optional(),
    capacity: z.coerce.number().int().min(1).max(500_000).nullable().optional(),
    isPublic: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one ticket tier field must be provided',
  });
export type UpdateTicketTierInput = z.infer<typeof updateTicketTierSchema>;

export const claimPublicTicketSchema = z.object({
  tierId: z.uuid(),
  holderName: z.string().trim().min(2).max(120),
  holderEmail: z.string().trim().email().max(180),
});
export type ClaimPublicTicketInput = z.infer<typeof claimPublicTicketSchema>;

export const issueTicketSchema = z.object({
  tierId: z.uuid(),
  holderName: z.string().trim().min(2).max(120),
  holderEmail: z.string().trim().email().max(180).nullable().optional(),
  paymentStatus: z
    .enum(TICKET_PAYMENT_STATUSES)
    .exclude(['CANCELLED'])
    .default('FREE'),
  paymentReference: z.string().trim().max(120).nullable().optional(),
});
export type IssueTicketInput = z.infer<typeof issueTicketSchema>;

export const ticketCheckinItemSchema = z.object({
  clientScanId: z.uuid(),
  token: z.string().trim().min(8).max(1024),
  scannedAt: z.iso.datetime(),
  gateLabel: z.string().trim().max(64).nullable().optional(),
});
export type TicketCheckinItemInput = z.infer<typeof ticketCheckinItemSchema>;

export const syncCheckinsSchema = z.object({
  tournamentId: z.uuid(),
  scans: z.array(ticketCheckinItemSchema).min(1).max(200),
});
export type SyncCheckinsInput = z.infer<typeof syncCheckinsSchema>;

export const ticketPassQuerySchema = z.object({
  token: z.string().trim().min(8).max(1024).optional(),
});
export type TicketPassQuery = z.infer<typeof ticketPassQuerySchema>;

export const listTicketTiersQuerySchema = z.object({
  includeAll: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
});
export type ListTicketTiersQuery = z.infer<typeof listTicketTiersQuerySchema>;
