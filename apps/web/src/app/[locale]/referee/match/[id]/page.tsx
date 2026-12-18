import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { RefereeMatchConsole } from '@/components/referee/referee-match-console';
import { routing } from '@/i18n/routing';
import { getServerMatchDetail } from '@/lib/api-server';

interface RefereeMatchPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: RefereeMatchPageProps): Promise<Metadata> {
  const [{ id }, currentLocale] = await Promise.all([params, getRootLocale()]);
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'referee' });

  return {
    title: t('metaTitle', { id: id.slice(0, 8) }),
  };
}

async function RefereeMatchContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [{ id }, currentLocale] = await Promise.all([
    paramsPromise,
    getRootLocale(),
  ]);
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const initialMatch = await getServerMatchDetail(id, locale);

  return (
    <RefereeMatchConsole
      matchId={id}
      locale={locale}
      initialMatch={initialMatch}
    />
  );
}

export default function RefereeMatchPage({ params }: RefereeMatchPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-lg space-y-4">
          <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-48 animate-pulse rounded-xl bg-muted/40" />
        </div>
      }
    >
      <RefereeMatchContent paramsPromise={params} />
    </Suspense>
  );
}
