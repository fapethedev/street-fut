'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, FileText, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  DataTable,
  createDataTableColumnHelper,
  type DataTableColumn,
} from '@/components/data-table/data-table';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';
import { extractApiErrorMessage } from '@/lib/utils';

type MatchRow = components['schemas']['MatchDto'];
const columnHelper = createDataTableColumnHelper<MatchRow>();

interface RefereeOption {
  userId: string;
  name: string;
  email: string;
}

interface ScheduleRefereesPanelProps {
  locale: AppLocale;
  organizationId: string;
  tournamentId: string;
  onDocumentQueued?: () => void;
}

export function ScheduleRefereesPanel({
  locale,
  organizationId,
  tournamentId,
  onDocumentQueued,
}: ScheduleRefereesPanelProps) {
  const t = useTranslations('dashboard.ops.schedule');
  const tOps = useTranslations('dashboard.ops');
  const tTournaments = useTranslations('tournaments');
  const queryClient = useQueryClient();

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assigningMatchId, setAssigningMatchId] = useState<string | null>(null);
  const [sheetPendingMatchId, setSheetPendingMatchId] = useState<string | null>(
    null,
  );

  const matchesQuery = useQuery({
    queryKey: ['tournament-matches', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/tournaments/{tournamentId}/matches',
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

  const refereesQuery = useQuery<RefereeOption[]>({
    queryKey: ['organization-referees', organizationId],
    queryFn: async () => {
      const result = await authClient.organization.getFullOrganization({
        query: { organizationId },
      });
      if (result.error || !result.data) {
        return [];
      }
      return (result.data.members ?? [])
        .filter((member) => {
          const roles = member.role.split(',').map((r) => r.trim());
          return roles.includes('referee') || roles.includes('organizer');
        })
        .map((member) => ({
          userId: member.userId,
          name: member.user.name,
          email: member.user.email,
        }));
    },
  });

  const generateMutation = useMutation({
    mutationFn: async (replaceScheduled: boolean) => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/tournaments/{id}/generate-schedule',
        {
          params: { path: { id: tournamentId } },
          body: { replaceScheduled },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async (result) => {
      setError(null);
      setNotice(t('generatedNotice', { count: result.matchesCreated }));
      await queryClient.invalidateQueries({
        queryKey: ['tournament-matches', tournamentId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  const assignRefereeMutation = useMutation({
    mutationFn: async ({
      matchId,
      refereeUserId,
    }: {
      matchId: string;
      refereeUserId: string | null;
    }) => {
      setAssigningMatchId(matchId);
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.PATCH(
        '/api/matches/{id}/assign-referee',
        {
          params: { path: { id: matchId } },
          body: { refereeUserId },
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
        queryKey: ['tournament-matches', tournamentId],
      });
    },
    onError: (err) => {
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
    onSettled: () => {
      setAssigningMatchId(null);
    },
  });

  const requestSheetMutation = useMutation({
    mutationFn: async (matchId: string) => {
      setSheetPendingMatchId(matchId);
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/documents/matches/{matchId}/sheet',
        {
          params: { path: { matchId } },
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
      setSheetPendingMatchId(null);
    },
  });

  const teamNamesById = useMemo(() => {
    const map = new Map<string, string>();
    for (const team of teamsQuery.data ?? []) {
      map.set(team.id, team.name);
    }
    return map;
  }, [teamsQuery.data]);

  const matches = matchesQuery.data ?? [];
  const referees = useMemo(() => refereesQuery.data ?? [], [refereesQuery.data]);

  const columns = useMemo<DataTableColumn<MatchRow>[]>(
    () => [
      columnHelper.accessor('round', {
        id: 'round',
        header: t('colRound'),
        cell: (info) => {
          const row = info.row.original;
          return (
            <span className="font-mono text-xs font-semibold">
              R{row.round}
              {row.leg > 1 ? ` · L${row.leg}` : ''}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: 'teams',
        header: t('colMatch'),
        enableSorting: false,
        cell: (info) => {
          const row = info.row.original;
          const home = row.homeTeamId
            ? (teamNamesById.get(row.homeTeamId) ?? tTournaments('tbdTeam'))
            : tTournaments('tbdTeam');
          const away = row.awayTeamId
            ? (teamNamesById.get(row.awayTeamId) ?? tTournaments('tbdTeam'))
            : tTournaments('tbdTeam');
          return (
            <span className="font-medium text-foreground">
              {home} <span className="text-muted-foreground">vs</span> {away}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: 'score',
        header: t('colScore'),
        enableSorting: false,
        meta: { align: 'center' },
        cell: (info) => {
          const row = info.row.original;
          return (
            <span className="font-mono font-bold">
              {row.homeScore} - {row.awayScore}
            </span>
          );
        },
      }),
      columnHelper.accessor('status', {
        id: 'status',
        header: t('colStatus'),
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
              {tTournaments(`matchStatuses.${status}`)}
            </Badge>
          );
        },
      }),
      columnHelper.display({
        id: 'referee',
        header: t('colReferee'),
        enableSorting: false,
        cell: (info) => {
          const row = info.row.original;
          const locked = row.status === 'FINISHED' || row.status === 'DISPUTED';
          return (
            <select
              aria-label={t('colReferee')}
              value={row.refereeUserId ?? ''}
              disabled={locked || assigningMatchId === row.id}
              onChange={(e) =>
                assignRefereeMutation.mutate({
                  matchId: row.id,
                  refereeUserId: e.target.value || null,
                })
              }
              className="h-9 max-w-[180px] rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <option value="">{t('unassignedReferee')}</option>
              {referees.map((ref) => (
                <option key={ref.userId} value={ref.userId}>
                  {ref.name}
                </option>
              ))}
            </select>
          );
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: t('colActions'),
        enableSorting: false,
        meta: { align: 'right' },
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex flex-wrap justify-end gap-1.5">
              <Link
                href={`/referee/match/${row.id}`}
                className={buttonVariants({ size: 'sm', variant: 'default' })}
              >
                <ShieldCheck
                  className="mr-1.5 h-3.5 w-3.5"
                  aria-hidden="true"
                />
                {t('openReferee')}
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={sheetPendingMatchId === row.id}
                onClick={() => requestSheetMutation.mutate(row.id)}
              >
                <FileText className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                {t('requestSheetPdf')}
              </Button>
            </div>
          );
        },
      }),
    ],
    [
      assignRefereeMutation,
      assigningMatchId,
      referees,
      requestSheetMutation,
      sheetPendingMatchId,
      t,
      tTournaments,
      teamNamesById,
    ],
  );

  return (
    <Card data-testid="schedule-referees-panel">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle>{t('caption')}</CardTitle>
        <Button
          type="button"
          disabled={generateMutation.isPending}
          onClick={() => generateMutation.mutate(matches.length > 0)}
          data-testid="generate-schedule-button"
        >
          <CalendarPlus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {generateMutation.isPending
            ? t('generating')
            : matches.length > 0
              ? t('regenerateButton')
              : t('generateButton')}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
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

        <DataTable
          caption={t('caption')}
          data={matches}
          columns={columns}
          isLoading={matchesQuery.isLoading}
          enableSearch={false}
          emptyMessage={t('empty')}
          pageSize={15}
          testId="dashboard-matches-table"
        />
      </CardContent>
    </Card>
  );
}
