import { type InferSchema, type ToolExtraArguments, type ToolMetadata } from 'xmcp';
import { z } from 'zod';
import {
  createMcpApiClient,
  formatToolJson,
  resolveMcpContext,
} from '../lib/mcp-auth';

export const schema = {
  tournamentSlug: z.string().min(1).max(120).describe('Tournament URL slug'),
  teamQuery: z
    .string()
    .min(1)
    .max(120)
    .describe('Team name or exact team UUID to summarize'),
  recentMatches: z
    .number()
    .int()
    .min(1)
    .max(15)
    .optional()
    .default(5)
    .describe('Number of most recent finished matches to analyze'),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
};

export const metadata: ToolMetadata = {
  name: 'get-team-form-summary',
  description:
    'Compute a team recent form (W/D/L sequence, goals for/against, and recent match scores) inside a tournament.',
  annotations: {
    title: 'Get Team Form Summary',
    readOnlyHint: true,
    idempotentHint: true,
  },
};

export default async function getTeamFormSummary(
  {
    tournamentSlug,
    teamQuery,
    recentMatches,
    locale,
  }: InferSchema<typeof schema>,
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

  const tournamentId = tourRes.data.id;
  const [teamsRes, matchesRes] = await Promise.all([
    api.GET('/api/tournaments/{tournamentId}/teams', {
      params: { path: { tournamentId } },
    }),
    api.GET('/api/tournaments/{tournamentId}/matches', {
      params: { path: { tournamentId } },
    }),
  ]);

  const teams = teamsRes.data ?? [];
  const normalizedQuery = teamQuery.trim().toLowerCase();
  const team =
    teams.find((t) => t.id === teamQuery.trim()) ??
    teams.find((t) => t.name.toLowerCase().includes(normalizedQuery));

  if (!team) {
    throw new Error(
      `Team "${teamQuery}" not found in tournament "${tournamentSlug}"`,
    );
  }

  const teamNames = new Map(teams.map((t) => [t.id, t.name]));
  const finished = (matchesRes.data ?? [])
    .filter(
      (m) =>
        m.status === 'FINISHED' &&
        (m.homeTeamId === team.id || m.awayTeamId === team.id),
    )
    .sort((a, b) => {
      const timeA = a.finishedAt ? Date.parse(a.finishedAt) : 0;
      const timeB = b.finishedAt ? Date.parse(b.finishedAt) : 0;
      return timeB - timeA;
    })
    .slice(0, recentMatches);

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let scored = 0;
  let conceded = 0;
  const form: ('W' | 'D' | 'L')[] = [];

  const matches = finished.map((m) => {
    const isHome = m.homeTeamId === team.id;
    const forScore = isHome ? m.homeScore : m.awayScore;
    const againstScore = isHome ? m.awayScore : m.homeScore;
    const opponentId = isHome ? m.awayTeamId : m.homeTeamId;
    scored += forScore;
    conceded += againstScore;

    let result: 'W' | 'D' | 'L' = 'D';
    if (forScore > againstScore) {
      result = 'W';
      wins += 1;
    } else if (forScore < againstScore) {
      result = 'L';
      losses += 1;
    } else {
      draws += 1;
    }
    form.push(result);

    return {
      matchId: m.id,
      opponent: opponentId ? (teamNames.get(opponentId) ?? opponentId) : null,
      isHome,
      score: `${forScore}-${againstScore}`,
      result,
      finishedAt: m.finishedAt,
    };
  });

  return formatToolJson({
    tournament: tourRes.data.name,
    team: { id: team.id, name: team.name },
    sampleSize: matches.length,
    form: form.join(''),
    wins,
    draws,
    losses,
    scored,
    conceded,
    goalDiff: scored - conceded,
    matches,
  });
}
