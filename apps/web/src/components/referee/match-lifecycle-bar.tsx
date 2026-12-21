'use client';

import type { FinishMatchInput } from '@street-fut/shared';
import { Flag, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import type { MatchDetail } from '@/lib/referee-optimistic';
import { playSoundEffect } from '@/lib/sound-engine';

interface MatchLifecycleBarProps {
  match: MatchDetail;
  isStarting: boolean;
  isFinishing: boolean;
  onStartMatch: () => void;
  onFinishMatch: (payload: FinishMatchInput) => void;
}

export function MatchLifecycleBar({
  match,
  isStarting,
  isFinishing,
  onStartMatch,
  onFinishMatch,
}: MatchLifecycleBarProps) {
  const t = useTranslations('referee');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const winnerSelectId = useId();

  const [winnerTeamId, setWinnerTeamId] = useState<string>('');
  const [validationError, setValidationError] = useState<boolean>(false);

  const isNoDrawSport = match.rulesConfig?.allowDraw === false;
  const needsTieBreakWinner =
    (match.tournamentFormat === 'KNOCKOUT' || isNoDrawSport) &&
    match.homeScore === match.awayScore;

  if (match.status === 'SCHEDULED') {
    return (
      <section className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <Button
          type="button"
          onClick={() => {
            playSoundEffect('whistleStart');
            onStartMatch();
          }}
          disabled={isStarting || !match.homeTeamId || !match.awayTeamId}
          className="min-h-12 w-full text-base font-bold"
        >
          <Play className="mr-2 h-5 w-5" aria-hidden="true" />
          {isStarting ? t('lifecycle.starting') : t('lifecycle.startMatch')}
        </Button>
      </section>
    );
  }

  if (match.status !== 'LIVE') {
    return null;
  }

  const openConfirmDialog = () => {
    setWinnerTeamId('');
    setValidationError(false);
    playSoundEffect('tapConfirm');
    dialogRef.current?.showModal();
  };

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const choice = dialog.returnValue;
    dialog.returnValue = '';

    if (choice === 'confirm') {
      if (needsTieBreakWinner && !winnerTeamId) {
        return;
      }
      playSoundEffect('whistleFullTime');
      onFinishMatch(winnerTeamId ? { winnerTeamId } : {});
    }
  };

  const handleConfirmClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (needsTieBreakWinner && !winnerTeamId) {
      event.preventDefault();
      setValidationError(true);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-xs">
      <Button
        type="button"
        variant="destructive"
        onClick={openConfirmDialog}
        disabled={isFinishing}
        className="min-h-12 w-full text-base font-bold"
      >
        <Flag className="mr-2 h-5 w-5" aria-hidden="true" />
        {isFinishing ? t('lifecycle.finishing') : t('lifecycle.finishMatch')}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={handleDialogClose}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl"
      >
        <h1 id={titleId} className="text-lg font-bold text-foreground">
          {t('lifecycle.confirmTitle')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('lifecycle.confirmDescription', {
            homeScore: match.homeScore,
            awayScore: match.awayScore,
          })}
        </p>

        {needsTieBreakWinner && (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor={winnerSelectId}>
              {match.tournamentFormat === 'KNOCKOUT'
                ? t('lifecycle.knockoutWinnerLabel')
                : t('lifecycle.noDrawWinnerLabel')}
            </Label>
            <select
              id={winnerSelectId}
              value={winnerTeamId}
              onChange={(e) => {
                setWinnerTeamId(e.target.value);
                setValidationError(false);
              }}
              aria-invalid={validationError}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">
                {t('lifecycle.knockoutWinnerPlaceholder')}
              </option>
              {match.homeTeam && (
                <option value={match.homeTeam.id}>{match.homeTeam.name}</option>
              )}
              {match.awayTeam && (
                <option value={match.awayTeam.id}>{match.awayTeam.name}</option>
              )}
            </select>
            {validationError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {t('lifecycle.knockoutWinnerRequired')}
              </p>
            )}
          </div>
        )}

        <form
          method="dialog"
          className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
        >
          <Button
            type="submit"
            value="cancel"
            variant="outline"
            autoFocus
            className="min-h-11"
          >
            {t('lifecycle.confirmCancel')}
          </Button>
          <Button
            type="submit"
            value="confirm"
            variant="destructive"
            onClick={handleConfirmClick}
            className="min-h-11"
          >
            {t('lifecycle.confirmSubmit')}
          </Button>
        </form>
      </dialog>
    </section>
  );
}
