'use client';

import {
  SPORT_CATEGORIES,
  SPORT_PRESETS,
  TOURNAMENT_SORT_FIELDS,
  getSportPreset,
  type AppLocale,
  type SportCategory,
  type SportVariant,
  type TournamentFormat,
  type TournamentSortField,
  type components,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PaginationState, SortingState } from '@tanstack/react-table';
import { ExternalLink, Plus, Settings2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  DataTable,
  createDataTableColumnHelper,
  type DataTableColumn,
} from '@/components/data-table/data-table';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage, slugify } from '@/lib/utils';

type TournamentRow = components['schemas']['TournamentDto'];
const columnHelper = createDataTableColumnHelper<TournamentRow>();

function isTournamentSortField(value: string): value is TournamentSortField {
  return (TOURNAMENT_SORT_FIELDS as readonly string[]).includes(value);
}

interface TournamentsManagerProps {
  locale: AppLocale;
  organizationId: string;
}

export function TournamentsManager({
  locale,
  organizationId,
}: TournamentsManagerProps) {
  const t = useTranslations('dashboard.tournaments');
  const tTournaments = useTranslations('tournaments');
  const format = useFormatter();
  const queryClient = useQueryClient();

  const nameId = useId();
  const slugId = useId();
  const sportCategoryId = useId();
  const sportVariantId = useId();
  const sportId = useId();
  const seasonId = useId();
  const formatId = useId();
  const doubleRrId = useId();

  // Server-driven TanStack Table state
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'createdAt', desc: true },
  ]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'ALL' | TournamentFormat>(
    'ALL',
  );

  // Create tournament form state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [sportCategory, setSportCategory] = useState<SportCategory>('FOOTBALL');
  const [sportVariant, setSportVariant] =
    useState<SportVariant>('football_5v5');
  const [sportOrGame, setSportOrGame] = useState('Football 5v5');
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [tournamentFormat, setTournamentFormat] =
    useState<TournamentFormat>('LEAGUE');
  const [isDoubleRoundRobin, setIsDoubleRoundRobin] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const variantsForCategory = useMemo(
    () => SPORT_PRESETS.filter((preset) => preset.category === sportCategory),
    [sportCategory],
  );
  const activePreset = useMemo(
    () => getSportPreset(sportVariant),
    [sportVariant],
  );

  const activeSort = sorting[0];
  const sortBy: TournamentSortField =
    activeSort && isTournamentSortField(activeSort.id)
      ? activeSort.id
      : 'createdAt';
  const sortOrder: 'asc' | 'desc' = activeSort
    ? activeSort.desc
      ? 'desc'
      : 'asc'
    : 'desc';

  const tournamentsQuery = useQuery({
    queryKey: [
      'dashboard-tournaments',
      organizationId,
      pagination.pageIndex,
      pagination.pageSize,
      search.trim(),
      formatFilter,
      sortBy,
      sortOrder,
    ],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/tournaments',
        {
          params: {
            query: {
              organizationId,
              page: pagination.pageIndex + 1,
              limit: pagination.pageSize,
              search: search.trim() || undefined,
              format: formatFilter === 'ALL' ? undefined : formatFilter,
              sortBy,
              sortOrder,
            },
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const seasonsQuery = useQuery({
    queryKey: ['org-seasons', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/seasons');
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const resolvedSlug = slugify(slug || name);
      const presetRules = activePreset.rules;
      const { data, error: apiError, response } = await api.POST(
        '/api/tournaments',
        {
          body: {
            name: name.trim(),
            slug: resolvedSlug,
            seasonId: selectedSeasonId || null,
            sportOrGame: sportOrGame.trim() || activePreset.labelFr,
            sportCategory,
            sportVariant,
            format: tournamentFormat,
            defaultLocale: locale,
            isDoubleRoundRobin:
              tournamentFormat === 'LEAGUE' ? isDoubleRoundRobin : false,
            pointsWin: presetRules.pointsWin,
            pointsDraw: presetRules.pointsDraw,
            pointsLoss: presetRules.pointsLoss,
            eloKFactor: 32,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setName('');
      setSlug('');
      setSlugTouched(false);
      setSelectedSeasonId('');
      setIsDoubleRoundRobin(false);
      setError(null);
      setNotice(t('createdNotice'));
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({
        queryKey: ['dashboard-tournaments', organizationId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(t('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  function handleCategoryChange(nextCategory: SportCategory) {
    setSportCategory(nextCategory);
    const firstVariant = SPORT_PRESETS.find((p) => p.category === nextCategory);
    if (firstVariant) {
      setSportVariant(firstVariant.variant);
      setSportOrGame(
        locale === 'en' ? firstVariant.labelEn : firstVariant.labelFr,
      );
    }
  }

  function handleVariantChange(nextVariant: SportVariant) {
    setSportVariant(nextVariant);
    const preset = getSportPreset(nextVariant);
    setSportOrGame(locale === 'en' ? preset.labelEn : preset.labelFr);
  }

  function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    createMutation.mutate();
  }

  const columns = useMemo<DataTableColumn<TournamentRow>[]>(
    () => [
      columnHelper.accessor('name', {
        id: 'name',
        header: t('colName'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">{row.name}</p>
              <p className="font-mono text-xs text-muted-foreground">
                /{row.slug}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('sportVariant', {
        id: 'sportVariant',
        header: t('colSport'),
        enableSorting: false,
        cell: (info) => (
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">
              {tTournaments(`sports.variants.${info.row.original.sportVariant}`)}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {info.row.original.sportOrGame}
            </span>
          </div>
        ),
      }),
      columnHelper.accessor('format', {
        id: 'format',
        header: t('colFormat'),
        enableSorting: false,
        cell: (info) => (
          <Badge variant="outline">
            {tTournaments(`formats.${info.row.original.format}`)}
          </Badge>
        ),
      }),
      columnHelper.accessor('status', {
        id: 'status',
        header: t('colStatus'),
        cell: (info) => (
          <Badge variant="secondary">
            {tTournaments(`statuses.${info.row.original.status}`)}
          </Badge>
        ),
      }),
      columnHelper.accessor('createdAt', {
        id: 'createdAt',
        header: t('colCreated'),
        cell: (info) =>
          format.dateTime(new Date(info.row.original.createdAt), {
            dateStyle: 'medium',
          }),
      }),
      columnHelper.display({
        id: 'actions',
        header: t('colActions'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex flex-wrap justify-end gap-2">
              <Link
                href={`/dashboard/tournaments/${row.slug}`}
                className={buttonVariants({ size: 'sm', variant: 'default' })}
              >
                <Settings2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {t('manageAction')}
              </Link>
              <Link
                href={`/tournaments/${row.slug}`}
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                <ExternalLink
                  className="mr-1.5 h-3.5 w-3.5"
                  aria-hidden="true"
                />
                {t('publicPortalAction')}
              </Link>
            </div>
          );
        },
      }),
    ],
    [format, t, tTournaments],
  );

  const items = tournamentsQuery.data?.items ?? [];
  const total = tournamentsQuery.data?.total ?? 0;

  return (
    <div className="space-y-6">
      <Card data-testid="create-tournament-card">
        <CardHeader>
          <CardTitle>{t('createHeading')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreateSubmit}
            className="space-y-4"
            data-testid="create-tournament-form"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor={nameId}>{t('nameLabel')}</Label>
                <Input
                  id={nameId}
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => {
                    const next = e.target.value;
                    setName(next);
                    if (!slugTouched) {
                      setSlug(slugify(next));
                    }
                  }}
                  placeholder={t('namePlaceholder')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={slugId}>{t('slugLabel')}</Label>
                <Input
                  id={slugId}
                  type="text"
                  required
                  minLength={2}
                  pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase());
                  }}
                  placeholder={t('slugPlaceholder')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={formatId}>{t('formatLabel')}</Label>
                <select
                  id={formatId}
                  value={tournamentFormat}
                  onChange={(e) =>
                    setTournamentFormat(e.target.value as TournamentFormat)
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <option value="LEAGUE">
                    {tTournaments('formats.LEAGUE')}
                  </option>
                  <option value="KNOCKOUT">
                    {tTournaments('formats.KNOCKOUT')}
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={sportCategoryId}>
                  {t('sportCategoryLabel')}
                </Label>
                <select
                  id={sportCategoryId}
                  value={sportCategory}
                  onChange={(e) =>
                    handleCategoryChange(e.target.value as SportCategory)
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {SPORT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {tTournaments(`sports.categories.${category}`)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={sportVariantId}>{t('sportVariantLabel')}</Label>
                <select
                  id={sportVariantId}
                  value={sportVariant}
                  onChange={(e) =>
                    handleVariantChange(e.target.value as SportVariant)
                  }
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {variantsForCategory.map((preset) => (
                    <option key={preset.variant} value={preset.variant}>
                      {tTournaments(`sports.variants.${preset.variant}`)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={sportId}>{t('sportLabel')}</Label>
                <Input
                  id={sportId}
                  type="text"
                  required
                  minLength={2}
                  value={sportOrGame}
                  onChange={(e) => setSportOrGame(e.target.value)}
                  placeholder={t('sportPlaceholder')}
                />
              </div>

              {(seasonsQuery.data ?? []).length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor={seasonId}>{t('seasonLabel')}</Label>
                  <select
                    id={seasonId}
                    value={selectedSeasonId}
                    onChange={(e) => setSelectedSeasonId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">{t('noSeason')}</option>
                    {(seasonsQuery.data ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <Badge variant="outline">
                {tTournaments(
                  `scoringModes.${activePreset.rules.scoringMode}`,
                )}
              </Badge>
              <span>
                {t('rulesPreview', {
                  starters: activePreset.rules.startersCount,
                  win: activePreset.rules.pointsWin,
                  draw: activePreset.rules.pointsDraw,
                  loss: activePreset.rules.pointsLoss,
                })}
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="text-foreground">
                {locale === 'en'
                  ? activePreset.descriptionEn
                  : activePreset.descriptionFr}
              </span>
            </div>

            {tournamentFormat === 'LEAGUE' && (
              <label
                htmlFor={doubleRrId}
                className="flex items-center gap-2 text-sm text-foreground"
              >
                <input
                  id={doubleRrId}
                  type="checkbox"
                  checked={isDoubleRoundRobin}
                  onChange={(e) => setIsDoubleRoundRobin(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-primary"
                />
                {t('doubleRoundRobin')}
              </label>
            )}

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

            <Button type="submit" disabled={createMutation.isPending}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {createMutation.isPending ? t('creating') : t('createButton')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
          <CardDescription>{t('caption')}</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            caption={t('caption')}
            data={items}
            columns={columns}
            isLoading={tournamentsQuery.isLoading}
            searchPlaceholder={t('searchPlaceholder')}
            emptyMessage={t('empty')}
            manualSorting
            sorting={sorting}
            onSortingChange={(updater) => {
              setSorting(updater);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
            manualPagination
            pagination={pagination}
            onPaginationChange={setPagination}
            rowCount={total}
            manualFiltering
            globalFilter={search}
            onGlobalFilterChange={(value) => {
              setSearch(value);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
            toolbar={
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'LEAGUE', 'KNOCKOUT'] as const).map((item) => (
                  <Button
                    key={item}
                    type="button"
                    size="sm"
                    variant={formatFilter === item ? 'default' : 'outline'}
                    onClick={() => {
                      setFormatFilter(item);
                      setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                    }}
                  >
                    {item === 'ALL'
                      ? t('filterFormatAll')
                      : tTournaments(`formats.${item}`)}
                  </Button>
                ))}
              </div>
            }
            testId="dashboard-tournaments-table"
          />
        </CardContent>
      </Card>
    </div>
  );
}
