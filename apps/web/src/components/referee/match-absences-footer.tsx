'use client';

import type { AppLocale } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { UserX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { createBrowserApiClient } from '@/lib/api-client';

interface MatchAbsencesFooterProps {
  matchId: string;
  locale: AppLocale;
  homeTeamName: string;
  awayTeamName: string;
  isOnline: boolean;
}

export function MatchAbsencesFooter({
  matchId,
  locale,
  homeTeamName,
  awayTeamName,
  isOnline,
}: MatchAbsencesFooterProps) {
  const t = useTranslations('referee.absences');

  const query = useQuery({
    queryKey: ['match-absences', matchId],
    enabled: isOnline,
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/matches/{id}/absences', {
        params: { path: { id: matchId } },
      });
      if (!response.ok || !data) {
        return { matchId, homeAbsences: [], awayAbsences: [] };
      }
      return data;
    },
  });

  const homeAbsences = query.data?.homeAbsences ?? [];
  const awayAbsences = query.data?.awayAbsences ?? [];
  const hasAny = homeAbsences.length > 0 || awayAbsences.length > 0;

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 shadow-xs"
      data-testid="match-absences-footer"
    >
      <div className="mb-3 flex items-center gap-2">
        <UserX className="h-4 w-4 text-destructive" aria-hidden="true" />
        <h2 className="text-sm font-bold text-foreground">{t('title')}</h2>
      </div>

      {!hasAny ? (
        <p className="text-xs text-muted-foreground">{t('empty')}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { label: homeTeamName, items: homeAbsences },
            { label: awayTeamName, items: awayAbsences },
          ].map((group) => (
            <div
              key={group.label}
              className="rounded-xl border border-border/80 bg-muted/30 p-3"
            >
              <p className="mb-2 text-xs font-bold text-foreground">
                {group.label}
              </p>
              {group.items.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">—</p>
              ) : (
                <ul className="space-y-1.5">
                  {group.items.map((item) => (
                    <li
                      key={item.playerId}
                      className="flex flex-wrap items-center justify-between gap-1.5 text-xs"
                    >
                      <span className="font-medium text-foreground">
                        {item.jerseyNumber !== null
                          ? `#${item.jerseyNumber} `
                          : ''}
                        {item.displayName}
                      </span>
                      <Badge
                        variant={
                          item.status === 'SUSPENDED'
                            ? 'destructive'
                            : 'secondary'
                        }
                        className="text-[10px]"
                      >
                        {t(`statuses.${item.status}`)}
                        {item.status === 'SUSPENDED' &&
                        item.suspensionMatchesRemaining > 0
                          ? ` · ${t('remaining', { count: item.suspensionMatchesRemaining })}`
                          : ''}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
