'use client';

import type { CreateMatchEventInput, MatchEventType } from '@street-fut/shared';
import { Check, ChevronLeft, Flag, Goal, ShieldAlert, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { computeElapsedMinutes, type MatchDetail } from '@/lib/referee-optimistic';
import { playSoundEffect } from '@/lib/sound-engine';

type ButtonTone = 'primary' | 'secondary' | 'warning' | 'danger' | 'neutral';

interface QuickEventConfig {
  type: MatchEventType;
  tone: ButtonTone;
  spanWide?: boolean;
  matchWide?: boolean;
  supportsAssist?: boolean;
}

const SPORT_QUICK_EVENTS: Record<
  MatchDetail['sportCategory'],
  readonly QuickEventConfig[]
> = {
  FOOTBALL: [
    { type: 'GOAL', tone: 'primary', spanWide: true, supportsAssist: true },
    { type: 'PENALTY_SCORED', tone: 'secondary' },
    { type: 'OWN_GOAL', tone: 'secondary' },
    { type: 'YELLOW_CARD', tone: 'warning' },
    { type: 'RED_CARD', tone: 'danger' },
  ],
  BASKETBALL: [
    { type: 'THREE_POINTER_3PT', tone: 'primary', supportsAssist: true },
    { type: 'FIELD_GOAL_2PT', tone: 'primary', supportsAssist: true },
    { type: 'FREE_THROW_1PT', tone: 'primary' },
    { type: 'ASSIST', tone: 'secondary' },
    { type: 'PERSONAL_FOUL', tone: 'warning' },
    { type: 'TECHNICAL_FOUL', tone: 'danger' },
    { type: 'PERIOD_END', tone: 'neutral', matchWide: true },
  ],
  VOLLEYBALL: [
    { type: 'POINT_SCORED', tone: 'primary' },
    { type: 'ACE', tone: 'primary' },
    { type: 'ATTACK_KILL', tone: 'primary' },
    { type: 'BLOCK_POINT', tone: 'secondary' },
    { type: 'SERVICE_ERROR', tone: 'warning' },
    { type: 'SET_END', tone: 'neutral', matchWide: true },
    { type: 'YELLOW_CARD', tone: 'warning' },
    { type: 'RED_CARD', tone: 'danger' },
  ],
  HANDBALL: [
    { type: 'GOAL', tone: 'primary', supportsAssist: true },
    { type: 'DOUBLE_GOAL_2PT', tone: 'primary', supportsAssist: true },
    { type: 'SEVEN_METER_SCORED', tone: 'secondary' },
    { type: 'TWO_MINUTE_SUSPENSION', tone: 'warning' },
    { type: 'YELLOW_CARD', tone: 'warning' },
    { type: 'RED_CARD', tone: 'danger' },
    { type: 'BLUE_CARD', tone: 'danger' },
    { type: 'SET_END', tone: 'neutral', matchWide: true },
  ],
};

const SCORING_SOUND_TYPES = new Set<MatchEventType>([
  'GOAL',
  'PENALTY_SCORED',
  'OWN_GOAL',
  'FREE_THROW_1PT',
  'FIELD_GOAL_2PT',
  'THREE_POINTER_3PT',
  'POINT_SCORED',
  'ACE',
  'BLOCK_POINT',
  'ATTACK_KILL',
  'DOUBLE_GOAL_2PT',
  'SEVEN_METER_SCORED',
]);

const CARD_SOUND_TYPES = new Set<MatchEventType>([
  'YELLOW_CARD',
  'RED_CARD',
  'BLUE_CARD',
  'TWO_MINUTE_SUSPENSION',
  'PERSONAL_FOUL',
  'TECHNICAL_FOUL',
  'UNSPORTSMANLIKE_FOUL',
  'SERVICE_ERROR',
]);

interface QuickEventPadProps {
  match: MatchDetail;
  isSubmitting: boolean;
  onRecordEvent: (input: CreateMatchEventInput) => void;
}

export function QuickEventPad({
  match,
  isSubmitting,
  onRecordEvent,
}: QuickEventPadProps) {
  const t = useTranslations('referee');
  const minuteInputId = useId();
  const playerSelectId = useId();
  const assistSelectId = useId();

  const [selectedSide, setSelectedSide] = useState<'HOME' | 'AWAY'>('HOME');
  const [pendingEvent, setPendingEvent] = useState<QuickEventConfig | null>(
    null,
  );
  const [minute, setMinute] = useState<string>('1');
  const [playerId, setPlayerId] = useState<string>('');
  const [assistPlayerId, setAssistPlayerId] = useState<string>('');

  const availableEvents = useMemo(() => {
    const allowedSet = new Set(match.rulesConfig?.allowedEvents ?? []);
    const presetButtons =
      SPORT_QUICK_EVENTS[match.sportCategory] ?? SPORT_QUICK_EVENTS.FOOTBALL;
    if (allowedSet.size === 0) {
      return presetButtons;
    }
    const filtered = presetButtons.filter((item) => allowedSet.has(item.type));
    return filtered.length > 0 ? filtered : presetButtons;
  }, [match.rulesConfig?.allowedEvents, match.sportCategory]);

  const isLive = match.status === 'LIVE';
  const activeTeam = selectedSide === 'HOME' ? match.homeTeam : match.awayTeam;
  const activeTeamId =
    selectedSide === 'HOME' ? match.homeTeamId : match.awayTeamId;
  const players = activeTeam?.players ?? [];

  if (!isLive) {
    return (
      <section className="rounded-xl border border-dashed border-border bg-card/60 p-4 text-center text-sm text-muted-foreground">
        {match.status === 'SCHEDULED'
          ? t('pad.startRequired')
          : t('pad.matchClosed')}
      </section>
    );
  }

  const handleSelectEvent = (item: QuickEventConfig) => {
    playSoundEffect('tapConfirm');
    setPendingEvent(item);
    setMinute(String(computeElapsedMinutes(match.startedAt)));
    setPlayerId('');
    setAssistPlayerId('');
  };

  const handleConfirm = () => {
    if (!pendingEvent) {
      return;
    }
    if (!pendingEvent.matchWide && !activeTeamId) {
      return;
    }

    const parsedMinute = Number.parseInt(minute, 10);
    const clientEventId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-0000-4000-8000-000000000000`;

    if (
      pendingEvent.type === 'PERIOD_END' ||
      pendingEvent.type === 'SET_END'
    ) {
      playSoundEffect('buzzer');
    } else if (SCORING_SOUND_TYPES.has(pendingEvent.type)) {
      playSoundEffect('goalHorn');
    } else if (CARD_SOUND_TYPES.has(pendingEvent.type)) {
      playSoundEffect('cardAlert');
    } else {
      playSoundEffect('tapConfirm');
    }

    onRecordEvent({
      clientEventId,
      type: pendingEvent.type,
      teamId: pendingEvent.matchWide ? undefined : (activeTeamId ?? undefined),
      playerId: pendingEvent.matchWide ? undefined : playerId || undefined,
      assistPlayerId:
        pendingEvent.supportsAssist && assistPlayerId
          ? assistPlayerId
          : undefined,
      minute:
        Number.isFinite(parsedMinute) && parsedMinute >= 0
          ? parsedMinute
          : undefined,
      occurredAt: new Date().toISOString(),
    });

    setPendingEvent(null);
    setPlayerId('');
    setAssistPlayerId('');
  };

  const canAssist =
    Boolean(pendingEvent?.supportsAssist) &&
    (match.rulesConfig?.allowedEvents?.includes('ASSIST') ?? true);

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-foreground">{t('pad.title')}</h2>
        <span className="text-xs text-muted-foreground">
          {t('pad.step1Hint')}
        </span>
      </div>

      {/* Team selector */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-pressed={selectedSide === 'HOME'}
          onClick={() => {
            setSelectedSide('HOME');
            setPlayerId('');
            setAssistPlayerId('');
            playSoundEffect('tapConfirm');
          }}
          className={`min-h-12 rounded-xl border px-3 py-2 text-left transition-colors ${
            selectedSide === 'HOME'
              ? 'border-primary bg-primary/12 text-foreground ring-2 ring-primary/30'
              : 'border-border bg-background text-muted-foreground hover:bg-muted/50'
          }`}
        >
          <span className="block text-[11px] font-medium uppercase tracking-wide opacity-75">
            {t('pad.homeTeam')}
          </span>
          <span className="block truncate text-sm font-bold text-foreground">
            {match.homeTeam?.name ?? t('tbdTeam')}
          </span>
        </button>

        <button
          type="button"
          aria-pressed={selectedSide === 'AWAY'}
          onClick={() => {
            setSelectedSide('AWAY');
            setPlayerId('');
            setAssistPlayerId('');
            playSoundEffect('tapConfirm');
          }}
          className={`min-h-12 rounded-xl border px-3 py-2 text-left transition-colors ${
            selectedSide === 'AWAY'
              ? 'border-primary bg-primary/12 text-foreground ring-2 ring-primary/30'
              : 'border-border bg-background text-muted-foreground hover:bg-muted/50'
          }`}
        >
          <span className="block text-[11px] font-medium uppercase tracking-wide opacity-75">
            {t('pad.awayTeam')}
          </span>
          <span className="block truncate text-sm font-bold text-foreground">
            {match.awayTeam?.name ?? t('tbdTeam')}
          </span>
        </button>
      </div>

      {/* Step 1: Sport-adapted quick event buttons OR Step 2: Confirm details */}
      {!pendingEvent ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {availableEvents.map((item) => {
            const toneClasses =
              item.tone === 'primary'
                ? `${item.spanWide ? 'col-span-2 sm:col-span-1 ' : ''}bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xs`
                : item.tone === 'warning'
                  ? 'border border-amber-400/60 bg-amber-100/85 text-amber-950 hover:bg-amber-200/80 dark:bg-amber-950/60 dark:text-amber-100'
                  : item.tone === 'danger'
                    ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                    : item.tone === 'neutral'
                      ? 'border border-dashed border-border bg-muted/60 text-foreground hover:bg-muted'
                      : 'border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80';

            return (
              <button
                key={item.type}
                type="button"
                disabled={isSubmitting || (!item.matchWide && !activeTeamId)}
                onClick={() => handleSelectEvent(item)}
                className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-transform active:scale-[0.98] disabled:opacity-50 ${toneClasses}`}
              >
                {item.tone === 'primary' ? (
                  match.sportCategory === 'FOOTBALL' ||
                  match.sportCategory === 'HANDBALL' ? (
                    <Goal className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )
                ) : item.tone === 'warning' || item.tone === 'danger' ? (
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : item.tone === 'neutral' ? (
                  <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : null}
                <span>{t(`events.${item.type}`)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-3 space-y-3 rounded-xl border border-primary/40 bg-muted/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-foreground">
              {t('pad.step2Title', {
                event: t(`events.${pendingEvent.type}`),
                team: pendingEvent.matchWide
                  ? match.tournamentName
                  : (activeTeam?.name ?? t('tbdTeam')),
              })}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPendingEvent(null)}
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
              {t('pad.cancelStep')}
            </Button>
          </div>

          {!pendingEvent.matchWide && players.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {players.map((p) => {
                const selected = playerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPlayerId(selected ? '' : p.id);
                      playSoundEffect('tapConfirm');
                    }}
                    className={`min-h-10 rounded-full border px-3 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-foreground hover:bg-muted'
                    }`}
                  >
                    {p.jerseyNumber !== null ? `#${p.jerseyNumber} ` : ''}
                    {p.displayName}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor={minuteInputId}>{t('pad.minuteLabel')}</Label>
              <Input
                id={minuteInputId}
                type="number"
                min={0}
                max={200}
                inputMode="numeric"
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
                className="min-h-11"
              />
            </div>

            {!pendingEvent.matchWide && (
              <div className="space-y-1">
                <Label htmlFor={playerSelectId}>{t('pad.playerLabel')}</Label>
                <select
                  id={playerSelectId}
                  value={playerId}
                  onChange={(e) => setPlayerId(e.target.value)}
                  className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="">{t('pad.noPlayer')}</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.jerseyNumber !== null ? `#${p.jerseyNumber} ` : ''}
                      {p.displayName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {canAssist && !pendingEvent.matchWide && (
              <div className="space-y-1">
                <Label htmlFor={assistSelectId}>{t('pad.assistLabel')}</Label>
                <select
                  id={assistSelectId}
                  value={assistPlayerId}
                  onChange={(e) => setAssistPlayerId(e.target.value)}
                  className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="">{t('pad.noPlayer')}</option>
                  {players
                    .filter((p) => p.id !== playerId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.jerseyNumber !== null ? `#${p.jerseyNumber} ` : ''}
                        {p.displayName}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          <Button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className="min-h-12 w-full text-base font-bold"
          >
            <Check className="mr-2 h-5 w-5" aria-hidden="true" />
            {t('pad.confirmAction')}
          </Button>
        </div>
      )}
    </section>
  );
}
