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
import { MediaHub } from '@/components/dashboard/spaces/media-hub';
import { routing } from '@/i18n/routing';
import { getServerAuthContext } from '@/lib/api-server';

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({
    locale,
    namespace: 'dashboard.mediaSpace',
  });
  return { title: t('metaTitle') };
}

async function MediaSpaceContent({ locale }: { locale: AppLocale }) {
  const authContext = await getServerAuthContext(locale);
  if (!authContext) {
    return <DashboardAuthRequiredCard />;
  }
  if (!authContext.session.activeOrganizationId) {
    return <DashboardNoOrgCard />;
  }
  if (!authContext.capabilities.canCommentate) {
    return <DashboardRestrictedCard />;
  }
  return (
    <MediaHub
      locale={locale}
      organizationId={authContext.session.activeOrganizationId}
      canCreateOrganizerKey={authContext.capabilities.canManageTournaments}
    />
  );
}

export default async function DashboardMediaPage() {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations('dashboard.mediaSpace');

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
        <MediaSpaceContent locale={locale} />
      </Suspense>
    </div>
  );
}
