'use client';

import type { AppLocale } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { createBrowserApiClient } from '@/lib/api-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

interface DisciplinePanelProps {
  locale: AppLocale;
  tournamentId: string;
}

export function DisciplinePanel({
  locale,
  tournamentId,
}: DisciplinePanelProps) {
  const t = useTranslations('dashboard.ops.discipline');
  const tOps = useTranslations('dashboard.ops');
  const queryClient = useQueryClient();

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['tournament-suspensions', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/tournaments/{tournamentId}/suspensions',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const liftMutation = useMutation({
    mutationFn: async (suspensionId: string) => {
      const api = createBrowserApiClient(locale);
      const { error: apiError, response } = await api.PATCH(
        '/api/suspensions/{id}/lift',
        {
          params: { path: { id: suspensionId } },
          body: { reason: t('liftPromptReason') },
        },
      );
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
    },
    onSuccess: async () => {
      setError(null);
      setNotice(t('liftedNotice'));
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({
        queryKey: ['tournament-suspensions', tournamentId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(tOps('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  const rows = query.data ?? [];

  return (
    <Card data-testid="discipline-panel">
      <CardHeader>
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-destructive" aria-hidden="true" />
          <CardTitle>{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('subtitle')}</CardDescription>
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

        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5">{t('colPlayer')}</th>
                  <th className="px-4 py-2.5">{t('colTeam')}</th>
                  <th className="px-4 py-2.5">{t('colReason')}</th>
                  <th className="px-4 py-2.5">{t('colProgress')}</th>
                  <th className="px-4 py-2.5">{t('colStatus')}</th>
                  <th className="px-4 py-2.5 text-right">{t('colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-semibold text-foreground">
                      {row.jerseyNumber !== null ? `#${row.jerseyNumber} ` : ''}
                      {row.playerName}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {row.teamName}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {row.reason}
                    </td>
                    <td className="font-score px-4 py-3 font-semibold">
                      {t('progress', {
                        served: row.matchesServed,
                        total: row.matchesTotal,
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={row.active ? 'destructive' : 'secondary'}>
                        {row.active ? t('activeBadge') : t('servedBadge')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.active && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={liftMutation.isPending}
                          onClick={() => liftMutation.mutate(row.id)}
                        >
                          <Undo2
                            className="mr-1.5 h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          {t('liftButton')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
