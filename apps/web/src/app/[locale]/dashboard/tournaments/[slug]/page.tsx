import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { DashboardRestrictedCard } from '@/components/dashboard/spaces/dashboard-space-guard';
import { TournamentOpsConsole } from '@/components/dashboard/tournament-ops/tournament-ops-console';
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
import {
  getServerAuthContext,
  getServerTournamentBySlug,
} from '@/lib/api-server';

interface DashboardTournamentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: DashboardTournamentPageProps): Promise<Metadata> {
  const [{ slug }, currentLocale] = await Promise.all([
    params,
    getRootLocale(),
  ]);
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'dashboard.ops' });

  return {
    title: t('metaTitle', { name: slug }),
  };
}

async function DashboardTournamentContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ slug: string }>;
}) {
  const [{ slug }, currentLocale] = await Promise.all([
    paramsPromise,
    getRootLocale(),
  ]);
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const [tDash, tOps, tCommon, authContext, tournament] = await Promise.all([
    getTranslations('dashboard'),
    getTranslations('dashboard.ops'),
    getTranslations('common.actions'),
    getServerAuthContext(locale),
    getServerTournamentBySlug(slug, locale),
  ]);

  if (!authContext) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{tDash('authRequired')}</CardTitle>
          <CardDescription>{tDash('phaseNotice')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/auth/login" className={buttonVariants()}>
            {tCommon('signIn')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (!authContext.capabilities.canManageTournaments) {
    return <DashboardRestrictedCard />;
  }

  if (
    !tournament ||
    !authContext.session.activeOrganizationId ||
    tournament.organizationId !== authContext.session.activeOrganizationId
  ) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{tOps('notFound')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Link href="/dashboard" className={buttonVariants()}>
            {tOps('backToDashboard')}
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <TournamentOpsConsole
      locale={locale}
      organizationId={authContext.session.activeOrganizationId}
      tournament={tournament}
    />
  );
}

export default function DashboardTournamentPage({
  params,
}: DashboardTournamentPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-64 animate-pulse rounded-xl bg-muted/40" />
        </div>
      }
    >
      <DashboardTournamentContent paramsPromise={params} />
    </Suspense>
  );
}
