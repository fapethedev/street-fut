import {
  SPORT_CATEGORIES,
  SPORT_PRESETS,
  isAppLocale,
  type AppLocale,
} from '@street-fut/shared';
import { ArrowRight, Radio, ShieldCheck, Trophy, Zap } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { SportFieldBackdrop } from '@/components/brand/sport-field-backdrop';
import { StreetFutLogo } from '@/components/brand/street-fut-logo';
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
import { getCachedPublicTournaments } from '@/lib/public-tournaments-cache';

async function PublicTournamentsGrid({ locale }: { locale: AppLocale }) {
  const [tHome, tTour, tournaments] = await Promise.all([
    getTranslations('common.home.publicTournaments'),
    getTranslations('tournaments'),
    getCachedPublicTournaments(6, locale),
  ]);

  if (tournaments.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        {tHome('empty')}
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tournaments.map((tour) => {
        const isLive = tour.status === 'IN_PROGRESS';
        return (
          <Card
            key={tour.id}
            className="group relative flex flex-col justify-between overflow-hidden border-border transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md"
          >
            <SportFieldBackdrop
              sportCategory={tour.sportCategory}
              className="absolute inset-0 h-full w-full text-primary opacity-45"
            />
            <CardHeader className="relative space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="default">
                  {tTour(`sports.variants.${tour.sportVariant}`)}
                </Badge>
                <Badge variant="secondary">
                  {tTour(`formats.${tour.format}`)}
                </Badge>
                {isLive ? (
                  <Badge className="bg-[var(--signal)] text-[var(--signal-foreground)]">
                    <span className="animate-live-dot mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current" />
                    {tTour(`statuses.${tour.status}`)}
                  </Badge>
                ) : (
                  <Badge variant="outline">
                    {tTour(`statuses.${tour.status}`)}
                  </Badge>
                )}
              </div>
              <CardTitle className="text-lg font-extrabold tracking-tight">
                {tour.name}
              </CardTitle>
              {tour.description && (
                <CardDescription className="line-clamp-2">
                  {tour.description}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="relative pt-0">
              <Link
                href={`/tournaments/${tour.slug}`}
                className={buttonVariants({
                  variant: 'outline',
                  size: 'sm',
                  className: 'w-full justify-between bg-card/85',
                })}
              >
                <span>{tHome('viewPortal')}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export default async function HomePage() {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const [t, tTour] = await Promise.all([
    getTranslations('common'),
    getTranslations('tournaments'),
  ]);

  return (
    <div className="space-y-14">
      {/* Hero Stadium Broadcast */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card px-6 py-10 shadow-sm sm:px-10 sm:py-14">
        <SportFieldBackdrop
          sportCategory="FOOTBALL"
          className="absolute inset-0 h-full w-full text-primary"
        />

        <div className="relative grid items-center gap-8 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-[var(--signal)] text-[var(--signal-foreground)] font-bold">
                <span className="animate-live-dot mr-1.5 inline-block h-2 w-2 rounded-full bg-current" />
                {t('phaseBadge')}
              </Badge>
            </div>

            <h1 className="max-w-3xl text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl sm:leading-[1.08]">
              {t('home.heroTitle')}
            </h1>

            <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
              {t('home.heroDescription')}
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/tournaments"
                className={buttonVariants({
                  size: 'lg',
                  className: 'font-bold shadow-xs',
                })}
              >
                <Trophy className="mr-2 h-4 w-4" aria-hidden="true" />
                {t('home.exploreTournaments')}
              </Link>
              <Link
                href="/dashboard"
                className={buttonVariants({
                  size: 'lg',
                  variant: 'secondary',
                  className: 'font-bold',
                })}
              >
                {t('actions.openDashboard')}
              </Link>
              <Link
                href="/auth/login"
                className={buttonVariants({
                  size: 'lg',
                  variant: 'outline',
                  className: 'bg-card/70 font-semibold',
                })}
              >
                {t('actions.signIn')}
              </Link>
            </div>
          </div>

          <div className="flex justify-center lg:justify-end">
            <div className="relative flex h-52 w-52 items-center justify-center rounded-full border-4 border-primary/30 bg-primary/10 p-4 shadow-lg sm:h-64 sm:w-64">
              <StreetFutLogo
                variant="badge"
                size={230}
                priority
                className="drop-shadow-md"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Featured Public Tournaments */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
            {t('home.publicTournaments.heading')}
          </h2>
          <Link
            href="/tournaments"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary underline-offset-4 hover:underline"
          >
            {t('home.publicTournaments.viewAll')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <Suspense
          fallback={
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-44 animate-pulse rounded-2xl bg-muted/60" />
              <div className="h-44 animate-pulse rounded-2xl bg-muted/60" />
              <div className="h-44 animate-pulse rounded-2xl bg-muted/60" />
            </div>
          }
        >
          <PublicTournamentsGrid locale={locale} />
        </Suspense>
      </section>

      {/* Multi-Sport Disciplines Showcase (4 sports · 15 variants) */}
      <section className="space-y-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
            {t('home.sportsShowcaseHeading')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('home.sportsShowcaseSubtitle')}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SPORT_CATEGORIES.map((category) => {
            const variants = SPORT_PRESETS.filter(
              (p) => p.category === category,
            );
            return (
              <Card
                key={category}
                className="relative overflow-hidden border-border bg-card"
              >
                <SportFieldBackdrop
                  sportCategory={category}
                  className="absolute inset-0 h-full w-full text-primary opacity-40"
                />
                <CardHeader className="relative pb-2">
                  <CardTitle className="flex items-center justify-between text-base font-extrabold">
                    <span>{tTour(`sports.categories.${category}`)}</span>
                    <span className="font-score rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-foreground">
                      {variants.length}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="relative flex flex-wrap gap-1.5">
                  {variants.map((v) => (
                    <Badge
                      key={v.variant}
                      variant="secondary"
                      className="text-xs font-semibold"
                    >
                      {tTour(`sports.variants.${v.variant}`)}
                    </Badge>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Product Pillars */}
      <section className="grid gap-5 md:grid-cols-3">
        <Card className="border-border bg-card">
          <CardHeader className="space-y-2">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-lg font-extrabold">
              {t('home.pillars.officiateTitle')}
            </CardTitle>
            <CardDescription>{t('home.pillars.officiateDesc')}</CardDescription>
          </CardHeader>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="space-y-2">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--signal)]/15 text-[var(--signal)]">
              <Radio className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-lg font-extrabold">
              {t('home.pillars.broadcastTitle')}
            </CardTitle>
            <CardDescription>{t('home.pillars.broadcastDesc')}</CardDescription>
          </CardHeader>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="space-y-2">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-lg font-extrabold">
              {t('home.pillars.federationTitle')}
            </CardTitle>
            <CardDescription>
              {t('home.pillars.federationDesc')}
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}
