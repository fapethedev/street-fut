'use client';

import {
  DEFAULT_BRAND_PALETTE,
  pickAccessibleForeground,
  type AppLocale,
} from '@street-fut/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Palette, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { StreetFutLogo } from '@/components/brand/street-fut-logo';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

interface BrandingSettingsPanelProps {
  locale: AppLocale;
  organizationId: string;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function BrandingSettingsPanel({
  locale,
  organizationId,
}: BrandingSettingsPanelProps) {
  const t = useTranslations('dashboard.branding');
  const queryClient = useQueryClient();

  const primaryId = useId();
  const secondaryId = useId();
  const accentId = useId();
  const logoInputId = useId();

  const [draftPrimary, setDraftPrimary] = useState<string | null>(null);
  const [draftSecondary, setDraftSecondary] = useState<string | null>(null);
  const [draftAccent, setDraftAccent] = useState<string | null>(null);
  const [draftLogoMediaId, setDraftLogoMediaId] = useState<
    string | null | undefined
  >(undefined);
  const [draftLogoUrl, setDraftLogoUrl] = useState<string | null | undefined>(
    undefined,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const brandingQuery = useQuery({
    queryKey: ['organization-branding', organizationId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.GET(
        '/api/organizations/{organizationId}/branding',
        {
          params: { path: { organizationId } },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
  });

  const primaryColor =
    draftPrimary ??
    brandingQuery.data?.primaryColor ??
    DEFAULT_BRAND_PALETTE.primaryColor;
  const secondaryColor =
    draftSecondary ??
    brandingQuery.data?.secondaryColor ??
    DEFAULT_BRAND_PALETTE.secondaryColor;
  const accentColor =
    draftAccent ??
    brandingQuery.data?.accentColor ??
    DEFAULT_BRAND_PALETTE.accentColor;
  const logoMediaId =
    draftLogoMediaId !== undefined
      ? draftLogoMediaId
      : (brandingQuery.data?.logoMediaId ?? null);
  const logoUrl =
    draftLogoUrl !== undefined
      ? draftLogoUrl
      : (brandingQuery.data?.logoUrl ?? null);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        throw new Error('Only PNG, JPEG and WebP images are supported');
      }
      const dataBase64 = await readFileAsBase64(file);
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.POST(
        '/api/media/upload',
        {
          body: {
            fileName: file.name,
            mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
            purpose: 'ORG_LOGO',
            dataBase64,
          },
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: (asset) => {
      setDraftLogoMediaId(asset.id);
      setDraftLogoUrl(asset.url);
      setError(null);
      playSoundEffect('tapConfirm');
    },
    onError: (err) => {
      setError(t('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      primaryColor: string;
      secondaryColor: string;
      accentColor: string;
      logoMediaId: string | null;
    }) => {
      const api = createBrowserApiClient(locale);
      const { data, error: apiError, response } = await api.PATCH(
        '/api/organizations/branding',
        {
          body: payload,
        },
      );
      if (!response.ok || !data) {
        throw new Error(extractApiErrorMessage(apiError, response.statusText));
      }
      return data;
    },
    onSuccess: async () => {
      setDraftPrimary(null);
      setDraftSecondary(null);
      setDraftAccent(null);
      setDraftLogoMediaId(undefined);
      setDraftLogoUrl(undefined);
      setError(null);
      setNotice(t('savedNotice'));
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries({
        queryKey: ['organization-branding', organizationId],
      });
    },
    onError: (err) => {
      setNotice(null);
      setError(t('error', { detail: extractApiErrorMessage(err) }));
    },
  });

  function handleLogoFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    uploadMutation.mutate(file);
    event.target.value = '';
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    saveMutation.mutate({
      primaryColor,
      secondaryColor,
      accentColor,
      logoMediaId,
    });
  }

  function handleResetDefaults() {
    setNotice(null);
    setError(null);
    saveMutation.mutate({
      primaryColor: DEFAULT_BRAND_PALETTE.primaryColor,
      secondaryColor: DEFAULT_BRAND_PALETTE.secondaryColor,
      accentColor: DEFAULT_BRAND_PALETTE.accentColor,
      logoMediaId: null,
    });
  }

  const previewPrimaryFg = pickAccessibleForeground(primaryColor);
  const previewAccentFg = pickAccessibleForeground(accentColor);
  const previewSurfaceFg = pickAccessibleForeground(secondaryColor);

  return (
    <Card data-testid="branding-settings-panel">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Palette className="h-5 w-5 text-primary" aria-hidden="true" />
          <CardTitle>{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <form
          onSubmit={handleSave}
          className="space-y-4"
          data-testid="branding-settings-form"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={primaryId}>{t('primaryLabel')}</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={t('primaryLabel')}
                  value={primaryColor}
                  onChange={(e) => setDraftPrimary(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
                />
                <Input
                  id={primaryId}
                  type="text"
                  pattern="^#[0-9A-Fa-f]{6}$"
                  value={primaryColor}
                  onChange={(e) => setDraftPrimary(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={secondaryId}>{t('secondaryLabel')}</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={t('secondaryLabel')}
                  value={secondaryColor}
                  onChange={(e) => setDraftSecondary(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
                />
                <Input
                  id={secondaryId}
                  type="text"
                  pattern="^#[0-9A-Fa-f]{6}$"
                  value={secondaryColor}
                  onChange={(e) => setDraftSecondary(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={accentId}>{t('accentLabel')}</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={t('accentLabel')}
                  value={accentColor}
                  onChange={(e) => setDraftAccent(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
                />
                <Input
                  id={accentId}
                  type="text"
                  pattern="^#[0-9A-Fa-f]{6}$"
                  value={accentColor}
                  onChange={(e) => setDraftAccent(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor={logoInputId}>{t('logoLabel')}</Label>
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor={logoInputId}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>
                  {uploadMutation.isPending ? t('uploading') : t('uploadButton')}
                </span>
                <input
                  id={logoInputId}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoFileChange}
                  disabled={uploadMutation.isPending}
                  className="sr-only"
                />
              </label>

              {logoMediaId && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDraftLogoMediaId(null);
                    setDraftLogoUrl(null);
                  }}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {t('removeLogo')}
                </Button>
              )}
            </div>
          </div>

          {/* Live Portal Preview */}
          <div
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border p-4 transition-colors"
            style={{
              backgroundColor: secondaryColor,
              color: previewSurfaceFg,
            }}
          >
            <div className="flex items-center gap-3">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={t('previewBadge')}
                  className="h-12 w-12 rounded-lg bg-white/80 object-contain p-1"
                />
              ) : (
                <StreetFutLogo variant="badge" size={48} />
              )}
              <div>
                <span
                  className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: primaryColor,
                    color: previewPrimaryFg,
                  }}
                >
                  {t('previewBadge')}
                </span>
                <p className="mt-1 text-sm font-bold">{t('previewTitle')}</p>
              </div>
            </div>

            <span
              className="font-score rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: accentColor,
                color: previewAccentFg,
              }}
            >
              ● {t('previewLive')}
            </span>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
            >
              {notice}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saveMutation.isPending}>
              <Save className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {saveMutation.isPending ? t('saving') : t('saveButton')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={handleResetDefaults}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {t('resetButton')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
