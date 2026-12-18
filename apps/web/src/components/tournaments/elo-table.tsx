'use client';

import type { components } from '@street-fut/shared';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  DataTable,
  createDataTableColumnHelper,
  type DataTableColumn,
} from '@/components/data-table/data-table';
import { Link } from '@/i18n/navigation';

type EloRow =
  components['schemas']['TournamentEloRankingsDto']['rankings'][number];
const columnHelper = createDataTableColumnHelper<EloRow>();

interface EloTableProps {
  tournamentSlug: string;
  rows: EloRow[];
}

export function EloTable({ tournamentSlug, rows }: EloTableProps) {
  const t = useTranslations('tournaments.elo');

  const columns = useMemo<DataTableColumn<EloRow>[]>(
    () => [
      columnHelper.accessor('rank', {
        header: t('colRank'),
        meta: { align: 'center' },
        cell: (info) => (
          <span className="font-mono font-bold">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor('teamName', {
        header: t('colTeam'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <Link
              href={`/tournaments/${tournamentSlug}/teams/${row.teamId}`}
              className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              {row.teamName}
            </Link>
          );
        },
      }),
      columnHelper.accessor('currentElo', {
        header: t('colRating'),
        meta: { align: 'right' },
        cell: (info) => (
          <span className="font-mono font-bold text-foreground">
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor('cumulativeDelta', {
        header: t('colCumulativeDelta'),
        meta: { align: 'right' },
        cell: (info) => {
          const delta = info.getValue();
          return (
            <span
              className={
                delta > 0
                  ? 'font-mono text-emerald-700 dark:text-emerald-400'
                  : delta < 0
                    ? 'font-mono text-destructive'
                    : 'font-mono text-muted-foreground'
              }
            >
              {delta > 0 ? `+${delta}` : delta}
            </span>
          );
        },
      }),
      columnHelper.accessor('lastDelta', {
        header: t('colLastDelta'),
        meta: { align: 'right' },
        cell: (info) => {
          const delta = info.getValue();
          return (
            <span className="font-mono text-xs text-muted-foreground">
              {delta > 0 ? `+${delta}` : delta}
            </span>
          );
        },
      }),
      columnHelper.accessor('peakElo', {
        header: t('colPeak'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('matchesRated', {
        header: t('colMatches'),
        meta: { align: 'right' },
      }),
    ],
    [t, tournamentSlug],
  );

  return (
    <DataTable
      caption={t('caption')}
      data={rows}
      columns={columns}
      searchPlaceholder={t('searchPlaceholder')}
      emptyMessage={t('empty')}
      pageSize={20}
      testId="elo-table"
    />
  );
}
