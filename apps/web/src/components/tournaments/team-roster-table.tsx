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

type PlayerRow = components['schemas']['PlayerDto'];
const columnHelper = createDataTableColumnHelper<PlayerRow>();

interface TeamRosterTableProps {
  tournamentSlug: string;
  players: PlayerRow[];
}

export function TeamRosterTable({
  tournamentSlug,
  players,
}: TeamRosterTableProps) {
  const t = useTranslations('tournaments.teamProfile');

  const columns = useMemo<DataTableColumn<PlayerRow>[]>(
    () => [
      columnHelper.accessor('jerseyNumber', {
        header: t('colJersey'),
        meta: { align: 'center' },
        cell: (info) => {
          const num = info.getValue();
          return (
            <span className="font-mono font-bold text-foreground">
              {num !== null ? `#${num}` : '—'}
            </span>
          );
        },
      }),
      columnHelper.accessor('displayName', {
        header: t('colPlayer'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <Link
              href={`/tournaments/${tournamentSlug}/players/${row.id}`}
              className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              {row.displayName}
            </Link>
          );
        },
      }),
      columnHelper.accessor('licenseCode', {
        header: t('colLicense'),
        cell: (info) => (
          <span className="font-mono text-xs text-muted-foreground">
            {info.getValue() ?? '—'}
          </span>
        ),
      }),
    ],
    [t, tournamentSlug],
  );

  return (
    <DataTable
      caption={t('rosterCaption')}
      data={players}
      columns={columns}
      enableSearch={players.length > 5}
      emptyMessage={t('rosterEmpty')}
      pageSize={25}
      testId="team-roster-table"
    />
  );
}
