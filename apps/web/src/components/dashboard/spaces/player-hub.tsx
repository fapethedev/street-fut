'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type MyPlayerProfile = components['schemas']['MyPlayerProfileDto'];

interface PlayerHubProps {
  locale: AppLocale;
}

export function PlayerHub({ locale }: PlayerHubProps) {
  const t = useTranslations('dashboard.playerSpace');
  const tTournaments = useTranslations('tournaments');
  const tCommon = useTranslations('common.table');

  const query = useQuery<MyPlayerProfile[]>({
    queryKey: ['my-player-profiles'],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error, response } = await api.GET('/api/players/me');
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(error, response.statusText));
      }
      return data;
    },
  });

  if (query.isLoading) {
    return <p className="text-sm text-muted-foreground">{tCommon('loading')}</p>;
  }

  const profiles = query.data ?? [];
  if (profiles.length === 0) {
    return (
      <Card data-testid="player-hub-empty">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          {t('empty')}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2" data-testid="player-hub">
      {profiles.map((profile) => (
        <article
          key={profile.id}
          className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <TeamCrest
                name={profile.teamName}
                shortName={profile.teamShortName}
                size="lg"
              />
              <div>
                <h2 className="text-lg font-extrabold text-foreground">
                  {profile.displayName}
                </h2>
                <p className="text-sm font-medium text-muted-foreground">
                  {profile.teamName} · {profile.tournamentName}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge variant="outline" className="text-[11px]">
                    {tTournaments(`sports.variants.${profile.sportVariant}`)}
                  </Badge>
                  {profile.licenseCode && (
                    <Badge variant="secondary" className="font-mono text-[11px]">
                      {profile.licenseCode}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            {profile.jerseyNumber !== null && (
              <span className="font-score inline-flex h-12 min-w-12 items-center justify-center rounded-xl bg-primary px-2.5 text-lg font-extrabold text-primary-foreground">
                #{profile.jerseyNumber}
              </span>
            )}
          </div>

          <div className="grid grid-cols-4 gap-2 rounded-xl bg-muted/40 p-3 text-center">
            <div>
              <p className="font-score text-xl font-extrabold text-foreground">
                {profile.goalsOrPoints}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t('goalsOrPoints')}
              </p>
            </div>
            <div>
              <p className="font-score text-xl font-extrabold text-foreground">
                {profile.assists}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t('assists')}
              </p>
            </div>
            <div>
              <p className="font-score text-xl font-extrabold text-foreground">
                {profile.yellowCards}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t('yellowCards')}
              </p>
            </div>
            <div>
              <p className="font-score text-xl font-extrabold text-foreground">
                {profile.redCards}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t('redCards')}
              </p>
            </div>
          </div>

          <Link
            href={`/tournaments/${profile.tournamentSlug}/players/${profile.id}`}
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
          >
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {t('viewPublicCard')}
          </Link>
        </article>
      ))}
    </div>
  );
}
