'use client';

import type { AppLocale } from '@street-fut/shared';
import { AlertCircle, CheckCircle2, CloudOff, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useRefereeMatch } from '@/hooks/use-referee-match';
import { Link } from '@/i18n/navigation';
import type { MatchDetail } from '@/lib/referee-optimistic';
import { MatchAbsencesFooter } from './match-absences-footer';
import { MatchLifecycleBar } from './match-lifecycle-bar';
import { MatchPdfPanel } from './match-pdf-panel';
import { MatchTimeline } from './match-timeline';
import { QuickEventPad } from './quick-event-pad';
import { ScoreboardHeader } from './scoreboard-header';
import { SignaturePad } from './signature-pad';

interface RefereeMatchConsoleProps {
  matchId: string;
  locale: AppLocale;
  initialMatch: MatchDetail | null;
}

export function RefereeMatchConsole({
  matchId,
  locale,
  initialMatch,
}: RefereeMatchConsoleProps) {
  const t = useTranslations('referee');
  const commonT = useTranslations('common');

  const state = useRefereeMatch(matchId, locale, initialMatch);

  if (state.isLoading && !state.match) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>{t('heading')}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {t('loading')}
        </CardContent>
      </Card>
    );
  }

  if (state.isError || !state.match) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>{t('heading')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p role="alert" className="text-destructive">
            {t('loadError')}
          </p>
          <p>{t('authHint')}</p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/auth/login"
              className="inline-flex min-h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              {commonT('actions.signIn')}
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-10 items-center rounded-md border border-border px-4 text-sm font-medium text-foreground"
            >
              {commonT('actions.backHome')}
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-lg font-bold tracking-tight text-foreground">
          {t('heading')}
        </h1>
        <span className="font-mono text-xs text-muted-foreground">
          {t('matchLabel', { id: matchId.slice(0, 8) })}
        </span>
      </div>

      {state.feedback && (
        <div
          role={state.feedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs ${
            state.feedback.kind === 'error'
              ? 'border-destructive/50 bg-destructive/10 text-destructive'
              : state.feedback.kind === 'offline_saved'
                ? 'border-amber-500/40 bg-amber-500/10 text-foreground'
                : 'border-primary/40 bg-primary/10 text-foreground'
          }`}
        >
          <div className="flex items-start gap-2">
            {state.feedback.kind === 'error' ? (
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            ) : state.feedback.kind === 'offline_saved' ? (
              <CloudOff
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
            )}
            <p>
              {state.feedback.kind === 'error'
                ? t('errors.actionFailed', {
                    detail: state.feedback.detail ?? '',
                  })
                : state.feedback.kind === 'offline_saved'
                  ? t('network.offlineSavedNotice')
                  : t('network.syncedNotice', {
                      count: state.feedback.count ?? 1,
                    })}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={state.clearFeedback}
            aria-label={t('errors.dismiss')}
            className="h-6 w-6 shrink-0 p-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}

      <ScoreboardHeader
        match={state.match}
        isOnline={state.isOnline}
        sseState={state.sseState}
        pendingCount={state.pendingCount}
        conflictCount={state.conflictCount}
        isSyncing={state.isSyncing}
        onSyncNow={() => void state.syncPendingQueue()}
      />

      <QuickEventPad
        match={state.match}
        isSubmitting={state.isRecordingEvent}
        onRecordEvent={state.recordEvent}
      />

      <MatchLifecycleBar
        match={state.match}
        isStarting={state.isStartingMatch}
        isFinishing={state.isFinishingMatch}
        onStartMatch={state.startMatch}
        onFinishMatch={state.finishMatch}
      />

      <MatchTimeline
        match={state.match}
        pendingClientEventIds={state.pendingClientEventIds}
        onVoidEvent={state.voidEvent}
      />

      <MatchAbsencesFooter
        matchId={matchId}
        locale={locale}
        homeTeamName={state.match.homeTeam?.name ?? t('tbdTeam')}
        awayTeamName={state.match.awayTeam?.name ?? t('tbdTeam')}
        isOnline={state.isOnline}
      />

      <SignaturePad
        matchId={matchId}
        locale={locale}
        matchStatus={state.match.status}
        defaultRefereeName={state.match.refereeName}
        homeTeamName={state.match.homeTeam?.name ?? t('tbdTeam')}
        awayTeamName={state.match.awayTeam?.name ?? t('tbdTeam')}
        isOnline={state.isOnline}
      />

      <MatchPdfPanel
        locale={locale}
        isOnline={state.isOnline}
        documents={state.documents}
        isGenerating={state.isGeneratingPdf}
        onGenerate={state.generateMatchSheetPdf}
      />
    </div>
  );
}
