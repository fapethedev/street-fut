import { isAppLocale, type AppLocale } from '@street-fut/shared';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { getCachedPlayerProfile } from '@/lib/public-tournaments-cache';

interface PlayerProfilePageProps {
  params: Promise<{ slug: string; playerId: string }>;
}

export async function generateMetadata({
  params,
}: PlayerProfilePageProps): Promise<Metadata> {
  const [{ slug, playerId }, currentLocale] = await Promise.all([
    params,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const [t, profile] = await Promise.all([
    getTranslations({ locale, namespace: 'tournaments' }),
    getCachedPlayerProfile(slug, playerId, locale),
  ]);

  const title = profile
    ? t('playerProfile.metaTitle', {
        player: profile.player.displayName,
        tournament: profile.tournament.name,
      })
    : t('fallbackTitle', { slug });

  const description = profile
    ? t('playerProfile.metaDescription', {
        player: profile.player.displayName,
        team: profile.team.name,
        tournament: profile.tournament.name,
      })
    : t('metaDescription', { name: slug });

  return {
    title,
    description,
    alternates: {
      canonical: `/${locale}/tournaments/${slug}/players/${playerId}`,
      languages: {
        fr: `/fr/tournaments/${slug}/players/${playerId}`,
        en: `/en/tournaments/${slug}/players/${playerId}`,
      },
    },
  };
}

async function PlayerProfileContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ slug: string; playerId: string }>;
}) {
  const [{ slug, playerId }, currentLocale] = await Promise.all([
    paramsPromise,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const [t, profile] = await Promise.all([
    getTranslations('tournaments'),
    getCachedPlayerProfile(slug, playerId, locale),
  ]);

  if (!profile) {
    notFound();
  }

  const { tournament, team, player, scorerRow } = profile;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/tournaments/${tournament.slug}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('backToTournament')} · {tournament.name}
        </Link>
      </div>

      <header className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-xs sm:flex-row sm:items-center">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {player.jerseyNumber !== null && (
              <Badge variant="default" className="font-mono">
                #{player.jerseyNumber}
              </Badge>
            )}
            <Badge variant="secondary">{team.name}</Badge>
            <Badge variant="outline">{tournament.sportOrGame}</Badge>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {player.displayName}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t('playerProfile.licenseLabel')} :{' '}
            <span className="font-mono font-medium text-foreground">
              {player.licenseCode ?? t('playerProfile.notSpecified')}
            </span>
          </p>
        </div>

        <Link
          href={`/tournaments/${tournament.slug}/teams/${team.id}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('playerProfile.viewTeam')}
        </Link>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('playerProfile.rankLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {scorerRow ? `#${scorerRow.rank}` : t('playerProfile.unranked')}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('playerProfile.goalsLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {scorerRow?.goals ?? 0}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('playerProfile.assistsLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {scorerRow?.assists ?? 0}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('playerProfile.yellowCardsLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {scorerRow?.yellowCards ?? 0}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('playerProfile.redCardsLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {scorerRow?.redCards ?? 0}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default function PlayerProfilePage({ params }: PlayerProfilePageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-32 animate-pulse rounded-xl bg-muted/40" />
        </div>
      }
    >
      <PlayerProfileContent paramsPromise={params} />
    </Suspense>
  );
}
