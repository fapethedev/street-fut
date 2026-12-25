'use client';

import type {
  AppLocale,
  LineupRole,
  PlayerAvailabilityStatus,
  components,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ClipboardCheck,
  ExternalLink,
  FileText,
  Lock,
  Save,
  UserPlus,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

type MyTeamSummary = components['schemas']['MyTeamSummaryDto'];
type MatchRow = components['schemas']['MatchDto'];
type LineupSelection = Record<string, LineupRole | 'NONE'>;

interface CaptainHubProps {
  locale: AppLocale;
  organizationId: string;
}

export function CaptainHub({ locale, organizationId }: CaptainHubProps) {
  const t = useTranslations('dashboard.captainSpace');
  const tTeams = useTranslations('dashboard.ops.teams');
  const tTournaments = useTranslations('tournaments');
  const tCommon = useTranslations('common.table');
  const queryClient = useQueryClient();

  const playerNameId = useId();
  const jerseyId = useId();
  const licenseId = useId();
  const matchSelectId = useId();

  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [draftLineup, setDraftLineup] = useState<LineupSelection | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [licenseCode, setLicenseCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const teamsQuery = useQuery<MyTeamSummary[]>({
    queryKey: ['captain-my-teams', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/teams/my-teams',
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const teams = teamsQuery.data ?? [];
  const effectiveTeamId =
    selectedTeamId && teams.some((team) => team.id === selectedTeamId)
      ? selectedTeamId
      : (teams[0]?.id ?? null);
  const selectedTeam = teams.find((team) => team.id === effectiveTeamId) ?? null;

  const playersQuery = useQuery({
    queryKey: ['team-players', effectiveTeamId],
    enabled: Boolean(effectiveTeamId),
    queryFn: async () => {
      if (!effectiveTeamId) return [];
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/teams/{teamId}/players',
        { params: { path: { teamId: effectiveTeamId } } },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const matchesQuery = useQuery<MatchRow[]>({
    queryKey: ['captain-team-matches', selectedTeam?.tournamentId, effectiveTeamId],
    enabled: Boolean(selectedTeam?.tournamentId && effectiveTeamId),
    queryFn: async () => {
      if (!selectedTeam) return [];
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/tournaments/{tournamentId}/matches',
        {
          params: {
            path: { tournamentId: selectedTeam.tournamentId },
            query: { status: 'SCHEDULED' },
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data.filter(
        (m) =>
          m.homeTeamId === effectiveTeamId || m.awayTeamId === effectiveTeamId,
      );
    },
  });

  const upcomingMatches = matchesQuery.data ?? [];
  const effectiveMatchId =
    selectedMatchId && upcomingMatches.some((m) => m.id === selectedMatchId)
      ? selectedMatchId
      : (upcomingMatches[0]?.id ?? null);

  const lineupsQuery = useQuery({
    queryKey: ['match-lineups', effectiveMatchId],
    enabled: Boolean(effectiveMatchId),
    queryFn: async () => {
      if (!effectiveMatchId) return null;
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/matches/{id}/lineups',
        { params: { path: { id: effectiveMatchId } } },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const lineupTeam =
    lineupsQuery.data?.homeTeam?.teamId === effectiveTeamId
      ? lineupsQuery.data?.homeTeam
      : lineupsQuery.data?.awayTeam?.teamId === effectiveTeamId
        ? lineupsQuery.data?.awayTeam
        : null;

  const currentLineupSelection: LineupSelection = (() => {
    if (draftLineup) return draftLineup;
    const map: LineupSelection = {};
    for (const p of lineupTeam?.players ?? []) {
      map[p.playerId] = p.lineupRole ?? 'NONE';
    }
    return map;
  })();

  const addPlayerMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveTeamId) throw new Error('No team selected');
      const api = createBrowserApiClient(locale);
      const parsedJersey = jerseyNumber.trim()
        ? Number.parseInt(jerseyNumber.trim(), 10)
        : null;
      const { data, error: apiError, response } = await api.POST(
        '/api/teams/{teamId}/players',
        {
          params: { path: { teamId: effectiveTeamId } },
          body: {
            displayName: displayName.trim(),
            jerseyNumber: Number.isNaN(parsedJersey) ? null : parsedJersey,
            licenseCode: licenseCode.trim() || null,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setDisplayName('');
      setJerseyNumber('');
      setLicenseCode('');
      setError(null);
      playSoundEffect('tapConfirm');
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['team-players', effectiveTeamId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['captain-my-teams', organizationId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['match-lineups', effectiveMatchId],
        }),
      ]);
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const availabilityMutation = useMutation({
    mutationFn: async (vars: {
      playerId: string;
      status: PlayerAvailabilityStatus;
    }) => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.PATCH(
        '/api/players/{id}/availability',
        {
          params: { path: { id: vars.playerId } },
          body: { status: vars.status },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      playSoundEffect('tapConfirm');
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['team-players', effectiveTeamId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['match-lineups', effectiveMatchId],
        }),
      ]);
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const saveLineupMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveMatchId || !effectiveTeamId) {
        throw new Error('Missing match or team selection');
      }
      const entries = Object.entries(currentLineupSelection)
        .filter(([, role]) => role === 'STARTER' || role === 'SUBSTITUTE')
        .map(([playerId, role]) => ({
          playerId,
          role: role as LineupRole,
        }));

      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.PUT(
        '/api/matches/{id}/lineup',
        {
          params: { path: { id: effectiveMatchId } },
          body: {
            teamId: effectiveTeamId,
            entries,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setDraftLineup(null);
      setError(null);
      setNotice(t('lineupSaved'));
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({
        queryKey: ['match-lineups', effectiveMatchId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  const licenseMutation = useMutation({
    mutationFn: async (playerId: string) => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/documents/players/{playerId}/license',
        {
          params: { path: { playerId } },
          body: { locale },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: () => playSoundEffect('tapConfirm'),
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    addPlayerMutation.mutate();
  }

  if (teamsQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  if (teams.length === 0) {
    return (
      <Card data-testid="captain-hub-empty">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {t('empty')}
        </CardContent>
      </Card>
    );
  }

  const players = playersQuery.data ?? [];
  const startersCount = Object.values(currentLineupSelection).filter(
    (v) => v === 'STARTER',
  ).length;
  const subsCount = Object.values(currentLineupSelection).filter(
    (v) => v === 'SUBSTITUTE',
  ).length;

  return (
    <div
      className="grid gap-6 lg:grid-cols-[300px_1fr]"
      data-testid="captain-hub"
    >
      <div className="space-y-3">
        {teams.map((team) => {
          const isSelected = team.id === effectiveTeamId;
          return (
            <button
              key={team.id}
              type="button"
              onClick={() => {
                setSelectedTeamId(team.id);
                setSelectedMatchId(null);
                setDraftLineup(null);
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-primary bg-primary/10 shadow-2xs'
                  : 'border-border bg-card hover:bg-muted/40'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <TeamCrest
                  name={team.name}
                  shortName={team.shortName}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    {team.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {team.tournamentName}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {tTournaments(`sports.variants.${team.sportVariant}`)}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {tTeams('playersCount', { count: team.playersCount })}
                    </span>
                  </div>
                </div>
              </div>
              <span className="font-score text-xs font-bold text-muted-foreground">
                {team.eloRating}
              </span>
            </button>
          );
        })}
      </div>

      {selectedTeam && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 sm:flex-row">
              <CardTitle>
                {t('rosterTitle', { team: selectedTeam.name })}
              </CardTitle>
              <Link
                href={`/tournaments/${selectedTeam.tournamentSlug}`}
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                <ExternalLink
                  className="mr-1.5 h-3.5 w-3.5"
                  aria-hidden="true"
                />
                {t('openPortal')}
              </Link>
            </CardHeader>
            <CardContent className="space-y-5">
              {error && (
                <p
                  role="alert"
                  className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
                >
                  {notice}
                </p>
              )}

              <form
                onSubmit={handleSubmit}
                className="grid gap-3 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-3"
              >
                <div className="space-y-1.5">
                  <Label htmlFor={playerNameId}>
                    {tTeams('playerNameLabel')}
                  </Label>
                  <Input
                    id={playerNameId}
                    required
                    minLength={2}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={tTeams('playerNamePlaceholder')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={jerseyId}>{tTeams('jerseyLabel')}</Label>
                  <Input
                    id={jerseyId}
                    type="number"
                    min={0}
                    max={999}
                    value={jerseyNumber}
                    onChange={(e) => setJerseyNumber(e.target.value)}
                    placeholder="10"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={licenseId}>{tTeams('licenseLabel')}</Label>
                  <Input
                    id={licenseId}
                    value={licenseCode}
                    onChange={(e) => setLicenseCode(e.target.value)}
                    placeholder="LIC-2026"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit" disabled={addPlayerMutation.isPending}>
                    <UserPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {tTeams('addPlayerButton')}
                  </Button>
                </div>
              </form>

              {players.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {tTeams('emptyPlayers')}
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {players.map((player) => {
                    const isSuspended =
                      player.availabilityStatus === 'SUSPENDED';

                    return (
                      <div
                        key={player.id}
                        className="flex flex-col gap-3 rounded-xl border border-border bg-background p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <span className="font-score inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-sm font-extrabold text-foreground">
                              {player.jerseyNumber !== null
                                ? `#${player.jerseyNumber}`
                                : '—'}
                            </span>
                            <div>
                              <p className="font-bold text-foreground">
                                {player.displayName}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant={
                                    isSuspended
                                      ? 'destructive'
                                      : player.availabilityStatus ===
                                          'AVAILABLE'
                                        ? 'default'
                                        : 'secondary'
                                  }
                                  className="text-[10px]"
                                >
                                  {t(
                                    `availability.${player.availabilityStatus}`,
                                  )}
                                </Badge>
                                {player.licenseCode && (
                                  <span className="font-mono text-[11px] text-muted-foreground">
                                    {player.licenseCode}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => licenseMutation.mutate(player.id)}
                            disabled={licenseMutation.isPending}
                          >
                            <FileText
                              className="mr-1 h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            PDF
                          </Button>
                        </div>

                        {!isSuspended && (
                          <div className="flex flex-wrap gap-1">
                            {(['AVAILABLE', 'INJURED', 'UNAVAILABLE'] as const).map(
                              (st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() =>
                                    availabilityMutation.mutate({
                                      playerId: player.id,
                                      status: st,
                                    })
                                  }
                                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                    player.availabilityStatus === st
                                      ? 'border-primary bg-primary/15 text-foreground'
                                      : 'border-border text-muted-foreground hover:text-foreground'
                                  }`}
                                >
                                  {t(`availability.${st}`)}
                                </button>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card data-testid="captain-lineup-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <ClipboardCheck
                  className="h-5 w-5 text-primary"
                  aria-hidden="true"
                />
                <CardTitle>{t('lineupHeading')}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {upcomingMatches.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('lineupNoMatch')}
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="w-full max-w-xs space-y-1.5">
                      <Label htmlFor={matchSelectId}>
                        {t('lineupMatchLabel')}
                      </Label>
                      <select
                        id={matchSelectId}
                        value={effectiveMatchId ?? ''}
                        onChange={(e) => {
                          setSelectedMatchId(e.target.value);
                          setDraftLineup(null);
                        }}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      >
                        {upcomingMatches.map((m) => (
                          <option key={m.id} value={m.id}>
                            {tTournaments('schedule.roundLabel', {
                              round: m.round,
                              leg: m.leg,
                            })}
                          </option>
                        ))}
                      </select>
                    </div>

                    {lineupsQuery.data && (
                      <Badge variant="outline" className="font-score">
                        {t('lineupCounts', {
                          starters: startersCount,
                          maxStarters: lineupsQuery.data.startersCount,
                          subs: subsCount,
                          maxSubs: lineupsQuery.data.maxSubstitutes,
                        })}
                      </Badge>
                    )}
                  </div>

                  {lineupTeam && (
                    <div className="space-y-2">
                      {lineupTeam.players.map((p) => {
                        const selectedRole =
                          currentLineupSelection[p.playerId] ?? 'NONE';

                        return (
                          <div
                            key={p.playerId}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                              p.isSuspended
                                ? 'border-destructive/40 bg-destructive/5'
                                : 'border-border bg-background'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="font-score inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-muted px-1.5 text-xs font-extrabold">
                                {p.jerseyNumber !== null
                                  ? `#${p.jerseyNumber}`
                                  : '—'}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-foreground">
                                  {p.displayName}
                                </p>
                                <div className="mt-0.5 flex flex-wrap gap-1">
                                  <Badge
                                    variant={
                                      p.rsvpStatus === 'CONFIRMED'
                                        ? 'default'
                                        : p.rsvpStatus === 'DECLINED'
                                          ? 'destructive'
                                          : 'outline'
                                    }
                                    className="text-[10px]"
                                  >
                                    {t(`rsvp.${p.rsvpStatus}`)}
                                  </Badge>
                                  {p.availabilityStatus !== 'AVAILABLE' && (
                                    <Badge
                                      variant={
                                        p.isSuspended
                                          ? 'destructive'
                                          : 'secondary'
                                      }
                                      className="text-[10px]"
                                    >
                                      {t(
                                        `availability.${p.isSuspended ? 'SUSPENDED' : p.availabilityStatus}`,
                                      )}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>

                            {p.isSuspended ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-destructive/15 px-2.5 py-1 text-xs font-bold text-destructive">
                                <Lock
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                {t('suspendedLocked', {
                                  count: Math.max(
                                    1,
                                    p.suspensionMatchesRemaining,
                                  ),
                                })}
                              </span>
                            ) : (
                              <select
                                aria-label={p.displayName}
                                value={selectedRole}
                                onChange={(e) =>
                                  setDraftLineup({
                                    ...currentLineupSelection,
                                    [p.playerId]: e.target.value as
                                      | LineupRole
                                      | 'NONE',
                                  })
                                }
                                className="h-9 rounded-md border border-input bg-background px-2.5 text-xs font-semibold"
                              >
                                <option value="NONE">
                                  {t('lineupRoles.NONE')}
                                </option>
                                <option value="STARTER">
                                  {t('lineupRoles.STARTER')}
                                </option>
                                <option value="SUBSTITUTE">
                                  {t('lineupRoles.SUBSTITUTE')}
                                </option>
                              </select>
                            )}
                          </div>
                        );
                      })}

                      <Button
                        type="button"
                        disabled={saveLineupMutation.isPending}
                        onClick={() => saveLineupMutation.mutate()}
                      >
                        <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        {saveLineupMutation.isPending
                          ? t('lineupSaving')
                          : t('lineupSave')}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
