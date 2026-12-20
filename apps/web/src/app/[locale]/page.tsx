import { isAppLocale, type AppLocale } from '@street-fut/shared';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { ApiHealthBadge } from '@/components/api-health-badge';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { getServerAuthContext } from '@/lib/api-server';
import { getCachedPublicTournaments } from '@/lib/public-tournaments-cache';

async function ServerSessionSummary({ locale }: { locale: AppLocale }) {
  const [t, authContext] = await Promise.all([
    getTranslations('common.home.cards'),
    getServerAuthContext(locale),
  ]);

  if (authContext) {
    return (
      <div className="space-y-1 text-sm">
        <p className="font-medium text-foreground">
          {t('sessionAuthenticated', {
            name: authContext.user.name,
            email: authContext.user.email,
          })}
        </p>
        <p className="text-muted-foreground">
          {t('sessionRole', { role: authContext.user.role ?? 'user' })}
        </p>
        <p className="text-muted-foreground">
          {t('sessionLocale', { locale: authContext.locale })}
        </p>
      </div>
    );
  }

  return <p className="text-sm text-muted-foreground">{t('sessionAnonymous')}</p>;
}

async function PublicTournamentsGrid({ locale }: { locale: AppLocale }) {
  const [tHome, tTour, tournaments] = await Promise.all([
    getTranslations('common.home.publicTournaments'),
    getTranslations('tournaments'),
    getCachedPublicTournaments(6, locale),
  ]);

  if (tournaments.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
        {tHome('empty')}
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tournaments.map((tour) => (
        <Card key={tour.id} className="flex flex-col justify-between">
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="default">{tTour(`formats.${tour.format}`)}</Badge>
              <Badge variant="secondary">
                {tTour(`statuses.${tour.status}`)}
              </Badge>
              <Badge variant="outline">{tour.sportOrGame}</Badge>
            </div>
            <CardTitle className="text-base">{tour.name}</CardTitle>
            {tour.description && (
              <CardDescription className="line-clamp-2">
                {tour.description}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <Link
              href={`/tournaments/${tour.slug}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {tHome('viewPortal')}
            </Link>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default async function HomePage() {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations('common');

  return (
    <div className="space-y-10">
      <section className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{t('phaseBadge')}</Badge>
          <Badge variant="outline">{t('status.postgresqlOnly')}</Badge>
          <ApiHealthBadge />
        </div>

        <h1 className="max-w-3xl text-3xl font-bold tracking-tight sm:text-5xl">
          {t('home.heroTitle')}
        </h1>

        <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
          {t('home.heroDescription')}
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/auth/login" className={buttonVariants()}>
            {t('actions.signIn')}
          </Link>
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: 'secondary' })}
          >
            {t('actions.openDashboard')}
          </Link>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          {t('home.publicTournaments.heading')}
        </h2>
        <Suspense
          fallback={
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-36 animate-pulse rounded-xl bg-muted/40" />
              <div className="h-36 animate-pulse rounded-xl bg-muted/40" />
            </div>
          }
        >
          <PublicTournamentsGrid locale={locale} />
        </Suspense>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t('home.cards.sessionTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense
              fallback={
                <p className="text-sm text-muted-foreground">
                  {t('status.checking')}
                </p>
              }
            >
              <ServerSessionSummary locale={locale} />
            </Suspense>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('home.cards.contractsTitle')}</CardTitle>
            <CardDescription>
              {t('home.cards.contractsDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ApiHealthBadge />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('home.cards.mvpRoutesTitle')}</CardTitle>
            <CardDescription>
              {t('home.cards.mvpRoutesDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <Link
              href="/dashboard"
              className="text-primary underline-offset-4 hover:underline"
            >
              {t('actions.openDashboard')}
            </Link>
            <Link
              href="/auth/login"
              className="text-primary underline-offset-4 hover:underline"
            >
              {t('actions.signIn')}
            </Link>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
