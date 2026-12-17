import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { routing } from '@/i18n/routing';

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
    title: t('metaTitle', { id }),
  };
}

async function RefereeMatchContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [{ id }, t] = await Promise.all([
    paramsPromise,
    getTranslations('referee'),
  ]);

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader className="space-y-2">
        <div>
          <Badge variant="secondary">{t('matchLabel', { id })}</Badge>
        </div>
        <CardTitle>{t('heading')}</CardTitle>
        <CardDescription>{t('phaseNotice')}</CardDescription>
      </CardHeader>
    </Card>
  );
}

export default function RefereeMatchPage({ params }: RefereeMatchPageProps) {
  return (
    <Suspense fallback={<div className="mx-auto h-40 max-w-md rounded-lg bg-muted/40" />}>
      <RefereeMatchContent paramsPromise={params} />
    </Suspense>
  );
}
