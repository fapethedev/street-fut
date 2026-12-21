import { isAppLocale, type AppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { TournamentsDirectory } from '@/components/tournaments/tournaments-directory';
import { routing } from '@/i18n/routing';
import { getCachedPublicTournaments } from '@/lib/public-tournaments-cache';

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'tournaments.directory' });

  return {
    title: t('metaTitle'),
    description: t('subtitle'),
    alternates: {
      canonical: `/${locale}/tournaments`,
      languages: {
        fr: '/fr/tournaments',
        en: '/en/tournaments',
      },
    },
  };
}

async function TournamentsDirectoryContent({ locale }: { locale: AppLocale }) {
  const tournaments = await getCachedPublicTournaments(50, locale);
  return <TournamentsDirectory tournaments={tournaments} />;
}

export default async function TournamentsDirectoryPage() {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations('tournaments.directory');

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
          {t('heading')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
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
        <TournamentsDirectoryContent locale={locale} />
      </Suspense>
    </div>
  );
}
