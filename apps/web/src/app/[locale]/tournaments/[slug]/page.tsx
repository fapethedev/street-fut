import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { routing } from '@/i18n/routing';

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
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'tournaments' });

  return {
    title: t('metaTitle', { slug }),
    description: t('metaDescription'),
    alternates: {
      canonical: `/${locale}/tournaments/${slug}`,
      languages: {
        fr: `/fr/tournaments/${slug}`,
        en: `/en/tournaments/${slug}`,
      },
    },
  };
}

async function TournamentContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ slug: string }>;
}) {
  const [{ slug }, t] = await Promise.all([
    paramsPromise,
    getTranslations('tournaments'),
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('heading', { slug })}</CardTitle>
        <CardDescription>{t('phaseNotice')}</CardDescription>
      </CardHeader>
    </Card>
  );
}

export default function TournamentPublicPage({ params }: TournamentPageProps) {
  return (
    <Suspense fallback={<div className="h-32 rounded-lg bg-muted/40" />}>
      <TournamentContent paramsPromise={params} />
    </Suspense>
  );
}
