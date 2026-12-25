import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ToolExtraArguments } from 'xmcp';
import {
  extractApiKeyFromHeaders,
  requireOrganizerScope,
  runWithMcpContext,
  type McpAuthContext,
} from './lib/mcp-auth';
import askLeagueAnalytics from './tools/ask-league-analytics';
import generateTournamentSchedule from './tools/generate-tournament-schedule';
import getTeamFormSummary from './tools/get-team-form-summary';
import getTournamentStandings from './tools/get-tournament-standings';
import listPlayersAtSuspensionRisk from './tools/list-players-at-suspension-risk';
import prepareMatchBroadcastBrief from './tools/prepare-match-broadcast-brief';

const readCtx: McpAuthContext = {
  apiKey: 'sfk_read_test_key_12345',
  keyId: 'ak_read_1',
  userId: 'usr_commentator',
  organizationId: 'org_1',
  orgRole: 'commentator',
  scope: 'read',
};

const organizerCtx: McpAuthContext = {
  apiKey: 'sfk_org_test_key_12345',
  keyId: 'ak_org_1',
  userId: 'usr_organizer',
  organizationId: 'org_1',
  orgRole: 'organizer',
  scope: 'organizer',
};

const fakeExtra = {} as ToolExtraArguments;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MCP auth helpers', () => {
  it('extracts API key from x-api-key or Authorization Bearer header', () => {
    expect(extractApiKeyFromHeaders({ 'x-api-key': 'sfk_abc123456' })).toBe(
      'sfk_abc123456',
    );
    expect(
      extractApiKeyFromHeaders({ authorization: 'Bearer sfk_xyz987654' }),
    ).toBe('sfk_xyz987654');
    expect(extractApiKeyFromHeaders({})).toBeNull();
  });

  it('blocks read-scoped keys from organizer actions', () => {
    expect(() => requireOrganizerScope(readCtx)).toThrow(/Forbidden/);
    expect(() => requireOrganizerScope(organizerCtx)).not.toThrow();
  });
});

