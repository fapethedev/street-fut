import { type InferSchema, type ToolExtraArguments, type ToolMetadata } from 'xmcp';
import { z } from 'zod';
import {
  createMcpApiClient,
  formatToolJson,
  resolveMcpContext,
} from '../lib/mcp-auth';

export const schema = {
  slug: z.string().min(1).max(120).describe('Tournament URL slug'),
  locale: z
    .enum(['fr', 'en'])
    .optional()
    .default('fr')
    .describe('Preferred response locale (fr or en)'),
  topScorersLimit: z
    .number()
    .int()
    .min(1)
    .max(25)
    .optional()
    .default(10)
    .describe('Maximum number of top scorers to return'),
};

export const metadata: ToolMetadata = {
  name: 'get-tournament-standings',
  description:
    'Retrieve official standings, top scorers, and ELO rankings for a tournament by slug.',
  annotations: {
    title: 'Get Tournament Standings',
    readOnlyHint: true,
    idempotentHint: true,
  },
};

export default async function getTournamentStandings(
  { slug, locale, topScorersLimit }: InferSchema<typeof schema>,
  extra: ToolExtraArguments,
) {
  const ctx = await resolveMcpContext(extra);
  const api = createMcpApiClient(ctx, locale);

  const tourRes = await api.GET('/api/tournaments/{slug}', {
    params: { path: { slug } },
  });
  if (!tourRes.response.ok || !tourRes.data) {
    throw new Error(`Tournament "${slug}" not found (${tourRes.response.status})`);
  }

  const tournamentId = tourRes.data.id;
  const [standingsRes, scorersRes, eloRes] = await Promise.all([
    api.GET('/api/tournaments/{tournamentId}/standings', {
      params: { path: { tournamentId } },
    }),
    api.GET('/api/tournaments/{tournamentId}/top-scorers', {
      params: {
        path: { tournamentId },
        query: { limit: topScorersLimit },
      },
    }),
    api.GET('/api/tournaments/{tournamentId}/elo', {
      params: { path: { tournamentId } },
    }),
  ]);

  return formatToolJson({
    tournament: {
      id: tourRes.data.id,
      name: tourRes.data.name,
      slug: tourRes.data.slug,
      format: tourRes.data.format,
      sportVariant: tourRes.data.sportVariant,
      status: tourRes.data.status,
    },
    standings: standingsRes.data ?? null,
    topScorers: scorersRes.data ?? null,
    elo: eloRes.data ?? null,
  });
}
