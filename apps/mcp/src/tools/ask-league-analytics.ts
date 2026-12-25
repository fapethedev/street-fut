import { type InferSchema, type ToolExtraArguments, type ToolMetadata } from 'xmcp';
import { z } from 'zod';
import {
  createMcpApiClient,
  formatToolJson,
  resolveMcpContext,
} from '../lib/mcp-auth';

export const schema = {
  question: z
    .string()
    .min(3)
    .max(400)
    .describe(
      'Natural-language statistical question (FR or EN), e.g. "Quelle équipe encaisse le plus de buts après la 75e minute ?"',
    ),
  tournamentId: z
    .string()
    .uuid()
    .optional()
    .describe('Optional tournament UUID to scope analytics'),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
};

export const metadata: ToolMetadata = {
  name: 'ask-league-analytics',
  description:
    'Run a natural-language statistical query against the league database using Zod-validated SQL templates and vector similarity search.',
  annotations: {
    title: 'Ask League Analytics',
    readOnlyHint: true,
    idempotentHint: true,
  },
};

export default async function askLeagueAnalytics(
  { question, tournamentId, locale }: InferSchema<typeof schema>,
  extra: ToolExtraArguments,
) {
  const ctx = await resolveMcpContext(extra);
  const api = createMcpApiClient(ctx, locale);

  const res = await api.POST('/api/analytics/ask', {
    body: {
      question,
      tournamentId,
      locale,
    },
  });

  if (!res.response.ok || !res.data) {
    throw new Error(`Analytics query failed (${res.response.status})`);
  }

  return formatToolJson(res.data);
}
