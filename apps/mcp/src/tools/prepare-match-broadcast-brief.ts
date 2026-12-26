import { type InferSchema, type ToolExtraArguments, type ToolMetadata } from 'xmcp';
import { z } from 'zod';
import {
  createMcpApiClient,
  formatToolJson,
  resolveMcpContext,
} from '../lib/mcp-auth';

export const schema = {
  matchId: z.string().uuid().describe('Target match UUID'),
  locale: z
    .enum(['fr', 'en'])
    .optional()
    .default('fr')
    .describe('Preferred language for recap and narrative fields'),
};

export const metadata: ToolMetadata = {
  name: 'prepare-match-broadcast-brief',
  description:
    'Generate a commentator broadcast briefing dossier for a match (recent form of both teams, suspension risks, top scorers, and AI recap).',
  annotations: {
    title: 'Prepare Match Broadcast Brief',
    readOnlyHint: true,
    idempotentHint: true,
  },
};

export default async function prepareMatchBroadcastBrief(
  { matchId, locale }: InferSchema<typeof schema>,
  extra: ToolExtraArguments,
) {
  const ctx = await resolveMcpContext(extra);
  const api = createMcpApiClient(ctx, locale);

  const briefRes = await api.GET('/api/matches/{id}/broadcast-brief', {
    params: {
      path: { id: matchId },
      query: { locale },
      header: { 'accept-language': locale },
    },
  });

  if (!briefRes.response.ok || !briefRes.data) {
    throw new Error(
      `Broadcast brief unavailable for match "${matchId}" (${briefRes.response.status})`,
    );
  }

  return formatToolJson(briefRes.data);
}
