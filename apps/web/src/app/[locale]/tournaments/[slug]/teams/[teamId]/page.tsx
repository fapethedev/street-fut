import { isAppLocale, type AppLocale } from '@street-fut/shared';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { MatchesScheduleTable } from '@/components/tournaments/matches-schedule-table';
import { TeamRosterTable } from '@/components/tournaments/team-roster-table';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { getCachedTeamProfile } from '@/lib/public-tournaments-cache';

interface TeamProfilePageProps {
  params: Promise<{ slug: string; teamId: string }>;
}

export async function generateMetadata({
  params,
}: TeamProfilePageProps): Promise<Metadata> {
  const [{ slug, teamId }, currentLocale] = await Promise.all([
    params,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const [t, profile] = await Promise.all([
    getTranslations({ locale, namespace: 'tournaments' }),
    getCachedTeamProfile(slug, teamId, locale),
  ]);

  const title = profile
    ? t('teamProfile.metaTitle', {
        team: profile.team.name,
        tournament: profile.tournament.name,
      })
    : t('fallbackTitle', { slug });

  const description = profile
    ? t('teamProfile.metaDescription', {
        team: profile.team.name,
        tournament: profile.tournament.name,
      })
    : t('metaDescription', { name: slug });

  return {
    title,
    description,
    alternates: {
      canonical: `/${locale}/tournaments/${slug}/teams/${teamId}`,
      languages: {
        fr: `/fr/tournaments/${slug}/teams/${teamId}`,
        en: `/en/tournaments/${slug}/teams/${teamId}`,
      },
    },
  };
}

async function TeamProfileContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ slug: string; teamId: string }>;
}) {
  const [{ slug, teamId }, currentLocale] = await Promise.all([
    paramsPromise,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const [t, profile] = await Promise.all([
    getTranslations('tournaments'),
    getCachedTeamProfile(slug, teamId, locale),
  ]);

  if (!profile) {
    notFound();
  }

  const { tournament, team, players, standingRow, eloRow, matches, teamsById } =
    profile;
  const allTeams = Object.values(teamsById);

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

      <header className="rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {team.shortName && <Badge variant="secondary">{team.shortName}</Badge>}
          {team.seed && (
            <Badge variant="outline">
              {t('bracket.seedBadge', { seed: team.seed })}
            </Badge>
          )}
          <Badge variant="outline">{tournament.sportOrGame}</Badge>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {team.name}
        </h1>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('teamProfile.rankLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {standingRow ? `#${standingRow.position}` : '—'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('teamProfile.pointsLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {standingRow ? standingRow.points : 0}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('teamProfile.eloLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {eloRow ? eloRow.currentElo : team.eloRating}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
              {t('teamProfile.recordLabel')}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold">
            {standingRow
              ? `${standingRow.won}-${standingRow.drawn}-${standingRow.lost}`
              : '0-0-0'}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold tracking-tight text-foreground">
          {t('teamProfile.rosterTitle')}
        </h2>
        <TeamRosterTable tournamentSlug={tournament.slug} players={players} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold tracking-tight text-foreground">
          {t('teamProfile.matchesTitle')}
        </h2>
        <MatchesScheduleTable
          tournamentSlug={tournament.slug}
          matches={matches}
          teams={allTeams}
        />
      </section>
    </div>
  );
}

export default function TeamProfilePage({ params }: TeamProfilePageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-56 animate-pulse rounded-xl bg-muted/40" />
        </div>
      }
    >
      <TeamProfileContent paramsPromise={params} />
    </Suspense>
  );
}
