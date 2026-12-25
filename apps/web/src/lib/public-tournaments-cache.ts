import 'server-only';
import {
  createApiClient,
  type AppLocale,
  type components,
} from '@street-fut/shared';
import { cacheLife, cacheTag } from 'next/cache';

export type PublicTournamentDetail = components['schemas']['TournamentDetailDto'];
export type PublicTournamentSummary = components['schemas']['TournamentDto'];
export type PublicStandings = components['schemas']['TournamentStandingsDto'];
export type PublicTopScorers = components['schemas']['TournamentTopScorersDto'];
export type PublicEloRankings = components['schemas']['TournamentEloRankingsDto'];
export type PublicBracket = components['schemas']['TournamentBracketDto'];
export type PublicTeam = components['schemas']['TeamDto'];
export type PublicPlayer = components['schemas']['PlayerDto'];
export type PublicMatch = components['schemas']['MatchDto'];
export type PublicBranding = components['schemas']['OrganizationBrandingDto'];
export type PublicSponsor = components['schemas']['SponsorDto'];

export interface PublicTournamentPortalBundle {
  tournament: PublicTournamentDetail;
  branding: PublicBranding | null;
  sponsors: PublicSponsor[];
  standings: PublicStandings;
  topScorers: PublicTopScorers;
  elo: PublicEloRankings;
  bracket: PublicBracket;
  teams: PublicTeam[];
  matches: PublicMatch[];
}

export interface PublicTeamProfileBundle {
  tournament: PublicTournamentDetail;
  team: PublicTeam;
  players: PublicPlayer[];
  standingRow: PublicStandings['standings'][number] | null;
  eloRow: PublicEloRankings['rankings'][number] | null;
  matches: PublicMatch[];
  teamsById: Record<string, PublicTeam>;
}

export interface PublicPlayerProfileBundle {
  tournament: PublicTournamentDetail;
  team: PublicTeam;
  player: PublicPlayer;
  scorerRow: PublicTopScorers['scorers'][number] | null;
  teamPlayersCount: number;
}

function createPublicApiClient(locale: AppLocale = 'fr') {
  return createApiClient({
    baseUrl: process.env.API_INTERNAL_URL ?? 'http://localhost:4000',
    locale,
  });
}

export async function getCachedPublicTournaments(
  limit = 12,
  locale: AppLocale = 'fr',
): Promise<PublicTournamentSummary[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag('tournaments');

  try {
    const api = createPublicApiClient(locale);
    const { data, response } = await api.GET('/api/tournaments', {
      params: {
        query: {
          page: 1,
          limit,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        },
      },
    });
    if (!response.ok || !data) {
      return [];
    }
    return data.items;
  } catch {
    return [];
  }
}

export async function getCachedTournamentBySlug(
  slug: string,
  locale: AppLocale = 'fr',
): Promise<PublicTournamentDetail | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('tournaments', `tournament:${slug}`);

  try {
    const api = createPublicApiClient(locale);
    const { data, response } = await api.GET('/api/tournaments/{slug}', {
      params: { path: { slug } },
    });
    if (!response.ok || !data) {
      return null;
    }
    cacheTag(`tournament-id:${data.id}`);
    return data;
  } catch {
    return null;
  }
}

