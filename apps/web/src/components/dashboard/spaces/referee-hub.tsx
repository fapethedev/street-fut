'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Flag, QrCode } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type AssignedMatch = components['schemas']['AssignedMatchSummaryDto'];

interface RefereeHubProps {
  locale: AppLocale;
  organizationId: string;
}

export function RefereeHub({ locale, organizationId }: RefereeHubProps) {
  const t = useTranslations('dashboard.refereeSpace');
  const tTournaments = useTranslations('tournaments');
  const tCommon = useTranslations('common.table');

  const query = useQuery<AssignedMatch[]>({
    queryKey: ['my-assigned-matches', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error, response } = await api.GET(
        '/api/matches/assigned-to-me',
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(error, response.statusText));
      }
      return data;
    },
  });

  if (query.isLoading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  const matches = query.data ?? [];
  if (matches.length === 0) {
    return (
      <Card data-testid="referee-hub-empty">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {t('empty')}
        </CardContent>
      </Card>
    );
  }

  const groups = (
    [
      {
        key: 'live' as const,
        title: t('liveGroup'),
        items: matches.filter((m) => m.status === 'LIVE'),
      },
      {
        key: 'scheduled' as const,
        title: t('scheduledGroup'),
        items: matches.filter((m) => m.status === 'SCHEDULED'),
      },
      {
        key: 'finished' as const,
        title: t('finishedGroup'),
        items: matches.filter(
          (m) => m.status === 'FINISHED' || m.status === 'DISPUTED',
        ),
      },
    ] as const
  ).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6" data-testid="referee-hub">
      {groups.map((group) => (
        <section key={group.key} className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-muted-foreground">
            {group.title}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {group.items.map((match) => {
              const isLive = match.status === 'LIVE';
              const homeName = match.homeTeamName ?? tTournaments('tbdTeam');
              const awayName = match.awayTeamName ?? tTournaments('tbdTeam');

              return (
                <article
                  key={match.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-card p-4 shadow-2xs ${
                    isLive
                      ? 'border-[var(--signal)] ring-1 ring-[var(--signal)]/30'
                      : 'border-border'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-muted-foreground">
                        {match.tournamentName} ·{' '}
                        {tTournaments('schedule.roundLabel', {
                          round: match.round,
                          leg: match.leg,
                        })}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {tTournaments(`sports.variants.${match.sportVariant}`)}
                        </Badge>
                        {match.assignedDirectly && (
                          <Badge variant="secondary" className="text-[10px]">
                            {t('assignedBadge')}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-muted/40 px-3 py-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <TeamCrest
                          name={homeName}
                          shortName={match.homeTeamShortName}
                          size="sm"
                        />
                        <span className="truncate text-sm font-bold text-foreground">
                          {homeName}
                        </span>
                      </div>
                      <span className="font-score rounded-lg bg-background px-2.5 py-1 text-base font-extrabold text-foreground">
                        {match.homeScore} - {match.awayScore}
                      </span>
                      <div className="flex min-w-0 flex-row-reverse items-center gap-2 text-right">
                        <TeamCrest
                          name={awayName}
                          shortName={match.awayTeamShortName}
                          size="sm"
                        />
                        <span className="truncate text-sm font-bold text-foreground">
                          {awayName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--signal)] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[var(--signal-foreground)]">
                        <span
                          className="animate-live-dot h-1.5 w-1.5 rounded-full bg-current"
                          aria-hidden="true"
                        />
                        {tTournaments('matchStatuses.LIVE')}
                      </span>
                    ) : (
                      <Badge variant="secondary">
                        {tTournaments(`matchStatuses.${match.status}`)}
                      </Badge>
                    )}

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/dashboard/checkin/${match.tournamentId}`}
                        className={buttonVariants({
                          size: 'sm',
                          variant: 'outline',
                        })}
                        aria-label={t('openScanner')}
                      >
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        href={`/referee/match/${match.id}`}
                        className={buttonVariants({ size: 'sm' })}
                      >
                        <Flag className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        {t('launchSheet')}
                        <ArrowRight
                          className="ml-1.5 h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
