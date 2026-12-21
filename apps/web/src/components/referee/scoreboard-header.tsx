'use client';

import { Radio, RefreshCw, Smartphone, Wifi, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TeamCrest } from '@/components/ui/team-crest';
import type { SseConnectionState } from '@/hooks/use-referee-match';
import type { MatchDetail } from '@/lib/referee-optimistic';

interface ScoreboardHeaderProps {
  match: MatchDetail;
  isOnline: boolean;
  sseState: SseConnectionState;
  pendingCount: number;
  conflictCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
}

function formatClock(startedAt: string | null, nowMs: number): string {
  if (!startedAt) return '00:00';
  const startMs = new Date(startedAt).getTime();
  if (Number.isNaN(startMs)) return '00:00';
  const totalSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ScoreboardHeader({
  match,
  isOnline,
  sseState,
  pendingCount,
  conflictCount,
  isSyncing,
  onSyncNow,
}: ScoreboardHeaderProps) {
  const t = useTranslations('referee');
  const tTournaments = useTranslations('tournaments');
  const homeName = match.homeTeam?.name ?? t('tbdTeam');
  const awayName = match.awayTeam?.name ?? t('tbdTeam');

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const isLive = match.status === 'LIVE';

  // Live 1-second match clock while LIVE
  useEffect(() => {
    if (!isLive || !match.startedAt) {
      return;
    }
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLive, match.startedAt]);

  // Keep referee smartphone screen awake during LIVE officiating
  useEffect(() => {
    if (!isLive) {
      return;
    }
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
      };
    };
    if (!nav.wakeLock) {
      return;
    }

    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const lock = await nav.wakeLock?.request('screen');
        if (!lock) return;
        if (cancelled) {
          void lock.release();
          return;
        }
        sentinel = lock;
        setWakeLockActive(true);
      } catch {
        setWakeLockActive(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel) {
        void sentinel.release().catch(() => undefined);
      }
      setWakeLockActive(false);
    };
  }, [isLive]);

  const statusVariant = isLive
    ? 'default'
    : match.status === 'DISPUTED'
      ? 'destructive'
      : 'secondary';

  const isSetSport = match.rulesConfig?.scoringMode === 'SETS';
  const showPeriodPills =
    (match.periodScores?.length ?? 0) > 1 ||
    (isSetSport && (match.periodScores?.length ?? 0) > 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="min-w-0">
          <p className="truncate font-bold text-foreground">
            {match.tournamentName}
          </p>
          <p className="flex flex-wrap items-center gap-1.5">
            <span>{t('roundLeg', { round: match.round, leg: match.leg })}</span>
            <span>·</span>
            <span>{tTournaments(`sports.variants.${match.sportVariant}`)}</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {isLive ? (
            <Badge className="bg-[var(--signal)] text-[var(--signal-foreground)] hover:bg-[var(--signal)]">
              <span
                className="animate-live-dot mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current"
                aria-hidden="true"
              />
              {t(`status.${match.status}`)}
            </Badge>
          ) : (
            <Badge variant={statusVariant}>{t(`status.${match.status}`)}</Badge>
          )}
          {isLive && match.startedAt && (
            <Badge variant="outline" className="font-score font-bold">
              {formatClock(match.startedAt, nowMs)}
            </Badge>
          )}
        </div>
      </div>

      <div
        aria-live="polite"
        aria-atomic="true"
        className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl border border-border/70 bg-muted/40 px-3 py-4"
      >
        <div className="flex min-w-0 items-center gap-2 text-left">
          <TeamCrest
            name={homeName}
            shortName={match.homeTeam?.shortName}
            size="md"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-foreground sm:text-base">
              {homeName}
            </p>
            {match.homeTeam?.shortName && (
              <p className="text-[11px] font-medium text-muted-foreground">
                {match.homeTeam.shortName}
              </p>
            )}
          </div>
        </div>

        <div
          key={`${match.homeScore}-${match.awayScore}`}
          className="animate-score-pop font-score flex items-center gap-2 rounded-xl border border-border bg-background px-3.5 py-2 text-2xl font-extrabold tracking-tight text-foreground shadow-2xs sm:text-3xl"
        >
          <span>{match.homeScore}</span>
          <span className="text-muted-foreground">-</span>
          <span>{match.awayScore}</span>
        </div>

        <div className="flex min-w-0 flex-row-reverse items-center gap-2 text-right">
          <TeamCrest
            name={awayName}
            shortName={match.awayTeam?.shortName}
            size="md"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-foreground sm:text-base">
              {awayName}
            </p>
            {match.awayTeam?.shortName && (
              <p className="text-[11px] font-medium text-muted-foreground">
                {match.awayTeam.shortName}
              </p>
            )}
          </div>
        </div>
      </div>

      {showPeriodPills && match.periodScores && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {match.periodScores.map((p) => (
            <span
              key={p.period}
              className={`font-score inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                p.completed
                  ? 'border-border bg-muted text-muted-foreground'
                  : 'border-primary/50 bg-primary/10 text-foreground'
              }`}
            >
              <span>
                {isSetSport
                  ? t('pad.setShort', { period: p.period })
                  : t('pad.periodShort', { period: p.period })}
              </span>
              <span>
                {p.home}-{p.away}
              </span>
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isOnline ? 'outline' : 'destructive'}>
            {isOnline ? (
              <Wifi className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isOnline ? t('network.online') : t('network.offline')}
          </Badge>

          <Badge variant="secondary">
            <Radio className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            {sseState === 'connected'
              ? t('network.sseConnected')
              : sseState === 'reconnecting'
                ? t('network.sseReconnecting')
                : t('network.sseOffline')}
          </Badge>

          {isLive && wakeLockActive && (
            <Badge variant="outline">
              <Smartphone className="mr-1 h-3 w-3 text-primary" aria-hidden="true" />
              {t('pad.wakeLockActive')}
            </Badge>
          )}

          {pendingCount > 0 && (
            <Badge variant="outline">
              {t('network.pendingCount', { count: pendingCount })}
            </Badge>
          )}

          {conflictCount > 0 && (
            <Badge variant="destructive">
              {t('network.conflictCount', { count: conflictCount })}
            </Badge>
          )}
        </div>

        {pendingCount > 0 && isOnline && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSyncNow}
            disabled={isSyncing}
          >
            <RefreshCw
              className={`mr-1.5 h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isSyncing ? t('network.syncing') : t('network.syncNow')}
          </Button>
        )}
      </div>
    </section>
  );
}
