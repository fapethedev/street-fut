'use client';

import { Clock, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { MatchDetail } from '@/lib/referee-optimistic';

interface MatchTimelineProps {
  match: MatchDetail;
  pendingClientEventIds: Set<string>;
  onVoidEvent: (eventId: string) => void;
}

export function MatchTimeline({
  match,
  pendingClientEventIds,
  onVoidEvent,
}: MatchTimelineProps) {
  const t = useTranslations('referee');
  const format = useFormatter();

  const teamNameById = new Map<string, string>();
  if (match.homeTeam) teamNameById.set(match.homeTeam.id, match.homeTeam.name);
  if (match.awayTeam) teamNameById.set(match.awayTeam.id, match.awayTeam.name);

  const playerNameById = new Map<string, string>();
  for (const p of [
    ...(match.homeTeam?.players ?? []),
    ...(match.awayTeam?.players ?? []),
  ]) {
    playerNameById.set(
      p.id,
      p.jerseyNumber !== null
        ? `#${p.jerseyNumber} ${p.displayName}`
        : p.displayName,
    );
  }

  const orderedEvents = [...match.events].reverse();

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <h2 className="mb-3 text-sm font-semibold text-foreground">
        {t('timeline.title')}
      </h2>

      {orderedEvents.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {t('timeline.empty')}
        </p>
      ) : (
        <ol className="divide-y divide-border">
          {orderedEvents.map((event) => {
            const isPending =
              event.id.startsWith('optimistic:') ||
              pendingClientEventIds.has(event.clientEventId);
            const eventLabel = t(`events.${event.type}`);
            const teamName = event.teamId
              ? (teamNameById.get(event.teamId) ?? '')
              : '';
            const playerName = event.playerId
              ? (playerNameById.get(event.playerId) ?? '')
              : '';
            const assistName = event.assistPlayerId
              ? (playerNameById.get(event.assistPlayerId) ?? '')
              : '';

            return (
              <li
                key={event.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="inline-flex min-w-10 shrink-0 items-center justify-center rounded-md bg-muted px-2 py-1 font-mono text-xs font-bold text-foreground">
                    {event.minute !== null ? `${event.minute}'` : '--'}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-foreground">
                        {eventLabel}
                      </span>
                      {teamName && (
                        <span className="truncate text-xs text-muted-foreground">
                          · {teamName}
                        </span>
                      )}
                      {isPending && (
                        <Badge variant="outline">
                          <Clock
                            className="mr-1 h-3 w-3"
                            aria-hidden="true"
                          />
                          {t('timeline.pendingBadge')}
                        </Badge>
                      )}
                    </div>

                    {(playerName || assistName) && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {playerName}
                        {playerName && assistName ? ' · ' : ''}
                        {assistName
                          ? t('timeline.assistPrefix', { name: assistName })
                          : ''}
                      </p>
                    )}

                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {format.dateTime(new Date(event.occurredAt), {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </p>
                  </div>
                </div>

                {match.status === 'LIVE' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onVoidEvent(event.id)}
                    aria-label={t('timeline.voidAriaLabel', {
                      event: eventLabel,
                    })}
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only sm:not-sr-only sm:ml-1">
                      {t('timeline.voidAction')}
                    </span>
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
