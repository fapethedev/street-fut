import { isAppLocale, type AppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { TournamentPortalView } from '@/components/tournaments/tournament-portal-view';
import { routing } from '@/i18n/routing';
import {
  getCachedTournamentBySlug,
  getCachedTournamentPortalBundle,
} from '@/lib/public-tournaments-cache';

interface TournamentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: TournamentPageProps): Promise<Metadata> {
  const [{ slug }, currentLocale] = await Promise.all([
    params,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const [t, tournament] = await Promise.all([
    getTranslations({ locale, namespace: 'tournaments' }),
    getCachedTournamentBySlug(slug, locale),
  ]);

  const title = tournament
    ? t('metaTitle', { name: tournament.name })
    : t('fallbackTitle', { slug });
  const description = tournament
    ? (tournament.description ?? t('metaDescription', { name: tournament.name }))
    : t('metaDescription', { name: slug });

  const ogImageUrl = `/og/standings/${encodeURIComponent(slug)}?locale=${locale}&format=16:9`;

  return {
    title,
    description,
    alternates: {
      canonical: `/${locale}/tournaments/${slug}`,
      languages: {
        fr: `/fr/tournaments/${slug}`,
        en: `/en/tournaments/${slug}`,
      },
    },
    openGraph: {
      title,
      description,
      type: 'website',
      locale: locale === 'fr' ? 'fr_FR' : 'en_US',
      images: [{ url: ogImageUrl, width: 1200, height: 675, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

async function TournamentPortalContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ slug: string }>;
}) {
  const [{ slug }, currentLocale] = await Promise.all([
    paramsPromise,
    getRootLocale(),
  ]);
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  const bundle = await getCachedTournamentPortalBundle(slug, locale);
  if (!bundle) {
    notFound();
  }

  return <TournamentPortalView bundle={bundle} />;
}

export default function TournamentPublicPage({ params }: TournamentPageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-64 animate-pulse rounded-xl bg-muted/40" />
        </div>
      }
    >
      <TournamentPortalContent paramsPromise={params} />
    </Suspense>
  );
}
