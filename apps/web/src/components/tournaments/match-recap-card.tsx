'use client';

import type { AppLocale } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import { FileText, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { createBrowserApiClient } from '@/lib/api-client';

interface MatchRecapCardProps {
  locale: AppLocale;
  matchId: string;
}

export function MatchRecapCard({ locale, matchId }: MatchRecapCardProps) {
  const t = useTranslations('tournaments.recap');

  const query = useQuery({
    queryKey: ['match-recap', matchId, locale],
    enabled: Boolean(matchId),
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/matches/{id}/recap', {
        params: {
          path: { id: matchId },
          query: { locale },
          header: { 'accept-language': locale },
        },
      });
      if (!response.ok || !data) return null;
      return data;
    },
  });

  const recap = query.data;
  if (!recap) {
    return null;
  }

  return (
    <article
      data-testid="match-recap-card"
      className="space-y-3 rounded-2xl border border-primary/40 bg-primary/5 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-primary">
            {t('badge')}
          </span>
        </div>
        <Badge variant="outline" className="text-[10px] font-mono">
          <Sparkles className="mr-1 h-3 w-3" aria-hidden="true" />
          {recap.provider}
        </Badge>
      </div>

      <h3 className="text-base font-extrabold text-foreground">
        {recap.headline}
      </h3>
      <p className="text-sm leading-relaxed text-foreground/90">
        {recap.summary}
      </p>

      {recap.highlights.length > 0 && (
        <ul className="flex flex-wrap gap-2 pt-1">
          {recap.highlights.map((item, idx) => (
            <li
              key={`${idx}-${item}`}
              className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground"
            >
              {item}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
