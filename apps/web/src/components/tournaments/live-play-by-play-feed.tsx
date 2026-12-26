'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, Mic } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { createBrowserApiClient } from '@/lib/api-client';
import { MatchRecapCard } from './match-recap-card';

type PublicMatch = components['schemas']['MatchDto'];
type PublicTeam = components['schemas']['TeamDto'];

interface LivePlayByPlayFeedProps {
  locale: AppLocale;
  matches: PublicMatch[];
  teams: PublicTeam[];
}

interface MergedItem {
  id: string;
  source: 'OFFICIAL' | 'MEDIA';
  minute: number | null;
  occurredAt: string;
  label: string;
  authorOrTeam: string;
  photoUrl: string | null;
}

export function LivePlayByPlayFeed({
  locale,
  matches,
  teams,
}: LivePlayByPlayFeedProps) {
  const t = useTranslations('tournaments.liveFeed');
  const tRef = useTranslations('referee.events');
  const tTournaments = useTranslations('tournaments');
  const format = useFormatter();
  const queryClient = useQueryClient();
  const selectId = useId();

  const teamsMap = useMemo(
    () => new Map(teams.map((team) => [team.id, team.name])),
    [teams],
  );

  const defaultMatchId = useMemo(() => {
    const live = matches.find((m) => m.status === 'LIVE');
    return live?.id ?? matches[0]?.id ?? '';
  }, [matches]);

  const [selectedMatchId, setSelectedMatchId] = useState(defaultMatchId);
  const activeMatchId = matches.some((m) => m.id === selectedMatchId)
    ? selectedMatchId
    : defaultMatchId;

  const detailQuery = useQuery({
    queryKey: ['public-match-detail', activeMatchId],
    enabled: Boolean(activeMatchId),
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/matches/{id}', {
        params: { path: { id: activeMatchId } },
      });
      if (!response.ok || !data) return null;
      return data;
    },
  });

  const commentaryQuery = useQuery({
    queryKey: ['public-match-commentary', activeMatchId],
    enabled: Boolean(activeMatchId),
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET(
        '/api/matches/{id}/commentary',
        { params: { path: { id: activeMatchId } } },
      );
      if (!response.ok || !data) return [];
      return data;
    },
  });

  useEffect(() => {
    if (!activeMatchId || typeof EventSource === 'undefined') return;
    const source = new EventSource(`/api/realtime/matches/${activeMatchId}`);
    const refresh = () => {
      void queryClient.invalidateQueries({
        queryKey: ['public-match-detail', activeMatchId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['public-match-commentary', activeMatchId],
      });
    };
    source.addEventListener('match.event_recorded', refresh);
    source.addEventListener('match.event_voided', refresh);
    source.addEventListener('match.commentary_posted', refresh);
    source.addEventListener('match.commentary_deleted', refresh);
    return () => source.close();
  }, [activeMatchId, queryClient]);

  const merged = useMemo<MergedItem[]>(() => {
    const items: MergedItem[] = [];

    for (const ev of detailQuery.data?.events ?? []) {
      items.push({
        id: `ev-${ev.id}`,
        source: 'OFFICIAL',
        minute: ev.minute,
        occurredAt: ev.occurredAt,
        label: tRef(ev.type),
        authorOrTeam: ev.teamId ? (teamsMap.get(ev.teamId) ?? '') : '',
        photoUrl: null,
      });
    }

    for (const c of commentaryQuery.data ?? []) {
      items.push({
        id: `cm-${c.id}`,
        source: 'MEDIA',
        minute: c.minute,
        occurredAt: c.createdAt,
        label: c.content,
        authorOrTeam: `${t(`kinds.${c.kind}`)} · ${c.authorName}`,
        photoUrl: c.photoUrl,
      });
    }

    return items.sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
    );
  }, [commentaryQuery.data, detailQuery.data?.events, t, tRef, teamsMap]);

  if (matches.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        {t('empty')}
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="live-play-by-play-feed">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-base font-bold text-foreground">{t('title')}</h2>
        <div className="w-full max-w-xs space-y-1">
          <Label htmlFor={selectId} className="text-xs">
            {t('selectMatch')}
          </Label>
          <select
            id={selectId}
            value={activeMatchId}
            onChange={(e) => setSelectedMatchId(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs font-semibold"
          >
            {matches.map((m) => {
              const home = m.homeTeamId
                ? (teamsMap.get(m.homeTeamId) ?? tTournaments('tbdTeam'))
                : tTournaments('tbdTeam');
              const away = m.awayTeamId
                ? (teamsMap.get(m.awayTeamId) ?? tTournaments('tbdTeam'))
                : tTournaments('tbdTeam');
              return (
                <option key={m.id} value={m.id}>
                  {home} {m.homeScore}–{m.awayScore} {away} (
                  {tTournaments(`matchStatuses.${m.status}`)})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {activeMatchId && (
        <MatchRecapCard locale={locale} matchId={activeMatchId} />
      )}

      {merged.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {t('empty')}
        </div>
      ) : (
        <ol className="space-y-2.5">
          {merged.map((item) => (
            <li
              key={item.id}
              className={`rounded-2xl border p-4 ${
                item.source === 'OFFICIAL'
                  ? 'border-primary/40 bg-primary/5'
                  : 'border-border bg-card'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {item.minute !== null && (
                  <Badge variant="outline" className="font-score">
                    {item.minute}&apos;
                  </Badge>
                )}
                <Badge
                  variant={item.source === 'OFFICIAL' ? 'default' : 'secondary'}
                >
                  {item.source === 'OFFICIAL' ? (
                    <Flag className="mr-1 h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Mic className="mr-1 h-3 w-3" aria-hidden="true" />
                  )}
                  {item.source === 'OFFICIAL'
                    ? t('officialBadge')
                    : t('mediaBadge')}
                </Badge>
                <span className="font-semibold text-foreground">
                  {item.authorOrTeam}
                </span>
                <span className="ml-auto text-muted-foreground">
                  {format.dateTime(new Date(item.occurredAt), {
                    timeStyle: 'short',
                  })}
                </span>
              </div>
              <p className="mt-2 text-sm font-medium text-foreground">
                {item.label}
              </p>
              {item.photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.photoUrl}
                  alt={item.label}
                  className="mt-2.5 max-h-64 w-auto rounded-xl border border-border object-cover"
                />
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
