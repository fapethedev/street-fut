'use client';

import {
  NOTIFICATION_CHANNEL_TYPES,
  type AppLocale,
  type NotificationChannelType,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Send, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

interface NotificationsPanelProps {
  locale: AppLocale;
  tournamentId: string;
}

export function NotificationsPanel({
  locale,
  tournamentId,
}: NotificationsPanelProps) {
  const t = useTranslations('dashboard.ops.notifications');
  const queryClient = useQueryClient();

  const nameId = useId();
  const typeId = useId();
  const urlId = useId();
  const secretId = useId();
  const langId = useId();

  const [name, setName] = useState('');
  const [type, setType] = useState<NotificationChannelType>('DISCORD');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [signingSecret, setSigningSecret] = useState('');
  const [channelLocale, setChannelLocale] = useState<AppLocale>(locale);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const channelsQuery = useQuery({
    queryKey: ['notification-channels', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/notification-channels',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const deliveriesQuery = useQuery({
    queryKey: ['notification-deliveries', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/notification-deliveries',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST(
        '/api/tournaments/{tournamentId}/notification-channels',
        {
          params: { path: { tournamentId } },
          body: {
            name: name.trim(),
            type,
            webhookUrl: webhookUrl.trim(),
            signingSecret: signingSecret.trim() || null,
            locale: channelLocale,
            events: [
              'SCHEDULE_PUBLISHED',
              'MATCH_STARTED',
              'GOAL_SCORED',
              'MATCH_FINISHED',
            ],
            isActive: true,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setName('');
      setWebhookUrl('');
      setSigningSecret('');
      setError(null);
      setNotice(t('createdNotice'));
      await queryClient.invalidateQueries({
        queryKey: ['notification-channels', tournamentId],
      });
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const testMutation = useMutation({
    mutationFn: async (id: string) => {
      const api = createBrowserApiClient(locale);
      const { error: apiError, response } = await api.POST(
        '/api/notification-channels/{id}/test',
        { params: { path: { id } } },
      );
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
    },
    onSuccess: () => {
      setError(null);
      setNotice(t('testQueued'));
      setTimeout(() => {
        void queryClient.invalidateQueries({
          queryKey: ['notification-deliveries', tournamentId],
        });
      }, 1500);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const api = createBrowserApiClient(locale);
      const { error: apiError, response } = await api.DELETE(
        '/api/notification-channels/{id}',
        { params: { path: { id } } },
      );
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['notification-channels', tournamentId],
      });
    },
  });

  const channels = channelsQuery.data ?? [];
  const deliveries = deliveriesQuery.data ?? [];

  return (
    <div className="space-y-6" data-testid="notifications-panel">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <BellRing className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-bold text-foreground">{t('title')}</h2>
        </div>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !webhookUrl.trim()) return;
          createMutation.mutate();
        }}
        className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-2xs sm:grid-cols-2 lg:grid-cols-3"
      >
        <div className="space-y-1.5">
          <Label htmlFor={nameId}>{t('nameLabel')}</Label>
          <Input
            id={nameId}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('namePlaceholder')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={typeId}>{t('typeLabel')}</Label>
          <select
            id={typeId}
            value={type}
            onChange={(e) => setType(e.target.value as NotificationChannelType)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {NOTIFICATION_CHANNEL_TYPES.map((channelType) => (
              <option key={channelType} value={channelType}>
                {channelType}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={langId}>{t('localeLabel')}</Label>
          <select
            id={langId}
            value={channelLocale}
            onChange={(e) => setChannelLocale(e.target.value as AppLocale)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="fr">FR</option>
            <option value="en">EN</option>
          </select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={urlId}>{t('webhookUrlLabel')}</Label>
          <Input
            id={urlId}
            type="url"
            required
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://discord.com/api/webhooks/..."
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={secretId}>{t('secretLabel')}</Label>
          <Input
            id={secretId}
            value={signingSecret}
            onChange={(e) => setSigningSecret(e.target.value)}
            placeholder={t('secretPlaceholder')}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-3">
          <div>
            {error && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="text-xs font-medium text-primary">
                {notice}
              </p>
            )}
          </div>
          <Button type="submit" disabled={createMutation.isPending}>
            {t('createButton')}
          </Button>
        </div>
      </form>

      {channels.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
          {t('emptyChannels')}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {channels.map((channel) => (
            <article
              key={channel.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-foreground">{channel.name}</p>
                  <Badge variant="outline">{channel.type}</Badge>
                  <Badge variant="secondary">
                    {channel.locale.toUpperCase()}
                  </Badge>
                </div>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {channel.webhookUrl}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testMutation.isPending}
                  onClick={() => testMutation.mutate(channel.id)}
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {t('testButton')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={t('deleteButton')}
                  onClick={() => deleteMutation.mutate(channel.id)}
                >
                  <Trash2
                    className="h-4 w-4 text-destructive"
                    aria-hidden="true"
                  />
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {deliveries.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-foreground">
            {t('deliveriesTitle')}
          </h3>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{t('colEvent')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('colStatus')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('colHttp')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('colError')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {deliveries.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-2 font-mono">{item.eventType}</td>
                    <td className="px-4 py-2">
                      <Badge
                        variant={
                          item.status === 'SENT'
                            ? 'default'
                            : item.status === 'SKIPPED'
                              ? 'secondary'
                              : 'destructive'
                        }
                      >
                        {item.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2">{item.httpStatus ?? '–'}</td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {item.errorMessage ?? '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
