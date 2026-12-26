'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  CalendarRange,
  Copy,
  Download,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage, slugify } from '@/lib/utils';

type SeasonDto = components['schemas']['SeasonDto'];
type ArchiveDto = components['schemas']['SeasonArchiveDto'];

interface SeasonsArchivesHubProps {
  locale: AppLocale;
  organizationId: string;
}

export function SeasonsArchivesHub({
  locale,
  organizationId,
}: SeasonsArchivesHubProps) {
  const t = useTranslations('dashboard.archivesSpace');
  const format = useFormatter();
  const queryClient = useQueryClient();

  const seasonNameId = useId();
  const seasonSlugId = useId();
  const sourceTourId = useId();
  const targetTourId = useId();
  const preserveEloId = useId();
  const archiveScopeId = useId();
  const archiveTargetId = useId();

  const [seasonName, setSeasonName] = useState('');
  const [seasonSlug, setSeasonSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);

  const [cloneSourceId, setCloneSourceId] = useState('');
  const [cloneTargetId, setCloneTargetId] = useState('');
  const [preserveElo, setPreserveElo] = useState(false);

  const [archiveScope, setArchiveScope] = useState<'SEASON' | 'TOURNAMENT'>(
    'TOURNAMENT',
  );
  const [archiveTargetValue, setArchiveTargetValue] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const seasonsQuery = useQuery({
    queryKey: ['org-seasons', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET('/api/seasons');
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const tournamentsQuery = useQuery({
    queryKey: ['archives-org-tournaments', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/tournaments', {
        params: {
          query: {
            organizationId,
            page: 1,
            limit: 100,
            sortBy: 'createdAt',
            sortOrder: 'desc',
          },
        },
      });
      if (!response.ok || !data) return [];
      return data.items;
    },
  });

  const archivesQuery = useQuery({
    queryKey: ['org-archives', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } =
        await api.GET('/api/archives');
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    refetchInterval: (q) => {
      const list = q.state.data ?? [];
      return list.some((a) => a.status === 'PENDING') ? 2000 : false;
    },
  });

  const createSeasonMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/seasons', {
        body: {
          name: seasonName.trim(),
          slug: slugify(seasonSlug || seasonName),
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setSeasonName('');
      setSeasonSlug('');
      setSlugTouched(false);
      setError(null);
      setNotice(t('seasonCreatedNotice'));
      await queryClient.invalidateQueries({
        queryKey: ['org-seasons', organizationId],
      });
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const archiveSeasonMutation = useMutation({
    mutationFn: async (seasonId: string) => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.PATCH('/api/seasons/{id}', {
        params: { path: { id: seasonId } },
        body: {
          status: 'ARCHIVED',
          archiveLinkedTournaments: true,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      setNotice(t('seasonArchivedNotice'));
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['org-seasons', organizationId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['archives-org-tournaments', organizationId],
        }),
      ]);
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const cloneMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/tournaments/{id}/clone-rosters', {
        params: { path: { id: cloneTargetId } },
        body: {
          sourceTournamentId: cloneSourceId,
          preserveElo,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: (res) => {
      setError(null);
      setNotice(
        t('cloneSuccess', {
          teamsCloned: res.teamsCloned,
          playersCloned: res.playersCloned,
          teamsSkipped: res.teamsSkipped,
        }),
      );
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const requestArchiveMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/archives', {
        body:
          archiveScope === 'SEASON'
            ? { scope: 'SEASON', seasonId: archiveTargetValue, locale }
            : {
                scope: 'TOURNAMENT',
                tournamentId: archiveTargetValue,
                locale,
              },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setError(null);
      setNotice(t('archiveQueuedNotice'));
      await queryClient.invalidateQueries({
        queryKey: ['org-archives', organizationId],
      });
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const seasons: SeasonDto[] = seasonsQuery.data ?? [];
  const tournaments = tournamentsQuery.data ?? [];
  const archives: ArchiveDto[] = archivesQuery.data ?? [];

  function handleCreateSeason(e: FormEvent) {
    e.preventDefault();
    if (seasonName.trim().length < 2) return;
    createSeasonMutation.mutate();
  }

  return (
    <div className="space-y-6" data-testid="seasons-archives-hub">
      {error && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-md bg-primary/10 px-4 py-2 text-sm font-medium text-foreground"
        >
          {notice}
        </p>
      )}

      {/* 1. Seasons management */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CalendarRange
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />
            <CardTitle>{t('seasonsTitle')}</CardTitle>
          </div>
          <CardDescription>{t('seasonsSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleCreateSeason}
            className="grid gap-3 sm:grid-cols-12 sm:items-end"
          >
            <div className="space-y-1 sm:col-span-5">
              <Label htmlFor={seasonNameId}>{t('seasonNameLabel')}</Label>
              <Input
                id={seasonNameId}
                value={seasonName}
                onChange={(e) => {
                  const val = e.target.value;
                  setSeasonName(val);
                  if (!slugTouched) setSeasonSlug(slugify(val));
                }}
                placeholder={t('seasonNamePlaceholder')}
                required
                minLength={2}
              />
            </div>

            <div className="space-y-1 sm:col-span-4">
              <Label htmlFor={seasonSlugId}>{t('seasonSlugLabel')}</Label>
              <Input
                id={seasonSlugId}
                value={seasonSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSeasonSlug(slugify(e.target.value));
                }}
                placeholder="saison-2026-2027"
                required
              />
            </div>

            <div className="sm:col-span-3">
              <Button
                type="submit"
                className="w-full"
                disabled={createSeasonMutation.isPending}
              >
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {t('createSeasonButton')}
              </Button>
            </div>
          </form>

          {seasons.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('seasonsEmpty')}</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {seasons.map((season) => (
                <li
                  key={season.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {season.name}
                      </span>
                      <Badge
                        variant={
                          season.status === 'ACTIVE' ? 'default' : 'secondary'
                        }
                      >
                        {t(`seasonStatuses.${season.status}`)}
                      </Badge>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">
                      /{season.slug} ·{' '}
                      {t('tournamentsCount', {
                        count: season.tournamentsCount,
                      })}
                    </p>
                  </div>

                  {season.status === 'ACTIVE' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={archiveSeasonMutation.isPending}
                      onClick={() => archiveSeasonMutation.mutate(season.id)}
                    >
                      <Archive className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      {t('archiveSeasonButton')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* 2. Inter-season roster cloning */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Copy className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle>{t('cloneTitle')}</CardTitle>
          </div>
          <CardDescription>{t('cloneSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={sourceTourId}>{t('sourceTournamentLabel')}</Label>
              <select
                id={sourceTourId}
                value={cloneSourceId}
                onChange={(e) => setCloneSourceId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{t('selectTournament')}</option>
                {tournaments.map((tour) => (
                  <option key={tour.id} value={tour.id}>
                    {tour.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor={targetTourId}>{t('targetTournamentLabel')}</Label>
              <select
                id={targetTourId}
                value={cloneTargetId}
                onChange={(e) => setCloneTargetId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{t('selectTournament')}</option>
                {tournaments.map((tour) => (
                  <option key={tour.id} value={tour.id}>
                    {tour.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label
              htmlFor={preserveEloId}
              className="flex cursor-pointer items-center gap-2 text-sm text-foreground"
            >
              <input
                id={preserveEloId}
                type="checkbox"
                checked={preserveElo}
                onChange={(e) => setPreserveElo(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>{t('preserveEloLabel')}</span>
            </label>

            <Button
              type="button"
              disabled={
                !cloneSourceId ||
                !cloneTargetId ||
                cloneSourceId === cloneTargetId ||
                cloneMutation.isPending
              }
              onClick={() => cloneMutation.mutate()}
              data-testid="clone-rosters-button"
            >
              <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {cloneMutation.isPending ? t('cloning') : t('cloneButton')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 3. ZIP Archives Center */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Archive className="h-5 w-5 text-primary" aria-hidden="true" />
              <CardTitle>{t('archivesTitle')}</CardTitle>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void archivesQuery.refetch()}
            >
              <RefreshCw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {t('refresh')}
            </Button>
          </div>
          <CardDescription>{t('archivesSubtitle')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor={archiveScopeId}>{t('archiveScopeLabel')}</Label>
              <select
                id={archiveScopeId}
                value={archiveScope}
                onChange={(e) => {
                  setArchiveScope(
                    e.target.value === 'SEASON' ? 'SEASON' : 'TOURNAMENT',
                  );
                  setArchiveTargetValue('');
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="TOURNAMENT">{t('scopes.TOURNAMENT')}</option>
                <option value="SEASON">{t('scopes.SEASON')}</option>
              </select>
            </div>

            <div className="space-y-1 sm:col-span-6">
              <Label htmlFor={archiveTargetId}>
                {t('archiveTargetLabel')}
              </Label>
              <select
                id={archiveTargetId}
                value={archiveTargetValue}
                onChange={(e) => setArchiveTargetValue(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{t('selectTarget')}</option>
                {archiveScope === 'SEASON'
                  ? seasons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))
                  : tournaments.map((tour) => (
                      <option key={tour.id} value={tour.id}>
                        {tour.name}
                      </option>
                    ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <Button
                type="button"
                className="w-full"
                disabled={
                  !archiveTargetValue || requestArchiveMutation.isPending
                }
                onClick={() => requestArchiveMutation.mutate()}
                data-testid="request-archive-button"
              >
                <Archive className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {t('generateArchiveButton')}
              </Button>
            </div>
          </div>

          {archives.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('archivesEmpty')}
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {archives.map((arch) => (
                <li
                  key={arch.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  data-testid={`archive-row-${arch.status}`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {arch.fileName}
                      </span>
                      <Badge
                        variant={
                          arch.status === 'READY'
                            ? 'default'
                            : arch.status === 'FAILED'
                              ? 'destructive'
                              : 'secondary'
                        }
                      >
                        {t(`archiveStatuses.${arch.status}`)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t(`scopes.${arch.scope}`)} ·{' '}
                      {Math.max(1, Math.round(arch.sizeBytes / 1024))} KB ·{' '}
                      {format.dateTime(new Date(arch.createdAt), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>

                  {arch.status === 'READY' && (
                    <a
                      href={`/api/archives/${arch.id}/download`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('downloadZip')}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
