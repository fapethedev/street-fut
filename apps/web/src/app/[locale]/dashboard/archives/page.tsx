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
import { SeasonsArchivesHub } from '@/components/dashboard/spaces/seasons-archives-hub';
import { routing } from '@/i18n/routing';
import { getServerAuthContext } from '@/lib/api-server';

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({
    locale,
    namespace: 'dashboard.archivesSpace',
  });
  return { title: t('metaTitle') };
}

async function ArchivesContent({ locale }: { locale: AppLocale }) {
  const authContext = await getServerAuthContext(locale);
  if (!authContext) {
    return <DashboardAuthRequiredCard />;
  }
  if (!authContext.session.activeOrganizationId) {
    return <DashboardNoOrgCard />;
  }
  if (!authContext.capabilities.canManageTournaments) {
    return <DashboardRestrictedCard />;
  }
  return (
    <SeasonsArchivesHub
      locale={locale}
      organizationId={authContext.session.activeOrganizationId}
    />
  );
}

export default async function DashboardArchivesPage() {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations('dashboard.archivesSpace');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight">
          {t('heading')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <Suspense
        fallback={
          <div className="h-48 animate-pulse rounded-2xl bg-muted/40" />
        }
      >
        <ArchivesContent locale={locale} />
      </Suspense>
    </div>
  );
}
