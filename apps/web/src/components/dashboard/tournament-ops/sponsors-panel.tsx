'use client';

import {
  SPONSOR_TIERS,
  type AllowedImageMimeType,
  type AppLocale,
  type SponsorTier,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Handshake, Trash2, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { extractApiErrorMessage } from '@/lib/utils';

interface SponsorsPanelProps {
  locale: AppLocale;
  tournamentId: string;
}

export function SponsorsPanel({ locale, tournamentId }: SponsorsPanelProps) {
  const t = useTranslations('dashboard.ops.sponsors');
  const tTiers = useTranslations('tournaments.sponsors.tiers');
  const queryClient = useQueryClient();

  const nameId = useId();
  const tierId = useId();
  const websiteId = useId();
  const scopeId = useId();
  const orderId = useId();
  const logoInputId = useId();

  const [name, setName] = useState('');
  const [tier, setTier] = useState<SponsorTier>('PARTNER');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [scope, setScope] = useState<'tournament' | 'org'>('tournament');
  const [displayOrder, setDisplayOrder] = useState('0');
  const [logoMediaId, setLogoMediaId] = useState<string | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sponsorsQuery = useQuery({
    queryKey: ['tournament-sponsors-admin', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/sponsors',
        {
          params: {
            path: { tournamentId },
            query: { includeInactive: 'true' },
          },
        },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  async function handleLogoUpload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setNotice(null);
    const mimeType = file.type as AllowedImageMimeType;
    if (
      mimeType !== 'image/png' &&
      mimeType !== 'image/jpeg' &&
      mimeType !== 'image/webp'
    ) {
      setError('PNG, JPEG, or WebP required');
      return;
    }

    setUploading(true);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }
      const dataBase64 = btoa(binary);

      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/media/upload', {
        body: {
          fileName: file.name,
          mimeType,
          purpose: 'SPONSOR_LOGO',
          dataBase64,
        },
      });
      if (!response.ok || !data) {
        setError(extractApiErrorMessage(apiError, response.statusText));
        return;
      }
      setLogoMediaId(data.id);
      setLogoPreviewUrl(data.url);
    } finally {
      setUploading(false);
    }
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      const api = createBrowserApiClient(locale);
      const {
        data,
        error: apiError,
        response,
      } = await api.POST('/api/sponsors', {
        body: {
          name: name.trim(),
          tier,
          tournamentId: scope === 'tournament' ? tournamentId : null,
          websiteUrl: websiteUrl.trim() || null,
          logoMediaId,
          displayOrder: Number.parseInt(displayOrder, 10) || 0,
          isActive: true,
        },
      });
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setName('');
      setWebsiteUrl('');
      setDisplayOrder('0');
      setLogoMediaId(null);
      setLogoPreviewUrl(null);
      setError(null);
      setNotice(t('createdNotice'));
      await queryClient.invalidateQueries({
        queryKey: ['tournament-sponsors-admin', tournamentId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(extractApiErrorMessage(err));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (input: { id: string; isActive: boolean }) => {
      const api = createBrowserApiClient(locale);
      const { error: apiError, response } = await api.PATCH(
        '/api/sponsors/{id}',
        {
          params: { path: { id: input.id } },
          body: { isActive: !input.isActive },
        },
      );
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['tournament-sponsors-admin', tournamentId],
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const api = createBrowserApiClient(locale);
      const { error: apiError, response } = await api.DELETE(
        '/api/sponsors/{id}',
        { params: { path: { id } } },
      );
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['tournament-sponsors-admin', tournamentId],
      });
    },
  });

  const sponsors = sponsorsQuery.data ?? [];

  return (
    <div className="space-y-6" data-testid="sponsors-panel">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Handshake className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-bold text-foreground">{t('title')}</h2>
        </div>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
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
          <Label htmlFor={tierId}>{t('tierLabel')}</Label>
          <select
            id={tierId}
            value={tier}
            onChange={(e) => setTier(e.target.value as SponsorTier)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {SPONSOR_TIERS.map((value) => (
              <option key={value} value={value}>
                {tTiers(value)}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={scopeId}>{t('scopeLabel')}</Label>
          <select
            id={scopeId}
            value={scope}
            onChange={(e) => setScope(e.target.value as 'tournament' | 'org')}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="tournament">{t('scopeTournament')}</option>
            <option value="org">{t('scopeOrg')}</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={websiteId}>{t('websiteLabel')}</Label>
          <Input
            id={websiteId}
            type="url"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder={t('websitePlaceholder')}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={orderId}>{t('orderLabel')}</Label>
          <Input
            id={orderId}
            type="number"
            min={0}
            max={999}
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={logoInputId}>{t('logoLabel')}</Label>
          <div className="flex items-center gap-2">
            <label
              htmlFor={logoInputId}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-semibold hover:bg-muted"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {uploading ? t('uploadingLogo') : t('uploadLogo')}
            </label>
            <input
              id={logoInputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
            />
            {logoPreviewUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoPreviewUrl}
                alt={t('logoReady')}
                className="h-9 w-9 rounded border border-border bg-white object-contain p-0.5"
              />
            )}
          </div>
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
          <Button
            type="submit"
            disabled={createMutation.isPending || uploading}
          >
            {createMutation.isPending ? t('creating') : t('createButton')}
          </Button>
        </div>
      </form>

      {sponsors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {t('empty')}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sponsors.map((sponsor) => (
            <article
              key={sponsor.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs"
            >
              <div className="flex items-start gap-3">
                {sponsor.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={sponsor.logoUrl}
                    alt={sponsor.name}
                    className="h-12 w-12 shrink-0 rounded-lg border border-border bg-white object-contain p-1"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted text-sm font-bold text-muted-foreground">
                    {sponsor.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-foreground">
                    {sponsor.name}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="outline" className="text-[10px]">
                      {tTiers(sponsor.tier)}
                    </Badge>
                    <Badge
                      variant={sponsor.isActive ? 'default' : 'secondary'}
                      className="text-[10px]"
                    >
                      {sponsor.isActive ? t('activeBadge') : t('inactiveBadge')}
                    </Badge>
                    {!sponsor.tournamentId && (
                      <Badge variant="secondary" className="text-[10px]">
                        {t('globalBadge')}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={toggleMutation.isPending}
                  onClick={() =>
                    toggleMutation.mutate({
                      id: sponsor.id,
                      isActive: sponsor.isActive,
                    })
                  }
                >
                  {t('toggleActive')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={t('deleteButton')}
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(sponsor.id)}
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
    </div>
  );
}
