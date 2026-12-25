import { isAppLocale, type AppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { CheckinScannerConsole } from '@/components/dashboard/checkin-scanner-console';
import {
  DashboardAuthRequiredCard,
  DashboardNoOrgCard,
  DashboardRestrictedCard,
} from '@/components/dashboard/spaces/dashboard-space-guard';
import { routing } from '@/i18n/routing';
import { getServerAuthContext } from '@/lib/api-server';

interface CheckinPageProps {
  params: Promise<{ tournamentId: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'dashboard.checkin' });
  return { title: t('metaTitle') };
}

async function CheckinLoader({
  paramsPromise,
}: {
  paramsPromise: Promise<{ tournamentId: string }>;
}) {
  const [{ tournamentId }, currentLocale] = await Promise.all([
    paramsPromise,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const authContext = await getServerAuthContext(locale);
  if (!authContext) return <DashboardAuthRequiredCard />;
  if (!authContext.session.activeOrganizationId) return <DashboardNoOrgCard />;
  if (!authContext.capabilities.canOfficiate) {
    return <DashboardRestrictedCard />;
  }

  return (
    <CheckinScannerConsole locale={locale} tournamentId={tournamentId} />
  );
}

export default function CheckinPage({ params }: CheckinPageProps) {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl bg-muted/40" />
      }
    >
      <CheckinLoader paramsPromise={params} />
    </Suspense>
  );
}
