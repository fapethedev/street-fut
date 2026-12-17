import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { LoginForm } from '@/components/auth/login-form';
import { routing } from '@/i18n/routing';

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'auth' });

  return {
    title: t('pageTitle'),
    alternates: {
      canonical: `/${locale}/auth/login`,
      languages: {
        fr: '/fr/auth/login',
        en: '/en/auth/login',
      },
    },
  };
}

export default function LoginPage() {
  return (
    <div className="py-8">
      <LoginForm />
    </div>
  );
}
