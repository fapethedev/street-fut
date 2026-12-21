'use client';

import type { AppLocale } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, UserPlus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TeamCrest } from '@/components/ui/team-crest';
import { createBrowserApiClient } from '@/lib/api-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

interface TeamsRosterPanelProps {
  locale: AppLocale;
  tournamentId: string;
  onDocumentQueued?: () => void;
}

export function TeamsRosterPanel({
  locale,
  tournamentId,
  onDocumentQueued,
}: TeamsRosterPanelProps) {
  const t = useTranslations('dashboard.ops.teams');
  const tOps = useTranslations('dashboard.ops');
  const queryClient = useQueryClient();

  const teamNameId = useId();
  const shortNameId = useId();
  const seedId = useId();
  const playerNameId = useId();
  const jerseyId = useId();
  const licenseId = useId();

  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState('');
  const [shortName, setShortName] = useState('');
  const [seed, setSeed] = useState('');

  const [playerName, setPlayerName] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [licenseCode, setLicenseCode] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [licensePendingId, setLicensePendingId] = useState<string | null>(null);

  const teamsQuery = useQuery({
    queryKey: ['tournament-teams', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/tournaments/{tournamentId}/teams',
        {
          params: { path: { tournamentId } },
        },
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
  const selectedTeam =
    teams.find((team) => team.id === effectiveTeamId) ?? null;

  const playersQuery = useQuery({
    queryKey: ['team-players', effectiveTeamId],
    enabled: Boolean(effectiveTeamId),
    queryFn: async () => {
      if (!effectiveTeamId) return [];
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/teams/{teamId}/players',
        {
          params: { path: { teamId: effectiveTeamId } },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const addTeamMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const parsedSeed = seed.trim() ? Number.parseInt(seed.trim(), 10) : null;
      const { data, error: apiError, response } = await api.POST(
        '/api/tournaments/{tournamentId}/teams',
        {
          params: { path: { tournamentId } },
          body: {
            name: teamName.trim(),
            shortName: shortName.trim() || null,
            seed: Number.isNaN(parsedSeed) ? null : parsedSeed,
            eloRating: 1000,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async (created) => {
      setTeamName('');
      setShortName('');
      setSeed('');
      setError(null);
      setSelectedTeamId(created.id);
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({
        queryKey: ['tournament-teams', tournamentId],
      });
    },
    onError: (err) => {
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  const addPlayerMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveTeamId) {
        throw new Error('No team selected');
      }
      const api = createBrowserApiClient(locale);
      const parsedJersey = jerseyNumber.trim()
        ? Number.parseInt(jerseyNumber.trim(), 10)
        : null;
      const { data, error: apiError, response } = await api.POST(
        '/api/teams/{teamId}/players',
        {
          params: { path: { teamId: effectiveTeamId } },
          body: {
            displayName: playerName.trim(),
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
      setPlayerName('');
      setJerseyNumber('');
      setLicenseCode('');
      setError(null);
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({
        queryKey: ['team-players', effectiveTeamId],
      });
    },
    onError: (err) => {
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  const licensePdfMutation = useMutation({
    mutationFn: async (playerId: string) => {
      setLicensePendingId(playerId);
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
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({
        queryKey: ['tournament-documents', tournamentId],
      });
      onDocumentQueued?.();
    },
    onError: (err) => {
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
    onSettled: () => {
      setLicensePendingId(null);
    },
  });

  function handleAddTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    addTeamMutation.mutate();
  }

  function handleAddPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    addPlayerMutation.mutate();
  }

  const players = playersQuery.data ?? [];

  return (
    <div className="space-y-6" data-testid="teams-roster-panel">
      {error && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" aria-hidden="true" />
              <CardTitle>{t('addTeamHeading')}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <form
              onSubmit={handleAddTeam}
              className="space-y-3 rounded-lg border border-border bg-muted/20 p-4"
              data-testid="add-team-form"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor={teamNameId}>{t('teamNameLabel')}</Label>
                  <Input
                    id={teamNameId}
                    type="text"
                    required
                    minLength={2}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder={t('teamNamePlaceholder')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={shortNameId}>{t('shortNameLabel')}</Label>
                  <Input
                    id={shortNameId}
                    type="text"
                    maxLength={16}
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value.toUpperCase())}
                    placeholder={t('shortNamePlaceholder')}
                  />
                </div>
              </div>

              <div className="max-w-[200px] space-y-1.5">
                <Label htmlFor={seedId}>{t('seedLabel')}</Label>
                <Input
                  id={seedId}
                  type="number"
                  min={1}
                  max={1024}
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={addTeamMutation.isPending}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {addTeamMutation.isPending ? t('adding') : t('addTeamButton')}
              </Button>
            </form>

            {teams.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('emptyTeams')}</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {teams.map((team) => {
                  const isSelected = team.id === effectiveTeamId;
                  return (
                    <li key={team.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedTeamId(team.id)}
                        className={`flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm transition-colors ${
                          isSelected
                            ? 'bg-primary/10 font-semibold text-foreground'
                            : 'hover:bg-muted/40'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <TeamCrest
                            name={team.name}
                            shortName={team.shortName}
                            size="sm"
                          />
                          <span>{team.name}</span>
                          {team.shortName && (
                            <Badge variant="outline">{team.shortName}</Badge>
                          )}
                        </span>
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                          {team.seed !== null && <span>#{team.seed}</span>}
                          <span className="font-score font-semibold">
                            ELO {team.eloRating}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-primary" aria-hidden="true" />
                <CardTitle>
                  {selectedTeam
                    ? t('addPlayerHeading', { team: selectedTeam.name })
                    : t('selectTeamHint')}
                </CardTitle>
              </div>
              {selectedTeam && (
                <Badge variant="secondary">
                  {t('playersCount', { count: players.length })}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {!selectedTeam ? (
              <p className="text-sm text-muted-foreground">
                {t('selectTeamHint')}
              </p>
            ) : (
              <>
                <form
                  onSubmit={handleAddPlayer}
                  className="space-y-3 rounded-lg border border-border bg-muted/20 p-4"
                  data-testid="add-player-form"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor={playerNameId}>
                        {t('playerNameLabel')}
                      </Label>
                      <Input
                        id={playerNameId}
                        type="text"
                        required
                        minLength={2}
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        placeholder={t('playerNamePlaceholder')}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={jerseyId}>{t('jerseyLabel')}</Label>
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
                  </div>

                  <div className="max-w-xs space-y-1.5">
                    <Label htmlFor={licenseId}>{t('licenseLabel')}</Label>
                    <Input
                      id={licenseId}
                      type="text"
                      maxLength={64}
                      value={licenseCode}
                      onChange={(e) => setLicenseCode(e.target.value)}
                      placeholder="LIC-2026-001"
                    />
                  </div>

                  <Button type="submit" disabled={addPlayerMutation.isPending}>
                    <UserPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {addPlayerMutation.isPending
                      ? t('adding')
                      : t('addPlayerButton')}
                  </Button>
                </form>

                {players.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t('emptyPlayers')}
                  </p>
                ) : (
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {players.map((player) => (
                      <li
                        key={player.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          {player.jerseyNumber !== null && (
                            <span className="font-score inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-primary/15 px-2 text-xs font-extrabold text-foreground">
                              #{player.jerseyNumber}
                            </span>
                          )}
                          <div>
                            <p className="font-medium text-foreground">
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
                          disabled={licensePendingId === player.id}
                          onClick={() => licensePdfMutation.mutate(player.id)}
                        >
                          <FileText
                            className="mr-1.5 h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {t('generateLicensePdf')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
