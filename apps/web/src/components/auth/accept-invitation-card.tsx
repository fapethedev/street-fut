'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Link, useRouter } from '@/i18n/navigation';
import { authClient } from '@/lib/auth-client';

interface AcceptInvitationCardProps {
  invitationId: string | null;
}

export function AcceptInvitationCard({
  invitationId,
}: AcceptInvitationCardProps) {
  const t = useTranslations('auth.acceptInvitation');
  const commonT = useTranslations('common.actions');
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  async function handleAccept() {
    if (!invitationId) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await authClient.organization.acceptInvitation({
        invitationId,
      });
      if (result.error) {
        setError(result.error.message ?? t('error'));
      } else {
        setAccepted(true);
        router.push('/dashboard');
      }
    } catch {
      setError(t('error'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>{t('heading')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!invitationId ? (
          <p role="alert" className="text-sm text-destructive">
            {t('missingId')}
          </p>
        ) : (
          <>
            {error && (
              <p
                role="alert"
                className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            {accepted && (
              <p
                role="status"
                className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
              >
                {t('accepted')}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => void handleAccept()}
                disabled={submitting || accepted}
              >
                {submitting ? t('accepting') : t('acceptButton')}
              </Button>
              <Link
                href="/auth/login"
                className="inline-flex min-h-10 items-center rounded-md border border-border px-4 text-sm font-medium"
              >
                {commonT('signIn')}
              </Link>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