export async function getCachedTournamentPortalBundle(
  slug: string,
  locale: AppLocale = 'fr',
): Promise<PublicTournamentPortalBundle | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('tournaments', `tournament:${slug}`);

  try {
    const api = createPublicApiClient(locale);
    const tourRes = await api.GET('/api/tournaments/{slug}', {
      params: { path: { slug } },
    });
    if (!tourRes.response.ok || !tourRes.data) {
      return null;
    }

    const tournament = tourRes.data;
    cacheTag(`tournament-id:${tournament.id}`);

    const [
      brandingRes,
      sponsorsRes,
      standingsRes,
      scorersRes,
      eloRes,
      bracketRes,
      teamsRes,
      matchesRes,
    ] = await Promise.all([
      api.GET('/api/organizations/{organizationId}/branding', {
        params: { path: { organizationId: tournament.organizationId } },
      }),
      api.GET('/api/tournaments/{tournamentId}/sponsors', {
        params: { path: { tournamentId: tournament.id } },
      }),
      api.GET('/api/tournaments/{tournamentId}/standings', {
        params: { path: { tournamentId: tournament.id } },
      }),
      api.GET('/api/tournaments/{tournamentId}/top-scorers', {
        params: {
          path: { tournamentId: tournament.id },
          query: { limit: 100 },
        },
      }),
      api.GET('/api/tournaments/{tournamentId}/elo', {
        params: { path: { tournamentId: tournament.id } },
      }),
      api.GET('/api/tournaments/{tournamentId}/bracket', {
        params: { path: { tournamentId: tournament.id } },
      }),
      api.GET('/api/tournaments/{tournamentId}/teams', {
        params: { path: { tournamentId: tournament.id } },
      }),
      api.GET('/api/tournaments/{tournamentId}/matches', {
        params: { path: { tournamentId: tournament.id } },
      }),
    ]);

    return {
      tournament,
      branding: brandingRes.response.ok ? (brandingRes.data ?? null) : null,
      sponsors: sponsorsRes.response.ok ? (sponsorsRes.data ?? []) : [],
      standings: standingsRes.data ?? {
        tournamentId: tournament.id,
        standings: [],
      },
      topScorers: scorersRes.data ?? {
        tournamentId: tournament.id,
        scorers: [],
      },
      elo: eloRes.data ?? {
        tournamentId: tournament.id,
        rankings: [],
      },
      bracket: bracketRes.data ?? {
        tournamentId: tournament.id,
        format: tournament.format,
        rounds: [],
      },
      teams: teamsRes.data ?? [],
      matches: matchesRes.data ?? [],
    };
  } catch {
    return null;
  }
}

export async function getCachedTeamProfile(
  slug: string,
  teamId: string,
  locale: AppLocale = 'fr',
): Promise<PublicTeamProfileBundle | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('tournaments', `tournament:${slug}`);

  const bundle = await getCachedTournamentPortalBundle(slug, locale);
  if (!bundle) return null;

  cacheTag(`tournament-id:${bundle.tournament.id}`);
  const team = bundle.teams.find((t) => t.id === teamId);
  if (!team) return null;

  try {
    const api = createPublicApiClient(locale);
    const playersRes = await api.GET('/api/teams/{teamId}/players', {
      params: { path: { teamId: team.id } },
    });

    const teamsById: Record<string, PublicTeam> = {};
    for (const item of bundle.teams) {
      teamsById[item.id] = item;
    }

    return {
      tournament: bundle.tournament,
      team,
      players: playersRes.data ?? [],
      standingRow:
        bundle.standings.standings.find((r) => r.teamId === team.id) ?? null,
      eloRow: bundle.elo.rankings.find((r) => r.teamId === team.id) ?? null,
      matches: bundle.matches.filter(
        (m) => m.homeTeamId === team.id || m.awayTeamId === team.id,
      ),
      teamsById,
    };
  } catch {
    return null;
  }
}

export async function getCachedPlayerProfile(
  slug: string,
  playerId: string,
  locale: AppLocale = 'fr',
): Promise<PublicPlayerProfileBundle | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('tournaments', `tournament:${slug}`);

  const bundle = await getCachedTournamentPortalBundle(slug, locale);
  if (!bundle) return null;

  cacheTag(`tournament-id:${bundle.tournament.id}`);
  const api = createPublicApiClient(locale);

  try {
    const rosters = await Promise.all(
      bundle.teams.map(async (team) => {
        const res = await api.GET('/api/teams/{teamId}/players', {
          params: { path: { teamId: team.id } },
        });
        return { team, players: res.data ?? [] };
      }),
    );

    for (const roster of rosters) {
      const player = roster.players.find((p) => p.id === playerId);
      if (player) {
        return {
          tournament: bundle.tournament,
          team: roster.team,
          player,
          scorerRow:
            bundle.topScorers.scorers.find((r) => r.playerId === player.id) ??
            null,
          teamPlayersCount: roster.players.length,
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}