describe('MCP tools (6 tools)', () => {
  it('get-tournament-standings aggregates standings, top scorers and ELO', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/api/tournaments/summer-cup')) {
        return Response.json({
          id: '01950000-0000-7000-8000-000000000001',
          name: 'Summer Cup',
          slug: 'summer-cup',
          format: 'LEAGUE',
          sportVariant: 'futsal',
          status: 'IN_PROGRESS',
        });
      }
      if (url.endsWith('/standings')) return Response.json({ rows: [{ teamName: 'Alpha', points: 6 }] });
      if (url.includes('/top-scorers')) return Response.json({ rows: [{ displayName: 'Alex', goals: 4 }] });
      if (url.endsWith('/elo')) return Response.json({ rows: [{ teamName: 'Alpha', elo: 1216 }] });
      return new Response('Not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const out = await runWithMcpContext(readCtx, () =>
      getTournamentStandings(
        { slug: 'summer-cup', locale: 'fr', topScorersLimit: 5 },
        fakeExtra,
      ),
    );
    const parsed = JSON.parse(out);
    expect(parsed.tournament.slug).toBe('summer-cup');
    expect(parsed.standings.rows[0].points).toBe(6);
    expect(parsed.topScorers.rows[0].goals).toBe(4);
    expect(parsed.elo.rows[0].elo).toBe(1216);
  });

  it('get-team-form-summary computes W/D/L sequence and goal diff', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/api/tournaments/summer-cup')) {
        return Response.json({ id: 't1', name: 'Summer Cup' });
      }
      if (url.endsWith('/teams')) {
        return Response.json([
          { id: 'team-a', name: 'Alpha FC' },
          { id: 'team-b', name: 'Beta FC' },
        ]);
      }
      if (url.endsWith('/matches')) {
        return Response.json([
          {
            id: 'm2',
            homeTeamId: 'team-a',
            awayTeamId: 'team-b',
            homeScore: 3,
            awayScore: 1,
            status: 'FINISHED',
            finishedAt: '2026-12-20T18:00:00.000Z',
          },
          {
            id: 'm1',
            homeTeamId: 'team-b',
            awayTeamId: 'team-a',
            homeScore: 2,
            awayScore: 2,
            status: 'FINISHED',
            finishedAt: '2026-12-15T18:00:00.000Z',
          },
        ]);
      }
      return new Response('Not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const out = await runWithMcpContext(readCtx, () =>
      getTeamFormSummary(
        {
          tournamentSlug: 'summer-cup',
          teamQuery: 'Alpha',
          recentMatches: 5,
          locale: 'fr',
        },
        fakeExtra,
      ),
    );
    const parsed = JSON.parse(out);
    expect(parsed.form).toBe('WD');
    expect(parsed.scored).toBe(5);
    expect(parsed.conceded).toBe(3);
  });

  it('list-players-at-suspension-risk returns tournament discipline risks', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/api/tournaments/summer-cup')) {
        return Response.json({ id: 't1', name: 'Summer Cup' });
      }
      if (url.endsWith('/suspension-risks')) {
        return Response.json([
          { playerId: 'p1', displayName: 'Sam', status: 'AT_RISK', yellowCards: 2 },
        ]);
      }
      return new Response('Not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const out = await runWithMcpContext(readCtx, () =>
      listPlayersAtSuspensionRisk(
        { tournamentSlug: 'summer-cup', locale: 'fr' },
        fakeExtra,
      ),
    );
    const parsed = JSON.parse(out);
    expect(parsed.playersCount).toBe(1);
    expect(parsed.players[0].status).toBe('AT_RISK');
  });

  it('prepare-match-broadcast-brief calls broadcast-brief with locale header', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const req = input instanceof Request ? input : null;
      const url = req ? req.url : String(input);
      expect(url).toContain('/broadcast-brief');
      expect(req?.headers.get('x-api-key')).toBe(readCtx.apiKey);
      return Response.json({ matchId: 'm1', locale: 'fr', headline: 'Choc' });
    });
    vi.stubGlobal('fetch', fetchMock);

    const out = await runWithMcpContext(readCtx, () =>
      prepareMatchBroadcastBrief(
        { matchId: '01950000-0000-7000-8000-000000000010', locale: 'fr' },
        fakeExtra,
      ),
    );
    expect(JSON.parse(out).headline).toBe('Choc');
  });

  it('ask-league-analytics forwards x-api-key to POST /api/analytics/ask', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const req = input instanceof Request ? input : null;
      expect(req?.headers.get('x-api-key')).toBe(readCtx.apiKey);
      return Response.json({
        intent: 'GOALS_CONCEDED_AFTER_MINUTE',
        answer: 'Alpha FC encaisse 3 buts apres la 75e minute.',
        rows: [],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const out = await runWithMcpContext(readCtx, () =>
      askLeagueAnalytics(
        {
          question: 'Quelle équipe encaisse le plus de buts après la 75e minute ?',
          tournamentId: undefined,
          locale: 'fr',
        },
        fakeExtra,
      ),
    );
    expect(JSON.parse(out).intent).toBe('GOALS_CONCEDED_AFTER_MINUTE');
  });

  it('generate-tournament-schedule blocks read keys and allows organizer keys', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const req = input instanceof Request ? input : null;
      expect(req?.headers.get('x-api-key')).toBe(organizerCtx.apiKey);
      return Response.json({ generatedMatches: 6 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      runWithMcpContext(readCtx, () =>
        generateTournamentSchedule(
          {
            tournamentId: '01950000-0000-7000-8000-000000000001',
            replaceScheduled: false,
            locale: 'fr',
          },
          fakeExtra,
        ),
      ),
    ).rejects.toThrow(/Forbidden/);
    expect(fetchMock).not.toHaveBeenCalled();

    const out = await runWithMcpContext(organizerCtx, () =>
      generateTournamentSchedule(
        {
          tournamentId: '01950000-0000-7000-8000-000000000001',
          replaceScheduled: false,
          locale: 'fr',
        },
        fakeExtra,
      ),
    );
    expect(JSON.parse(out).generatedMatches).toBe(6);
  });
});
