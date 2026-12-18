import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense, type ReactNode } from 'react';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { PwaRegistrar } from '@/components/pwa/pwa-registrar';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { QueryProvider } from '@/providers/query-provider';
import '../globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'common' });

  return {
    title: t('appName'),
    description: t('tagline'),
    alternates: {
      canonical: `/${locale}`,
      languages: {
        fr: '/fr',
        en: '/en',
      },
    },
  };
}

export default async function LocaleLayout({
  children,
}: {
  children: ReactNode;
}) {
  const currentLocale = await getRootLocale();
  if (!isAppLocale(currentLocale)) {
    notFound();
  }

  const [messages, t] = await Promise.all([
    getMessages(),
    getTranslations('common'),
  ]);

  const apiDocsUrl = `${process.env.API_INTERNAL_URL ?? 'http://localhost:4000'}/docs`;

  return (
    <html
      lang={currentLocale}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground flex flex-col">
        <NextIntlClientProvider locale={currentLocale} messages={messages}>
          <QueryProvider>
            <PwaRegistrar />
            <header className="border-b border-border bg-card/80 backdrop-blur-xs">
              <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
                <div className="flex items-center gap-6">
                  <Link
                    href="/"
                    className="text-lg font-bold tracking-tight text-foreground"
                  >
                    {t('appName')}
                  </Link>
                  <nav className="hidden items-center gap-4 text-sm text-muted-foreground sm:flex">
                    <Link
                      href="/"
                      className="transition-colors hover:text-foreground"
                    >
                      {t('nav.home')}
                    </Link>
                    <Link
                      href="/dashboard"
                      className="transition-colors hover:text-foreground"
                    >
                      {t('nav.dashboard')}
                    </Link>
                    <Link
                      href="/auth/login"
                      className="transition-colors hover:text-foreground"
                    >
                      {t('nav.login')}
                    </Link>
                    <a
                      href={apiDocsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="transition-colors hover:text-foreground"
                    >
                      {t('nav.apiDocs')}
                    </a>
                  </nav>
                </div>

                <Suspense fallback={<div className="h-8 w-20" />}>
                  <LocaleSwitcher />
                </Suspense>
              </div>
            </header>

            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
              {children}
            </main>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
