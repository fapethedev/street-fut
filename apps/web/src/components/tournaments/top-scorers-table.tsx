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

type ScorerRow =
  components['schemas']['TournamentTopScorersDto']['scorers'][number];
const columnHelper = createDataTableColumnHelper<ScorerRow>();

interface TopScorersTableProps {
  tournamentSlug: string;
  rows: ScorerRow[];
}

export function TopScorersTable({
  tournamentSlug,
  rows,
}: TopScorersTableProps) {
  const t = useTranslations('tournaments.scorers');

  const columns = useMemo<DataTableColumn<ScorerRow>[]>(
    () => [
      columnHelper.accessor('rank', {
        header: t('colRank'),
        meta: { align: 'center' },
        cell: (info) => (
          <span className="font-mono font-bold">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor('displayName', {
        header: t('colPlayer'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <Link
              href={`/tournaments/${tournamentSlug}/players/${row.playerId}`}
              className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              {row.jerseyNumber !== null ? `#${row.jerseyNumber} ` : ''}
              {row.displayName}
            </Link>
          );
        },
      }),
      columnHelper.accessor('teamName', {
        header: t('colTeam'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <Link
              href={`/tournaments/${tournamentSlug}/teams/${row.teamId}`}
              className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {row.teamName}
            </Link>
          );
        },
      }),
      columnHelper.accessor('goals', {
        header: t('colGoals'),
        meta: { align: 'right' },
        cell: (info) => (
          <span className="font-mono font-bold text-foreground">
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor('assists', {
        header: t('colAssists'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('yellowCards', {
        header: t('colYellow'),
        meta: { align: 'right' },
      }),
      columnHelper.accessor('redCards', {
        header: t('colRed'),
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
      testId="top-scorers-table"
    />
  );
}
