'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

type MyTeamSummary = components['schemas']['MyTeamSummaryDto'];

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

  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [licenseCode, setLicenseCode] = useState('');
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
      ]);
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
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

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]" data-testid="captain-hub">
      <div className="space-y-3">
        {teams.map((team) => {
          const isSelected = team.id === effectiveTeamId;
          return (
            <button
              key={team.id}
              type="button"
              onClick={() => setSelectedTeamId(team.id)}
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
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 sm:flex-row">
            <CardTitle>
              {t('rosterTitle', { team: selectedTeam.name })}
            </CardTitle>
            <Link
              href={`/tournaments/${selectedTeam.tournamentSlug}`}
              className={buttonVariants({ size: 'sm', variant: 'outline' })}
            >
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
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
                {players.map((player) => (
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3"
                  >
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
                        {player.licenseCode && (
                          <p className="font-mono text-xs text-muted-foreground">
                            {player.licenseCode}
                          </p>
                        )}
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
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
