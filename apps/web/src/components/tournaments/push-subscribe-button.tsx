'use client';

import type { AppLocale } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { Bell, BellOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { createBrowserApiClient } from '@/lib/api-client';

interface PushSubscribeButtonProps {
  locale: AppLocale;
  tournamentId: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function PushSubscribeButton({
  locale,
  tournamentId,
}: PushSubscribeButtonProps) {
  const t = useTranslations('tournaments.push');
  const [busy, setBusy] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const configQuery = useQuery({
    queryKey: ['push-config'],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/notifications/push-config',
      );
      if (!response.ok || !data) return { enabled: false, publicKey: null };
      return data;
    },
  });

  if (!configQuery.data?.enabled || !configQuery.data.publicKey) {
    return null;
  }

  async function handleToggle() {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      setFeedback(t('unsupported'));
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const api = createBrowserApiClient(locale);

      if (subscribed) {
        const existing = await registration.pushManager.getSubscription();
        if (existing) {
          await api.DELETE('/api/notifications/push-subscriptions', {
            body: { endpoint: existing.endpoint },
          });
          await existing.unsubscribe();
        }
        setSubscribed(false);
        setFeedback(t('unsubscribed'));
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setFeedback(t('denied'));
        return;
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          configQuery.data!.publicKey!,
        ),
      });
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        setFeedback(t('unsupported'));
        return;
      }

      await api.POST('/api/notifications/push-subscriptions', {
        body: {
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
          locale,
          tournamentId,
        },
      });
      setSubscribed(true);
      setFeedback(t('subscribed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={subscribed ? 'secondary' : 'outline'}
        disabled={busy}
        onClick={() => void handleToggle()}
      >
        {subscribed ? (
          <BellOff className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Bell className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        )}
        {subscribed ? t('disable') : t('enable')}
      </Button>
      {feedback && (
        <span className="text-xs text-muted-foreground" role="status">
          {feedback}
        </span>
      )}
    </div>
  );
}
