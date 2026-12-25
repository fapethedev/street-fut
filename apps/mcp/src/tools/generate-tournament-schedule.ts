import { type InferSchema, type ToolExtraArguments, type ToolMetadata } from 'xmcp';
import { z } from 'zod';
import {
  createMcpApiClient,
  formatToolJson,
  requireOrganizerScope,
  resolveMcpContext,
} from '../lib/mcp-auth';

export const schema = {
  tournamentId: z.string().uuid().describe('Target tournament UUID'),
  replaceScheduled: z
    .boolean()
    .optional()
    .default(false)
    .describe('Replace existing SCHEDULED matches if true'),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
};

export const metadata: ToolMetadata = {
  name: 'generate-tournament-schedule',
  description:
    'Generate a Round-Robin or Knockout match schedule atomically. Requires an organizer-scoped API key.',
  annotations: {
    title: 'Generate Tournament Schedule',
    readOnlyHint: false,
    destructiveHint: false,
  },
};

export default async function generateTournamentSchedule(
  { tournamentId, replaceScheduled, locale }: InferSchema<typeof schema>,
  extra: ToolExtraArguments,
) {
  const ctx = await resolveMcpContext(extra);
  requireOrganizerScope(ctx);

  const api = createMcpApiClient(ctx, locale);
  const res = await api.POST('/api/tournaments/{id}/generate-schedule', {
    params: { path: { id: tournamentId } },
    body: { replaceScheduled },
  });

  if (!res.response.ok || !res.data) {
    const detail =
      res.error && typeof res.error === 'object'
        ? JSON.stringify(res.error)
        : res.response.statusText;
    throw new Error(
      `Schedule generation failed (${res.response.status}): ${detail}`,
    );
  }

  return formatToolJson(res.data);
}
