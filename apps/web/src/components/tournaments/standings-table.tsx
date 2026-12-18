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

type StandingRow =
  components['schemas']['TournamentStandingsDto']['standings'][number];
const columnHelper = createDataTableColumnHelper<StandingRow>();

interface StandingsTableProps {
  tournamentSlug: string;
  rows: StandingRow[];
}

export function StandingsTable({ tournamentSlug, rows }: StandingsTableProps) {
  const t = useTranslations('tournaments.standings');

  const columns = useMemo<DataTableColumn<StandingRow>[]>(
    () => [
      columnHelper.accessor('position', {
        header: t('colPos'),
        meta: { align: 'center' },
        cell: (info) => (
          <span className="font-mono font-bold text-foreground">
            {info.getValue()}
          </span>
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
      columnHelper.accessor('played', {
        header: t('colPlayed'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('won', {
        header: t('colWon'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('drawn', {
        header: t('colDrawn'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('lost', {
        header: t('colLost'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('goalsFor', {
        header: t('colGoalsFor'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('goalsAgainst', {
        header: t('colGoalsAgainst'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('goalDifference', {
        header: t('colGoalDiff'),
        meta: { align: 'right' },
        cell: (info) => {
          const val = info.getValue();
          return (
            <span
              className={
                val > 0
                  ? 'font-medium text-emerald-700 dark:text-emerald-400'
                  : val < 0
                    ? 'font-medium text-destructive'
                    : 'text-muted-foreground'
              }
            >
              {val > 0 ? `+${val}` : val}
            </span>
          );
        },
      }),
      columnHelper.accessor('points', {
        header: t('colPoints'),
        meta: { align: 'right' },
        cell: (info) => (
          <span className="font-mono font-bold text-foreground">
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.display({
        id: 'recentForm',
        header: t('colForm'),
        enableSorting: false,
        cell: (info) => {
          const form = info.row.original.recentForm;
          if (!form || form.length === 0) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          return (
            <div className="flex items-center gap-1">
              {form.map((res, idx) => (
                <span
                  key={`${info.row.original.teamId}-${idx}`}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                    res === 'W'
                      ? 'bg-emerald-600 text-white'
                      : res === 'D'
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-destructive/90 text-destructive-foreground'
                  }`}
                >
                  {t(`form.${res}`)}
                </span>
              ))}
            </div>
          );
        },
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
      testId="standings-table"
    />
  );
}
