'use client';

import type { AppLocale } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Mic, Radio } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { AnalyticsAssistantPanel } from '@/components/dashboard/analytics-assistant-panel';
import { ApiKeysPanel } from '@/components/dashboard/api-keys-panel';
import { SocialPosterStudio } from '@/components/social/social-poster-studio';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

interface MediaHubProps {
  locale: AppLocale;
  organizationId: string;
  canCreateOrganizerKey?: boolean;
}

function TournamentMatchesQuickLinks({
  locale,
  tournamentId,
}: {
  locale: AppLocale;
  tournamentId: string;
}) {
  const t = useTranslations('dashboard.mediaSpace');
  const tTournaments = useTranslations('tournaments');

  const matchesQuery = useQuery({
    queryKey: ['media-tournament-matches', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/matches',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data.slice(0, 6);
    },
  });

  const matches = matchesQuery.data ?? [];
  if (matches.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
      {matches.map((m) => (
        <Link
          key={m.id}
          href={`/dashboard/media/match/${m.id}`}
          className={buttonVariants({ size: 'sm', variant: 'outline' })}
        >
          <Mic className="mr-1.5 h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>
            {tTournaments('schedule.roundLabel', {
              round: m.round,
              leg: m.leg,
            })}{' '}
            · {t('commentateMatch')}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function MediaHub({
  locale,
  organizationId,
  canCreateOrganizerKey = false,
}: MediaHubProps) {
  const t = useTranslations('dashboard.mediaSpace');
  const tTournaments = useTranslations('tournaments');
  const tCommon = useTranslations('common.table');

  const query = useQuery({
    queryKey: ['media-org-tournaments', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error, response } = await api.GET('/api/tournaments', {
        params: {
          query: {
            organizationId,
            page: 1,
            limit: 24,
            sortBy: 'createdAt',
            sortOrder: 'desc',
          },
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(error, response.statusText));
      }
      return data.items;
    },
  });

  if (query.isLoading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  const tournaments = query.data ?? [];
  if (tournaments.length === 0) {
    return (
      <Card data-testid="media-hub-empty">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {t('empty')}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6" data-testid="media-hub">
      <div className="grid gap-4 sm:grid-cols-2">
        {tournaments.map((tournament) => (
          <article
            key={tournament.id}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-2xs"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="default">
                  {tTournaments(`formats.${tournament.format}`)}
                </Badge>
                <Badge variant="outline">
                  {tTournaments(`sports.variants.${tournament.sportVariant}`)}
                </Badge>
                <Badge variant="secondary">
                  {tTournaments(`statuses.${tournament.status}`)}
                </Badge>
              </div>
              <h2 className="text-lg font-extrabold text-foreground">
                {tournament.name}
              </h2>
              <p className="font-mono text-xs text-muted-foreground">
                /{tournament.slug}
              </p>
            </div>

            <TournamentMatchesQuickLinks
              locale={locale}
              tournamentId={tournament.id}
            />

            <Link
              href={`/tournaments/${tournament.slug}`}
              className={buttonVariants({ size: 'sm' })}
            >
              <Radio className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t('openLivePortal')}
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </article>
        ))}
      </div>

      {tournaments[0] && (
        <SocialPosterStudio
          locale={locale}
          tournamentId={tournaments[0].id}
          tournamentSlug={tournaments[0].slug}
          tournamentName={tournaments[0].name}
        />
      )}

      {tournaments[0] && (
        <AnalyticsAssistantPanel
          locale={locale}
          tournamentId={tournaments[0].id}
        />
      )}

      <ApiKeysPanel
        locale={locale}
        organizationId={organizationId}
        canCreateOrganizerKey={canCreateOrganizerKey}
      />
    </div>
  );
}
