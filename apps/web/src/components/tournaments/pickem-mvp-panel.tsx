'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Lock, Sparkles, Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { DataTable, createDataTableColumnHelper } from '@/components/data-table/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type PublicMatch = components['schemas']['MatchDto'];
type PublicTeam = components['schemas']['TeamDto'];
type PickemRow = components['schemas']['PickemLeaderboardRowDto'];

interface PickemMvpPanelProps {
  locale: AppLocale;
  tournamentId: string;
  matches: PublicMatch[];
  teams: PublicTeam[];
}

const columnHelper = createDataTableColumnHelper<PickemRow>();

function getOrCreateVoterFingerprint(): string {
  if (typeof window === 'undefined') return 'server-anonymous';
  const key = 'street-fut-mvp-fp';
  const existing = window.localStorage.getItem(key);
  if (existing && existing.length >= 8) return existing;
  const generated = crypto.randomUUID();
  window.localStorage.setItem(key, generated);
  return generated;
}

export function PickemMvpPanel({
  locale,
  tournamentId,
  matches,
  teams,
}: PickemMvpPanelProps) {
  const t = useTranslations('tournaments.pickem');
  const tTournaments = useTranslations('tournaments');
  const queryClient = useQueryClient();

  const teamsMap = useMemo(
    () => new Map(teams.map((team) => [team.id, team.name])),
    [teams],
  );

  const [scoresDraft, setScoresDraft] = useState<
    Record<string, { home: string; away: string }>
  >({});
  const [selectedMvpMatchId, setSelectedMvpMatchId] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const defaultMvpMatchId = useMemo(() => {
    const live = matches.find((m) => m.status === 'LIVE');
    const finished = matches.find((m) => m.status === 'FINISHED');
    return live?.id ?? finished?.id ?? matches[0]?.id ?? '';
  }, [matches]);

  const activeMvpMatchId = matches.some((m) => m.id === selectedMvpMatchId)
    ? selectedMvpMatchId
    : defaultMvpMatchId;

  const leaderboardQuery = useQuery({
    queryKey: ['pickem-leaderboard', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/pickem-leaderboard',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data.leaderboard;
    },
  });

  const myPredictionsQuery = useQuery({
    queryKey: ['my-predictions', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/predictions/me',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return null;
      return data;
    },
  });

  const mvpQuery = useQuery({
    queryKey: ['match-mvp-results', activeMvpMatchId],
    enabled: Boolean(activeMvpMatchId),
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/matches/{id}/mvp-results', {
        params: { path: { id: activeMvpMatchId } },
      });
      if (!response.ok || !data) return null;
      return data;
    },
  });

  useEffect(() => {
    if (!activeMvpMatchId || typeof EventSource === 'undefined') return;
    const source = new EventSource(
      `/api/realtime/matches/${activeMvpMatchId}`,
    );
    const refresh = () => {
      void queryClient.invalidateQueries({
        queryKey: ['match-mvp-results', activeMvpMatchId],
      });
    };
    source.addEventListener('match.mvp_voted', refresh);
    source.addEventListener('match.finished', () => {
      refresh();
      void queryClient.invalidateQueries({
        queryKey: ['pickem-leaderboard', tournamentId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['my-predictions', tournamentId],
      });
    });
    return () => source.close();
  }, [activeMvpMatchId, queryClient, tournamentId]);

  const myPredictionsMap = useMemo(() => {
    const map = new Map<string, components['schemas']['MatchPredictionDto']>();
    for (const p of myPredictionsQuery.data ?? []) {
      map.set(p.matchId, p);
    }
    return map;
  }, [myPredictionsQuery.data]);

  const predictMutation = useMutation({
    mutationFn: async (input: {
      matchId: string;
      predictedHomeScore: number;
      predictedAwayScore: number;
    }) => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.PUT('/api/matches/{id}/prediction', {
        params: { path: { id: input.matchId } },
        body: {
          predictedHomeScore: input.predictedHomeScore,
          predictedAwayScore: input.predictedAwayScore,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      setNotice(t('predictionSaved'));
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['my-predictions', tournamentId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['pickem-leaderboard', tournamentId],
        }),
      ]);
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  const voteMvpMutation = useMutation({
    mutationFn: async (playerId: string) => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/matches/{id}/mvp-vote', {
        params: { path: { id: activeMvpMatchId } },
        body: {
          playerId,
          voterFingerprint: getOrCreateVoterFingerprint(),
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      setNotice(t('mvpVoteSaved'));
      await queryClient.invalidateQueries({
        queryKey: ['match-mvp-results', activeMvpMatchId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  const columns = useMemo(
    () => [
      columnHelper.accessor('rank', {
        header: () => t('colRank'),
        cell: (info) => (
          <span className="font-score font-bold">{info.row.original.rank}</span>
        ),
      }),
      columnHelper.accessor('userName', {
        header: () => t('colPlayer'),
        cell: (info) => (
          <span className="font-semibold text-foreground">
            {info.row.original.userName}
          </span>
        ),
      }),
      columnHelper.accessor('totalPoints', {
        header: () => t('colPoints'),
        cell: (info) => (
          <span className="font-score font-extrabold text-primary">
            {info.row.original.totalPoints}
          </span>
        ),
      }),
      columnHelper.accessor('exactHits', {
        header: () => t('colExact'),
        cell: (info) => (
          <span className="font-score">{info.row.original.exactHits}</span>
        ),
      }),
      columnHelper.accessor('outcomeHits', {
        header: () => t('colOutcome'),
        cell: (info) => (
          <span className="font-score">{info.row.original.outcomeHits}</span>
        ),
      }),
      columnHelper.accessor('totalPredictions', {
        header: () => t('colTotal'),
        cell: (info) => (
          <span className="font-score">
            {info.row.original.scoredPredictions}/
            {info.row.original.totalPredictions}
          </span>
        ),
      }),
    ],
    [t],
  );

  const mvpData = mvpQuery.data;

  return (
    <div className="space-y-6" data-testid="pickem-mvp-panel">
      {error && (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm font-medium text-primary">
          {notice}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-base font-bold text-foreground">
                {t('title')}
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">{t('subtitle')}</p>
          </div>

          {matches.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noMatches')}</p>
          ) : (
            <div className="space-y-2.5">
              {matches.slice(0, 8).map((match) => {
                const homeName = match.homeTeamId
                  ? (teamsMap.get(match.homeTeamId) ?? tTournaments('tbdTeam'))
                  : tTournaments('tbdTeam');
                const awayName = match.awayTeamId
                  ? (teamsMap.get(match.awayTeamId) ?? tTournaments('tbdTeam'))
                  : tTournaments('tbdTeam');
                const existing = myPredictionsMap.get(match.id);
                const draft = scoresDraft[match.id] ?? {
                  home:
                    existing !== undefined
                      ? String(existing.predictedHomeScore)
                      : '1',
                  away:
                    existing !== undefined
                      ? String(existing.predictedAwayScore)
                      : '0',
                };
                const locked = match.status !== 'SCHEDULED';

                return (
                  <div
                    key={match.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-foreground">
                        {homeName} vs {awayName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {tTournaments(`matchStatuses.${match.status}`)}
                        </Badge>
                        {existing?.pointsAwarded != null && (
                          <Badge variant="default" className="text-[10px]">
                            +{existing.pointsAwarded} pts
                          </Badge>
                        )}
                      </div>
                    </div>

                    {locked ? (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-score font-bold">
                          {existing
                            ? `${existing.predictedHomeScore}–${existing.predictedAwayScore}`
                            : t('locked')}
                        </span>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          predictMutation.mutate({
                            matchId: match.id,
                            predictedHomeScore:
                              Number.parseInt(draft.home, 10) || 0,
                            predictedAwayScore:
                              Number.parseInt(draft.away, 10) || 0,
                          });
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <Input
                          type="number"
                          min={0}
                          max={99}
                          aria-label={`${homeName} score`}
                          value={draft.home}
                          onChange={(e) =>
                            setScoresDraft((prev) => ({
                              ...prev,
                              [match.id]: { ...draft, home: e.target.value },
                            }))
                          }
                          className="h-8 w-14 px-2 text-center font-score"
                        />
                        <span className="font-bold">–</span>
                        <Input
                          type="number"
                          min={0}
                          max={99}
                          aria-label={`${awayName} score`}
                          value={draft.away}
                          onChange={(e) =>
                            setScoresDraft((prev) => ({
                              ...prev,
                              [match.id]: { ...draft, away: e.target.value },
                            }))
                          }
                          className="h-8 w-14 px-2 text-center font-score"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={predictMutation.isPending}
                        >
                          {t('savePrediction')}
                        </Button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs"
          data-testid="mvp-voting-section"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-base font-bold text-foreground">
                {t('mvpTitle')}
              </h2>
            </div>
            {mvpData && (
              <Badge variant={mvpData.votingOpen ? 'default' : 'secondary'}>
                {mvpData.votingOpen ? t('mvpOpen') : t('mvpClosed')}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t('mvpSubtitle')}</p>

          {matches.length > 0 && (
            <select
              aria-label={t('selectMvpMatch')}
              value={activeMvpMatchId}
              onChange={(e) => setSelectedMvpMatchId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs font-semibold"
            >
              {matches.map((m) => {
                const home = m.homeTeamId
                  ? (teamsMap.get(m.homeTeamId) ?? tTournaments('tbdTeam'))
                  : tTournaments('tbdTeam');
                const away = m.awayTeamId
                  ? (teamsMap.get(m.awayTeamId) ?? tTournaments('tbdTeam'))
                  : tTournaments('tbdTeam');
                return (
                  <option key={m.id} value={m.id}>
                    {home} {m.homeScore}–{m.awayScore} {away} (
                    {tTournaments(`matchStatuses.${m.status}`)})
                  </option>
                );
              })}
            </select>
          )}

          {mvpData && mvpData.candidates.length > 0 ? (
            <div className="space-y-2">
              {mvpData.candidates.map((cand) => (
                <div
                  key={cand.playerId}
                  className="space-y-1 rounded-xl border border-border bg-background p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-foreground">
                        {cand.jerseyNumber !== null
                          ? `#${cand.jerseyNumber} `
                          : ''}
                        {cand.displayName}
                      </span>
                      <span className="ml-1.5 text-muted-foreground">
                        · {cand.teamName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-score font-bold">
                        {cand.votes} ({cand.percentage}%)
                      </span>
                      {mvpData.votingOpen && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={voteMvpMutation.isPending}
                          onClick={() => voteMvpMutation.mutate(cand.playerId)}
                        >
                          {t('voteButton')}
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${Math.min(100, cand.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t('mvpEmpty')}</p>
          )}
        </section>
      </div>

      <section className="space-y-3" data-testid="pickem-leaderboard-section">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-foreground">
            {t('leaderboardTitle')}
          </h2>
        </div>
        <DataTable
          data={leaderboardQuery.data ?? []}
          columns={columns}
          caption={t('leaderboardCaption')}
          emptyMessage={t('leaderboardEmpty')}
          searchPlaceholder={t('leaderboardSearch')}
        />
      </section>
    </div>
  );
}
