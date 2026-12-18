'use client';

import { Radio, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { SseConnectionState } from '@/hooks/use-referee-match';
import { computeElapsedMinutes, type MatchDetail } from '@/lib/referee-optimistic';

interface ScoreboardHeaderProps {
  match: MatchDetail;
  isOnline: boolean;
  sseState: SseConnectionState;
  pendingCount: number;
  conflictCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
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
  const homeName = match.homeTeam?.name ?? t('tbdTeam');
  const awayName = match.awayTeam?.name ?? t('tbdTeam');

  const statusVariant =
    match.status === 'LIVE'
      ? 'default'
      : match.status === 'DISPUTED'
        ? 'destructive'
        : 'secondary';

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">
            {match.tournamentName}
          </p>
          <p>{t('roundLeg', { round: match.round, leg: match.leg })}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <Badge variant={statusVariant}>{t(`status.${match.status}`)}</Badge>
          {match.status === 'LIVE' && match.startedAt && (
            <Badge variant="outline">
              {t('elapsedMinute', {
                minute: computeElapsedMinutes(match.startedAt),
              })}
            </Badge>
          )}
        </div>
      </div>

      <div
        aria-live="polite"
        aria-atomic="true"
        className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg bg-muted/50 px-3 py-4"
      >
        <div className="min-w-0 text-left">
          <p className="truncate text-base font-bold text-foreground sm:text-lg">
            {homeName}
          </p>
          {match.homeTeam?.shortName && (
            <p className="text-xs text-muted-foreground">
              {match.homeTeam.shortName}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-md bg-background px-3 py-1.5 font-mono text-2xl font-extrabold tracking-tight text-foreground shadow-2xs sm:text-3xl">
          <span>{match.homeScore}</span>
          <span className="text-muted-foreground">-</span>
          <span>{match.awayScore}</span>
        </div>

        <div className="min-w-0 text-right">
          <p className="truncate text-base font-bold text-foreground sm:text-lg">
            {awayName}
          </p>
          {match.awayTeam?.shortName && (
            <p className="text-xs text-muted-foreground">
              {match.awayTeam.shortName}
            </p>
          )}
        </div>
      </div>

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
