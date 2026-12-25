'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

type ApiKeySummary = components['schemas']['ApiKeySummaryDto'];
type CreatedApiKey = components['schemas']['CreateApiKeyResponseDto'];

interface ApiKeysPanelProps {
  locale: AppLocale;
  organizationId: string;
  canCreateOrganizerKey: boolean;
}

export function ApiKeysPanel({
  locale,
  organizationId,
  canCreateOrganizerKey,
}: ApiKeysPanelProps) {
  const t = useTranslations('dashboard.apiKeys');
  const format = useFormatter();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [scope, setScope] = useState<'read' | 'organizer'>('read');
  const [expiresInDays, setExpiresInDays] = useState<string>('90');
  const [newlyCreated, setNewlyCreated] = useState<CreatedApiKey | null>(null);
  const [copiedId, setCopiedId] = useState<'key' | 'config' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const queryKey = ['mcp-api-keys', organizationId];

  const keysQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error, response } = await api.GET('/api/api-keys');
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(error, response.statusText));
      }
      return data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const parsedDays =
        expiresInDays === 'never' ? null : Number.parseInt(expiresInDays, 10);
      const { data, error, response } = await api.POST('/api/api-keys', {
        body: {
          name: name.trim(),
          scope: canCreateOrganizerKey ? scope : 'read',
          expiresInDays: Number.isFinite(parsedDays) ? parsedDays : null,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(error, response.statusText));
      }
      return data;
    },
    onSuccess: (created) => {
      setNewlyCreated(created);
      setName('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      setFormError(extractApiErrorMessage(err));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (id: string) => {
      const api = createBrowserApiClient(locale);
      const { error, response } = await api.DELETE('/api/api-keys/{id}', {
        params: { path: { id } },
      });
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(error, response.statusText));
      }
      return id;
    },
    onSuccess: (deletedId) => {
      if (newlyCreated?.id === deletedId) {
        setNewlyCreated(null);
      }
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      setFormError(extractApiErrorMessage(err));
    },
  });

  const keys: ApiKeySummary[] = keysQuery.data ?? [];

  const mcpSnippet = newlyCreated
    ? JSON.stringify(
        {
          mcpServers: {
            'street-fut': {
              url: 'http://localhost:4200/mcp',
              headers: {
                'x-api-key': newlyCreated.key,
              },
            },
          },
        },
        null,
        2,
      )
    : '';

  async function copyText(text: string, target: 'key' | 'config') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(target);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  return (
    <Card data-testid="api-keys-panel">
      <CardHeader>
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" aria-hidden="true" />
          <CardTitle>{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length < 2) return;
            createMutation.mutate();
          }}
          className="grid gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className="space-y-1 sm:col-span-5">
            <label
              htmlFor="api-key-name"
              className="text-xs font-medium text-muted-foreground"
            >
              {t('nameLabel')}
            </label>
            <Input
              id="api-key-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('namePlaceholder')}
              minLength={2}
              maxLength={80}
              required
            />
          </div>

          <div className="space-y-1 sm:col-span-3">
            <label
              htmlFor="api-key-scope"
              className="text-xs font-medium text-muted-foreground"
            >
              {t('scopeLabel')}
            </label>
            <select
              id="api-key-scope"
              value={canCreateOrganizerKey ? scope : 'read'}
              onChange={(e) =>
                setScope(
                  e.target.value === 'organizer' ? 'organizer' : 'read',
                )
              }
              disabled={!canCreateOrganizerKey}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="read">{t('scopes.read')}</option>
              {canCreateOrganizerKey && (
                <option value="organizer">{t('scopes.organizer')}</option>
              )}
            </select>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="api-key-expiry"
              className="text-xs font-medium text-muted-foreground"
            >
              {t('expiryLabel')}
            </label>
            <select
              id="api-key-expiry"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="30">{t('expiries.d30')}</option>
              <option value="90">{t('expiries.d90')}</option>
              <option value="365">{t('expiries.d365')}</option>
              <option value="never">{t('expiries.never')}</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <Button
              type="submit"
              className="w-full"
              disabled={createMutation.isPending || name.trim().length < 2}
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {createMutation.isPending ? t('creating') : t('createButton')}
            </Button>
          </div>
        </form>

        {formError && (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {formError}
          </p>
        )}

        {newlyCreated && (
          <div
            data-testid="api-key-secret-banner"
            className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-4"
          >
            <p className="text-sm font-semibold text-foreground">
              {t('createdNotice')}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code
                data-testid="api-key-plaintext"
                className="flex-1 break-all rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"
              >
                {newlyCreated.key}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void copyText(newlyCreated.key, 'key')}
              >
                {copiedId === 'key' ? (
                  <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copiedId === 'key' ? t('copied') : t('copyKey')}
              </Button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {t('snippetTitle')}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void copyText(mcpSnippet, 'config')}
                >
                  {copiedId === 'config' ? (
                    <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedId === 'config' ? t('copied') : t('copySnippet')}
                </Button>
              </div>
              <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-xs text-muted-foreground">
                {mcpSnippet}
              </pre>
            </div>
          </div>
        )}

        {keysQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">{t('loading')}</p>
        ) : keys.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {keys.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                data-testid={`api-key-row-${item.id}`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {item.name}
                    </span>
                    <Badge
                      variant={
                        item.scope === 'organizer' ? 'default' : 'secondary'
                      }
                    >
                      {t(`scopes.${item.scope}`)}
                    </Badge>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground">
                    {item.start ?? item.prefix ?? 'sfk_'}•••• ·{' '}
                    {t('createdAt', {
                      date: format.dateTime(new Date(item.createdAt), {
                        dateStyle: 'medium',
                      }),
                    })}
                    {item.expiresAt
                      ? ` · ${t('expiresAt', {
                          date: format.dateTime(new Date(item.expiresAt), {
                            dateStyle: 'medium',
                          }),
                        })}`
                      : ` · ${t('expiries.never')}`}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={revokeMutation.isPending}
                  onClick={() => revokeMutation.mutate(item.id)}
                >
                  <Trash2
                    className="mr-1.5 h-3.5 w-3.5 text-destructive"
                    aria-hidden="true"
                  />
                  {t('revokeButton')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
