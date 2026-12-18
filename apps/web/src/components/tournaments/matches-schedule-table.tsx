'use client';

import type { MatchStatus, components } from '@street-fut/shared';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  DataTable,
  createDataTableColumnHelper,
  type DataTableColumn,
} from '@/components/data-table/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

type MatchRow = components['schemas']['MatchDto'];
type TeamRow = components['schemas']['TeamDto'];

interface EnrichedScheduleRow extends MatchRow {
  homeTeamName: string;
  awayTeamName: string;
  matchupSearch: string;
}

const columnHelper = createDataTableColumnHelper<EnrichedScheduleRow>();
const STATUS_FILTERS: ReadonlyArray<'ALL' | MatchStatus> = [
  'ALL',
  'SCHEDULED',
  'LIVE',
  'FINISHED',
  'DISPUTED',
];

interface MatchesScheduleTableProps {
  tournamentSlug: string;
  matches: MatchRow[];
  teams: TeamRow[];
}

export function MatchesScheduleTable({
  tournamentSlug,
  matches,
  teams,
}: MatchesScheduleTableProps) {
  const t = useTranslations('tournaments');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MatchStatus>('ALL');

  const teamsById = useMemo(
    () => new Map(teams.map((team) => [team.id, team])),
    [teams],
  );

  const enrichedRows = useMemo<EnrichedScheduleRow[]>(() => {
    return matches
      .filter((m) => statusFilter === 'ALL' || m.status === statusFilter)
      .map((match) => {
        const homeTeamName = match.homeTeamId
          ? (teamsById.get(match.homeTeamId)?.name ?? t('tbdTeam'))
          : t('tbdTeam');
        const awayTeamName = match.awayTeamId
          ? (teamsById.get(match.awayTeamId)?.name ?? t('tbdTeam'))
          : t('tbdTeam');
        return {
          ...match,
          homeTeamName,
          awayTeamName,
          matchupSearch: `${homeTeamName} ${awayTeamName} R${match.round}`,
        };
      });
  }, [matches, statusFilter, t, teamsById]);

  const columns = useMemo<DataTableColumn<EnrichedScheduleRow>[]>(
    () => [
      columnHelper.accessor('round', {
        header: t('schedule.colRound'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <span className="font-mono text-xs text-muted-foreground">
              {t('schedule.roundLabel', { round: row.round, leg: row.leg })}
            </span>
          );
        },
      }),
      columnHelper.accessor('matchupSearch', {
        header: t('schedule.colMatch'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              {row.homeTeamId ? (
                <Link
                  href={`/tournaments/${tournamentSlug}/teams/${row.homeTeamId}`}
                  className={`underline-offset-4 hover:underline ${
                    row.winnerTeamId === row.homeTeamId
                      ? 'font-bold text-foreground'
                      : 'font-medium text-foreground'
                  }`}
                >
                  {row.homeTeamName}
                </Link>
              ) : (
                <span className="text-muted-foreground">{row.homeTeamName}</span>
              )}
              <span className="text-xs text-muted-foreground">vs</span>
              {row.awayTeamId ? (
                <Link
                  href={`/tournaments/${tournamentSlug}/teams/${row.awayTeamId}`}
                  className={`underline-offset-4 hover:underline ${
                    row.winnerTeamId === row.awayTeamId
                      ? 'font-bold text-foreground'
                      : 'font-medium text-foreground'
                  }`}
                >
                  {row.awayTeamName}
                </Link>
              ) : (
                <span className="text-muted-foreground">{row.awayTeamName}</span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor('homeScore', {
        header: t('schedule.colScore'),
        meta: { align: 'center' },
        cell: (info) => {
          const row = info.row.original;
          return (
            <span className="font-mono text-sm font-bold text-foreground">
              {row.homeScore} - {row.awayScore}
            </span>
          );
        },
      }),
      columnHelper.accessor('status', {
        header: t('schedule.colStatus'),
        cell: (info) => {
          const status = info.row.original.status;
          return (
            <Badge
              variant={
                status === 'LIVE'
                  ? 'default'
                  : status === 'DISPUTED'
                    ? 'destructive'
                    : 'secondary'
              }
            >
              {t(`matchStatuses.${status}`)}
            </Badge>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: t('schedule.colAction'),
        meta: { align: 'right' },
        enableSorting: false,
        cell: (info) => (
          <Link
            href={`/referee/match/${info.row.original.id}`}
            className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
          >
            {t('schedule.openReferee')}
          </Link>
        ),
      }),
    ],
    [t, tournamentSlug],
  );

  return (
    <DataTable
      caption={t('schedule.caption')}
      data={enrichedRows}
      columns={columns}
      searchPlaceholder={t('schedule.searchPlaceholder')}
      emptyMessage={t('schedule.empty')}
      pageSize={15}
      testId="schedule-table"
      toolbar={
        <div className="flex flex-wrap gap-1" role="group">
          {STATUS_FILTERS.map((status) => (
            <Button
              key={status}
              type="button"
              size="sm"
              variant={statusFilter === status ? 'default' : 'outline'}
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(status)}
            >
              {t(`matchStatuses.${status}`)}
            </Button>
          ))}
        </div>
      }
    />
  );
}
