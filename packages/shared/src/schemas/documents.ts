import { z } from 'zod';
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from '../constants/statuses.js';
import { localeSchema } from './common.js';

export const documentTypeSchema = z.enum(DOCUMENT_TYPES);
export const documentStatusSchema = z.enum(DOCUMENT_STATUSES);

export const requestDocumentSchema = z.object({
  locale: localeSchema.optional(),
});

export const listDocumentsQuerySchema = z.object({
  tournamentId: z.uuid().optional(),
  matchId: z.uuid().optional(),
  playerId: z.uuid().optional(),
  type: documentTypeSchema.optional(),
  status: documentStatusSchema.optional(),
});

export type RequestDocumentInput = z.infer<typeof requestDocumentSchema>;
export type ListDocumentsQuery = z.infer<typeof listDocumentsQuerySchema>;
