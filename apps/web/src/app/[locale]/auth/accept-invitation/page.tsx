import { isAppLocale } from '@street-fut/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { locale as getRootLocale } from 'next/root-params';
import { Suspense } from 'react';
import { AcceptInvitationCard } from '@/components/auth/accept-invitation-card';
import { routing } from '@/i18n/routing';

interface AcceptInvitationPageProps {
  searchParams: Promise<{ id?: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const currentLocale = await getRootLocale();
  const locale = isAppLocale(currentLocale)
    ? currentLocale
    : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: 'auth.acceptInvitation' });

  return {
    title: t('metaTitle'),
  };
}

async function AcceptInvitationContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ id?: string }>;
}) {
  const params = await searchParamsPromise;
  return <AcceptInvitationCard invitationId={params.id ?? null} />;
}

export default function AcceptInvitationPage({
  searchParams,
}: AcceptInvitationPageProps) {
  return (
    <Suspense
      fallback={<div className="mx-auto h-44 max-w-md rounded-xl bg-muted/40" />}
    >
      <AcceptInvitationContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
