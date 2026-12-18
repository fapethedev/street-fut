'use client';

import type { AppLocale } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useMemo, useState, type FormEvent } from 'react';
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
import { extractApiErrorMessage } from '@/lib/utils';

interface DisputesAuditPanelProps {
  locale: AppLocale;
  tournamentId: string;
}

export function DisputesAuditPanel({
  locale,
  tournamentId,
}: DisputesAuditPanelProps) {
  const t = useTranslations('dashboard.ops.audit');
  const tOps = useTranslations('dashboard.ops');
  const tTournaments = useTranslations('tournaments');
  const format = useFormatter();
  const queryClient = useQueryClient();

  const matchSelectId = useId();
  const homeScoreId = useId();
  const awayScoreId = useId();
  const statusId = useId();
  const reasonId = useId();

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [homeScore, setHomeScore] = useState('0');
  const [awayScore, setAwayScore] = useState('0');
  const [targetStatus, setTargetStatus] = useState<'FINISHED' | 'DISPUTED'>(
    'FINISHED',
  );
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const closedMatches = useMemo(
    () =>
      (matchesQuery.data ?? []).filter(
        (m) => m.status === 'FINISHED' || m.status === 'DISPUTED',
      ),
    [matchesQuery.data],
  );

  const effectiveMatchId =
    selectedMatchId && closedMatches.some((m) => m.id === selectedMatchId)
      ? selectedMatchId
      : (closedMatches[0]?.id ?? null);

  const teamNamesById = useMemo(() => {
    const map = new Map<string, string>();
    for (const team of teamsQuery.data ?? []) {
      map.set(team.id, team.name);
    }
    return map;
  }, [teamsQuery.data]);

  const auditLogsQuery = useQuery({
    queryKey: ['match-audit-logs', effectiveMatchId],
    enabled: Boolean(effectiveMatchId),
    queryFn: async () => {
      if (!effectiveMatchId) return [];
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/matches/{id}/audit-logs',
        {
          params: { path: { id: effectiveMatchId } },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const correctMutation = useMutation({
    mutationFn: async () => {
      if (!effectiveMatchId) throw new Error('No match selected');
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/matches/{id}/correct',
        {
          params: { path: { id: effectiveMatchId } },
          body: {
            homeScore: Math.max(0, Number.parseInt(homeScore, 10) || 0),
            awayScore: Math.max(0, Number.parseInt(awayScore, 10) || 0),
            status: targetStatus,
            reason: reason.trim(),
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setReason('');
      setError(null);
      setNotice(t('correctedNotice'));
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['tournament-matches', tournamentId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['match-audit-logs', effectiveMatchId],
        }),
      ]);
    },
    onError: (err) => {
      setNotice(null);
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  function handleSelectMatch(nextId: string) {
    setSelectedMatchId(nextId);
    const chosen = closedMatches.find((m) => m.id === nextId);
    if (chosen) {
      setHomeScore(String(chosen.homeScore));
      setAwayScore(String(chosen.awayScore));
      setTargetStatus(chosen.status === 'DISPUTED' ? 'DISPUTED' : 'FINISHED');
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    correctMutation.mutate();
  }

  const auditLogs = auditLogsQuery.data ?? [];

  return (
    <Card data-testid="disputes-audit-panel">
      <CardHeader>
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-primary" aria-hidden="true" />
          <CardTitle>{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {closedMatches.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor={matchSelectId}>{t('selectMatchLabel')}</Label>
              <select
                id={matchSelectId}
                value={effectiveMatchId ?? ''}
                onChange={(e) => handleSelectMatch(e.target.value)}
                className="flex h-10 w-full max-w-lg rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {closedMatches.map((m) => {
                  const home = m.homeTeamId
                    ? (teamNamesById.get(m.homeTeamId) ??
                      tTournaments('tbdTeam'))
                    : tTournaments('tbdTeam');
                  const away = m.awayTeamId
                    ? (teamNamesById.get(m.awayTeamId) ??
                      tTournaments('tbdTeam'))
                    : tTournaments('tbdTeam');
                  return (
                    <option key={m.id} value={m.id}>
                      R{m.round}: {home} {m.homeScore} - {m.awayScore} {away} (
                      {tTournaments(`matchStatuses.${m.status}`)})
                    </option>
                  );
                })}
              </select>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-lg border border-border bg-muted/20 p-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor={homeScoreId}>{t('homeScoreLabel')}</Label>
                  <Input
                    id={homeScoreId}
                    type="number"
                    min={0}
                    required
                    value={homeScore}
                    onChange={(e) => setHomeScore(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={awayScoreId}>{t('awayScoreLabel')}</Label>
                  <Input
                    id={awayScoreId}
                    type="number"
                    min={0}
                    required
                    value={awayScore}
                    onChange={(e) => setAwayScore(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={statusId}>{t('statusLabel')}</Label>
                  <select
                    id={statusId}
                    value={targetStatus}
                    onChange={(e) =>
                      setTargetStatus(
                        e.target.value as 'FINISHED' | 'DISPUTED',
                      )
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <option value="FINISHED">
                      {tTournaments('matchStatuses.FINISHED')}
                    </option>
                    <option value="DISPUTED">
                      {tTournaments('matchStatuses.DISPUTED')}
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={reasonId}>{t('reasonLabel')}</Label>
                <Input
                  id={reasonId}
                  type="text"
                  required
                  minLength={5}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t('reasonPlaceholder')}
                />
              </div>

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

              <Button type="submit" disabled={correctMutation.isPending}>
                {correctMutation.isPending
                  ? t('submitting')
                  : t('submitCorrection')}
              </Button>
            </form>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold">{t('logsTitle')}</h3>
              {auditLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('logsEmpty')}
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {auditLogs.map((entry) => (
                    <li key={entry.id} className="space-y-1 px-4 py-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="outline">{entry.action}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {format.dateTime(new Date(entry.createdAt), {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                      </div>
                      {entry.reason && (
                        <p className="text-foreground">{entry.reason}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
