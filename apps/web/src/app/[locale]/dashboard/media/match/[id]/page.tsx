import { isAppLocale, type AppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import {
  DashboardAuthRequiredCard,
  DashboardNoOrgCard,
  DashboardRestrictedCard,
} from '@/components/dashboard/spaces/dashboard-space-guard';
import { MediaMatchConsole } from '@/components/dashboard/spaces/media-match-console';
import { routing } from '@/i18n/routing';
import { getServerAuthContext, getServerMatchDetail } from '@/lib/api-server';

interface MediaMatchPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'dashboard.mediaSpace' });
  return { title: t('metaTitle') };
}

async function MediaMatchLoader({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [{ id }, currentLocale] = await Promise.all([
    paramsPromise,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const [authContext, match] = await Promise.all([
    getServerAuthContext(locale),
    getServerMatchDetail(id, locale),
  ]);

  if (!authContext) return <DashboardAuthRequiredCard />;
  if (!authContext.session.activeOrganizationId) return <DashboardNoOrgCard />;
  if (!authContext.capabilities.canCommentate) return <DashboardRestrictedCard />;
  if (!match) return <DashboardNoOrgCard />;

  return (
    <MediaMatchConsole matchId={id} locale={locale} initialMatch={match} />
  );
}

export default function MediaMatchPage({ params }: MediaMatchPageProps) {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl bg-muted/40" />
      }
    >
      <MediaMatchLoader paramsPromise={params} />
    </Suspense>
  );
}
