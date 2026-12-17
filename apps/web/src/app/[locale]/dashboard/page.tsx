import { isAppLocale, type AppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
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
import { getServerAuthContext } from '@/lib/api-server';

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'dashboard' });

  return {
    title: t('metaTitle'),
  };
}

async function DashboardSessionContent({ locale }: { locale: AppLocale }) {
  const [t, tCommon, authContext] = await Promise.all([
    getTranslations('dashboard'),
    getTranslations('common.actions'),
    getServerAuthContext(locale),
  ]);

  if (authContext) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {t('welcome', { name: authContext.user.name })}
          </CardTitle>
          <CardDescription>{t('phaseNotice')}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('authRequired')}</CardTitle>
        <CardDescription>{t('phaseNotice')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link href="/auth/login" className={buttonVariants()}>
          {tCommon('signIn')}
        </Link>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const [t, tStatus] = await Promise.all([
    getTranslations('dashboard'),
    getTranslations('common.status'),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">{t('heading')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">{tStatus('checking')}</p>
        }
      >
        <DashboardSessionContent locale={locale} />
      </Suspense>
    </div>
  );
}
