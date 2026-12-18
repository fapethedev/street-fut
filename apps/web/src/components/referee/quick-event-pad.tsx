'use client';

import type { CreateMatchEventInput, MatchEventType } from '@street-fut/shared';
import { Check, ChevronLeft, Goal, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { computeElapsedMinutes, type MatchDetail } from '@/lib/referee-optimistic';

const QUICK_EVENT_TYPES: ReadonlyArray<{
  type: MatchEventType;
  tone: 'primary' | 'secondary' | 'warning' | 'danger';
}> = [
  { type: 'GOAL', tone: 'primary' },
  { type: 'PENALTY_SCORED', tone: 'secondary' },
  { type: 'OWN_GOAL', tone: 'secondary' },
  { type: 'YELLOW_CARD', tone: 'warning' },
  { type: 'RED_CARD', tone: 'danger' },
];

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
  const [pendingType, setPendingType] = useState<MatchEventType | null>(null);
  const [minute, setMinute] = useState<string>('1');
  const [playerId, setPlayerId] = useState<string>('');
  const [assistPlayerId, setAssistPlayerId] = useState<string>('');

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

  const handleSelectEvent = (type: MatchEventType) => {
    setPendingType(type);
    setMinute(String(computeElapsedMinutes(match.startedAt)));
    setPlayerId('');
    setAssistPlayerId('');
  };

  const handleConfirm = () => {
    if (!pendingType || !activeTeamId) {
      return;
    }

    const parsedMinute = Number.parseInt(minute, 10);
    const clientEventId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-0000-4000-8000-000000000000`;

    onRecordEvent({
      clientEventId,
      type: pendingType,
      teamId: activeTeamId,
      playerId: playerId || undefined,
      assistPlayerId:
        pendingType === 'GOAL' && assistPlayerId ? assistPlayerId : undefined,
      minute:
        Number.isFinite(parsedMinute) && parsedMinute >= 0
          ? parsedMinute
          : undefined,
      occurredAt: new Date().toISOString(),
    });

    setPendingType(null);
    setPlayerId('');
    setAssistPlayerId('');
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          {t('pad.title')}
        </h2>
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
          }}
          className={`min-h-12 rounded-lg border px-3 py-2 text-left transition-colors ${
            selectedSide === 'HOME'
              ? 'border-primary bg-primary/10 text-foreground ring-2 ring-primary/30'
              : 'border-border bg-background text-muted-foreground hover:bg-muted/50'
          }`}
        >
          <span className="block text-[11px] uppercase tracking-wide opacity-75">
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
          }}
          className={`min-h-12 rounded-lg border px-3 py-2 text-left transition-colors ${
            selectedSide === 'AWAY'
              ? 'border-primary bg-primary/10 text-foreground ring-2 ring-primary/30'
              : 'border-border bg-background text-muted-foreground hover:bg-muted/50'
          }`}
        >
          <span className="block text-[11px] uppercase tracking-wide opacity-75">
            {t('pad.awayTeam')}
          </span>
          <span className="block truncate text-sm font-bold text-foreground">
            {match.awayTeam?.name ?? t('tbdTeam')}
          </span>
        </button>
      </div>

      {/* Step 1: Quick event buttons OR Step 2: Confirm details */}
      {!pendingType ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {QUICK_EVENT_TYPES.map((item) => {
            const isPrimaryGoal = item.tone === 'primary';
            const toneClasses =
              item.tone === 'primary'
                ? 'col-span-2 sm:col-span-1 bg-primary text-primary-foreground hover:bg-primary/90'
                : item.tone === 'warning'
                  ? 'border border-amber-400/60 bg-amber-100/80 text-amber-950 hover:bg-amber-200/80 dark:bg-amber-950/60 dark:text-amber-100'
                  : item.tone === 'danger'
                    ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                    : 'border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80';

            return (
              <button
                key={item.type}
                type="button"
                disabled={isSubmitting || !activeTeamId}
                onClick={() => handleSelectEvent(item.type)}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${toneClasses}`}
              >
                {isPrimaryGoal ? (
                  <Goal className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : item.tone === 'warning' || item.tone === 'danger' ? (
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : null}
                <span>{t(`events.${item.type}`)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-3 space-y-3 rounded-lg border border-primary/40 bg-muted/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">
              {t('pad.step2Title', {
                event: t(`events.${pendingType}`),
                team: activeTeam?.name ?? t('tbdTeam'),
              })}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPendingType(null)}
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
              {t('pad.cancelStep')}
            </Button>
          </div>

          {players.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {players.map((p) => {
                const selected = playerId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPlayerId(selected ? '' : p.id)}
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

            {pendingType === 'GOAL' && (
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
            className="min-h-12 w-full text-base font-semibold"
          >
            <Check className="mr-2 h-5 w-5" aria-hidden="true" />
            {t('pad.confirmAction')}
          </Button>
        </div>
      )}
    </section>
  );
}
