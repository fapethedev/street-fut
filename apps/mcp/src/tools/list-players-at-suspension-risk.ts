import { type InferSchema, type ToolExtraArguments, type ToolMetadata } from 'xmcp';
import { z } from 'zod';
import {
  createMcpApiClient,
  formatToolJson,
  resolveMcpContext,
} from '../lib/mcp-auth';

export const schema = {
  tournamentSlug: z
    .string()
    .min(1)
    .max(120)
    .describe('Tournament URL slug'),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
};

export const metadata: ToolMetadata = {
  name: 'list-players-at-suspension-risk',
  description:
    'List players currently suspended and players one yellow card away from suspension before the next match.',
  annotations: {
    title: 'List Players at Suspension Risk',
    readOnlyHint: true,
    idempotentHint: true,
  },
};

export default async function listPlayersAtSuspensionRisk(
  { tournamentSlug, locale }: InferSchema<typeof schema>,
  extra: ToolExtraArguments,
) {
  const ctx = await resolveMcpContext(extra);
  const api = createMcpApiClient(ctx, locale);

  const tourRes = await api.GET('/api/tournaments/{slug}', {
    params: { path: { slug: tournamentSlug } },
  });
  if (!tourRes.response.ok || !tourRes.data) {
    throw new Error(`Tournament "${tournamentSlug}" not found`);
  }

  const risksRes = await api.GET(
    '/api/tournaments/{tournamentId}/suspension-risks',
    { params: { path: { tournamentId: tourRes.data.id } } },
  );

  if (!risksRes.response.ok || !risksRes.data) {
    throw new Error(
      `Failed to retrieve suspension risks (${risksRes.response.status})`,
    );
  }

  return formatToolJson({
    tournament: tourRes.data.name,
    playersCount: risksRes.data.length,
    players: risksRes.data,
  });
}
