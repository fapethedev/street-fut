import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { Host_Grotesk, Space_Grotesk } from 'next/font/google';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense, type ReactNode } from 'react';
import { StreetFutLogo } from '@/components/brand/street-fut-logo';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { PwaRegistrar } from '@/components/pwa/pwa-registrar';
import { MobileNavSheet } from '@/components/ui/mobile-nav-sheet';
import { SoundToggle } from '@/components/ui/sound-toggle';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { QueryProvider } from '@/providers/query-provider';
import '../globals.css';

const hostGrotesk = Host_Grotesk({
  variable: '--font-host-grotesk',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
  weight: ['500', '600', '700'],
});

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('street_fut_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;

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

  return (
    <html
      lang={currentLocale}
      suppressHydrationWarning
      className={`${hostGrotesk.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <NextIntlClientProvider locale={currentLocale} messages={messages}>
          <QueryProvider>
            <PwaRegistrar />
            <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
              <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
                <div className="flex items-center gap-6">
                  <Link
                    href="/"
                    className="group flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-foreground"
                  >
                    <StreetFutLogo
                      variant="mark"
                      size={34}
                      priority
                      className="transition-transform duration-200 group-hover:scale-105"
                    />
                    <span className="uppercase tracking-wide">
                      {t('appName')}
                    </span>
                  </Link>
                  <nav className="hidden items-center gap-1 text-sm font-semibold text-muted-foreground sm:flex">
                    <Link
                      href="/"
                      className="rounded-lg px-3 py-2 transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      {t('nav.home')}
                    </Link>
                    <Link
                      href="/tournaments"
                      className="rounded-lg px-3 py-2 transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      {t('nav.tournaments')}
                    </Link>
                    <Link
                      href="/dashboard"
                      className="rounded-lg px-3 py-2 transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      {t('nav.dashboard')}
                    </Link>
                    <Link
                      href="/auth/login"
                      className="rounded-lg px-3 py-2 transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      {t('nav.login')}
                    </Link>
                  </nav>
                </div>

                <div className="flex items-center gap-1.5">
                  <SoundToggle />
                  <ThemeToggle />
                  <Suspense fallback={<div className="h-8 w-20" />}>
                    <LocaleSwitcher />
                  </Suspense>
                  <MobileNavSheet />
                </div>
              </div>
            </header>

            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
              {children}
            </main>

            <footer className="mt-auto border-t border-border bg-card/70">
              <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex items-center gap-3">
                  <StreetFutLogo variant="mark" size={30} />
                  <div>
                    <p className="text-sm font-extrabold uppercase tracking-wide text-foreground">
                      {t('appName')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('footer.tagline')}
                    </p>
                  </div>
                </div>
                <p className="font-score text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('footer.sportsList')}
                </p>
              </div>
            </footer>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
