import { isAppLocale, type AppLocale } from '@street-fut/shared';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense, type ReactNode } from 'react';
import { DashboardNavSidebar } from '@/components/dashboard/dashboard-nav-sidebar';
import { routing } from '@/i18n/routing';
import { getServerAuthContext } from '@/lib/api-server';

async function DashboardSidebarLoader({ locale }: { locale: AppLocale }) {
  const authContext = await getServerAuthContext(locale);
  if (!authContext) {
    return null;
  }
  return <DashboardNavSidebar authContext={authContext} />;
}

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const currentLocale = await getRootLocale();
  const locale: AppLocale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <Suspense
        fallback={
          <div className="h-14 w-full shrink-0 animate-pulse rounded-2xl bg-muted/50 lg:h-64 lg:w-64" />
        }
      >
        <DashboardSidebarLoader locale={locale} />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
