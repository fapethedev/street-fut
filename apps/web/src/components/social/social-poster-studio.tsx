'use client';

import type { AppLocale } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Download, Share2, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';

type PosterKind = 'matchday' | 'final-score' | 'standings' | 'top-scorer';
type PosterFormat = '16:9' | '1:1' | '9:16';

interface SocialPosterStudioProps {
  locale: AppLocale;
  tournamentId: string;
  tournamentSlug: string;
  tournamentName: string;
}

export function SocialPosterStudio({
  locale,
  tournamentId,
  tournamentSlug,
  tournamentName,
}: SocialPosterStudioProps) {
  const t = useTranslations('dashboard.socialStudio');
  const kindId = useId();
  const formatId = useId();
  const langId = useId();
  const matchIdSelect = useId();

  const [kind, setKind] = useState<PosterKind>('standings');
  const [format, setFormat] = useState<PosterFormat>('16:9');
  const [posterLocale, setPosterLocale] = useState<AppLocale>(locale);
  const [selectedMatchId, setSelectedMatchId] = useState('');
  const [copied, setCopied] = useState(false);

  const matchesQuery = useQuery({
    queryKey: ['og-studio-matches', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/matches',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const teamsQuery = useQuery({
    queryKey: ['og-studio-teams', tournamentId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/tournaments/{tournamentId}/teams',
        { params: { path: { tournamentId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  const matches = useMemo(() => matchesQuery.data ?? [], [matchesQuery.data]);
  const teamsMap = useMemo(
    () => new Map((teamsQuery.data ?? []).map((team) => [team.id, team.name])),
    [teamsQuery.data],
  );

  const activeMatchId = matches.some((m) => m.id === selectedMatchId)
    ? selectedMatchId
    : (matches[0]?.id ?? '');

  const needsMatch = kind === 'matchday' || kind === 'final-score';
  const posterPath = useMemo(() => {
    const query = `locale=${posterLocale}&format=${encodeURIComponent(format)}`;
    if (needsMatch) {
      if (!activeMatchId) return null;
      return `/og/${kind}/${activeMatchId}?${query}`;
    }
    return `/og/${kind}/${encodeURIComponent(tournamentSlug)}?${query}`;
  }, [activeMatchId, format, kind, needsMatch, posterLocale, tournamentSlug]);

  const absolutePosterUrl =
    posterPath && typeof window !== 'undefined'
      ? `${window.location.origin}${posterPath}`
      : posterPath;

  async function handleCopy() {
    if (!absolutePosterUrl || !navigator.clipboard) return;
    await navigator.clipboard.writeText(absolutePosterUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleShare() {
    if (!absolutePosterUrl) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({
        title: tournamentName,
        url: absolutePosterUrl,
      });
      return;
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(`${tournamentName} — ${absolutePosterUrl}`)}`,
      '_blank',
      'noopener,noreferrer',
    );
  }

  return (
    <section
      className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-2xs"
      data-testid="social-poster-studio"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-lg font-bold text-foreground">{t('title')}</h2>
        </div>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor={kindId}>{t('templateLabel')}</Label>
          <select
            id={kindId}
            value={kind}
            onChange={(e) => setKind(e.target.value as PosterKind)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="standings">{t('templates.standings')}</option>
            <option value="top-scorer">{t('templates.top-scorer')}</option>
            <option value="matchday">{t('templates.matchday')}</option>
            <option value="final-score">{t('templates.final-score')}</option>
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor={formatId}>{t('formatLabel')}</Label>
          <select
            id={formatId}
            value={format}
            onChange={(e) => setFormat(e.target.value as PosterFormat)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="16:9">{t('formats.16:9')}</option>
            <option value="1:1">{t('formats.1:1')}</option>
            <option value="9:16">{t('formats.9:16')}</option>
          </select>
        </div>

        <div className="space-y-1">
          <Label htmlFor={langId}>{t('languageLabel')}</Label>
          <select
            id={langId}
            value={posterLocale}
            onChange={(e) => setPosterLocale(e.target.value as AppLocale)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="fr">Français (FR)</option>
            <option value="en">English (EN)</option>
          </select>
        </div>

        {needsMatch && (
          <div className="space-y-1">
            <Label htmlFor={matchIdSelect}>{t('matchLabel')}</Label>
            <select
              id={matchIdSelect}
              value={activeMatchId}
              onChange={(e) => setSelectedMatchId(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {matches.map((m) => {
                const home = m.homeTeamId
                  ? (teamsMap.get(m.homeTeamId) ?? 'TBD')
                  : 'TBD';
                const away = m.awayTeamId
                  ? (teamsMap.get(m.awayTeamId) ?? 'TBD')
                  : 'TBD';
                return (
                  <option key={m.id} value={m.id}>
                    {home} {m.homeScore}–{m.awayScore} {away}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {posterPath ? (
        <>
          <div className="overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={posterPath}
              src={posterPath}
              alt={`${tournamentName} — ${t(`templates.${kind}`)}`}
              className={`mx-auto rounded-lg border border-border object-contain shadow-xs ${
                format === '9:16'
                  ? 'max-h-[420px]'
                  : format === '1:1'
                    ? 'max-h-[360px]'
                    : 'w-full max-w-2xl'
              }`}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={posterPath}
              download={`street-fut-${tournamentSlug}-${kind}-${format.replace(':', 'x')}-${posterLocale}.png`}
              className={buttonVariants({ size: 'sm' })}
            >
              <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {t('downloadPng')}
            </a>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleCopy()}
            >
              {copied ? (
                <Check className="mr-1.5 h-4 w-4 text-primary" aria-hidden="true" />
              ) : (
                <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" />
              )}
              {copied ? t('copied') : t('copyLink')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleShare()}
            >
              <Share2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {t('share')}
            </Button>
          </div>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t('noMatches')}
        </p>
      )}
    </section>
  );
}
