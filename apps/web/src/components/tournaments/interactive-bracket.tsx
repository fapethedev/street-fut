'use client';

import type { components } from '@street-fut/shared';
import { Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { Badge } from '@/components/ui/badge';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link } from '@/i18n/navigation';

type BracketData = components['schemas']['TournamentBracketDto'];

interface InteractiveBracketProps {
  tournamentSlug: string;
  bracket: BracketData;
}

export function InteractiveBracket({
  tournamentSlug,
  bracket,
}: InteractiveBracketProps) {
  const t = useTranslations('tournaments');
  const totalRounds = bracket.rounds.length;

  if (totalRounds === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        {t('bracket.empty')}
      </div>
    );
  }

  function getRoundTitle(roundNumber: number): string {
    const fromEnd = totalRounds - roundNumber;
    if (fromEnd === 0) return t('bracket.finalLabel');
    if (fromEnd === 1) return t('bracket.semiFinalLabel');
    if (fromEnd === 2) return t('bracket.quarterFinalLabel');
    return t('bracket.roundLabel', { round: roundNumber });
  }

  return (
    <div
      className="overflow-x-auto pb-3"
      data-testid="tournament-bracket"
    >
      <div className="flex min-w-max items-stretch">
        {bracket.rounds.map((roundGroup, roundIndex) => {
          const nextRound = bracket.rounds[roundIndex + 1];
          const isFinalRound = roundGroup.round === totalRounds;

          return (
            <Fragment key={roundGroup.round}>
              <div className="flex w-68 shrink-0 flex-col">
                <h3 className="mb-3 flex items-center justify-center gap-1.5 rounded-lg border border-border bg-muted/70 px-3 py-2 text-center text-xs font-extrabold uppercase tracking-wider text-foreground">
                  {isFinalRound && (
                    <Trophy
                      className="h-3.5 w-3.5 text-primary"
                      aria-hidden="true"
                    />
                  )}
                  {getRoundTitle(roundGroup.round)}
                </h3>

                <div className="flex flex-1 flex-col justify-around gap-4">
                  {roundGroup.matches.map((match) => {
                    const homeWon =
                      Boolean(match.winnerTeamId) &&
                      match.winnerTeamId === match.homeTeam?.id;
                    const awayWon =
                      Boolean(match.winnerTeamId) &&
                      match.winnerTeamId === match.awayTeam?.id;
                    const isLive = match.status === 'LIVE';

                    return (
                      <article
                        key={match.id}
                        className={`overflow-hidden rounded-xl border bg-card shadow-2xs transition-colors ${
                          isLive
                            ? 'border-[var(--signal)] ring-1 ring-[var(--signal)]/30'
                            : homeWon || awayWon
                              ? 'border-primary/50'
                              : 'border-border'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-2 border-b border-border px-3 py-2.5 text-sm ${
                            homeWon
                              ? 'bg-primary/12 font-bold text-foreground'
                              : ''
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <TeamCrest
                              name={match.homeTeam?.name ?? t('tbdTeam')}
                              shortName={match.homeTeam?.shortName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              {match.homeTeam ? (
                                <Link
                                  href={`/tournaments/${tournamentSlug}/teams/${match.homeTeam.id}`}
                                  className="block truncate text-foreground hover:text-primary hover:underline"
                                >
                                  {match.homeTeam.name}
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">
                                  {t('tbdTeam')}
                                </span>
                              )}
                              {match.homeTeam?.seed && (
                                <span className="block text-[10px] font-medium text-muted-foreground">
                                  {t('bracket.seedBadge', {
                                    seed: match.homeTeam.seed,
                                  })}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`font-score text-base font-extrabold ${
                              homeWon ? 'text-primary' : 'text-foreground'
                            }`}
                          >
                            {match.homeScore}
                          </span>
                        </div>

                        <div
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 text-sm ${
                            awayWon
                              ? 'bg-primary/12 font-bold text-foreground'
                              : ''
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <TeamCrest
                              name={match.awayTeam?.name ?? t('tbdTeam')}
                              shortName={match.awayTeam?.shortName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              {match.awayTeam ? (
                                <Link
                                  href={`/tournaments/${tournamentSlug}/teams/${match.awayTeam.id}`}
                                  className="block truncate text-foreground hover:text-primary hover:underline"
                                >
                                  {match.awayTeam.name}
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">
                                  {t('tbdTeam')}
                                </span>
                              )}
                              {match.awayTeam?.seed && (
                                <span className="block text-[10px] font-medium text-muted-foreground">
                                  {t('bracket.seedBadge', {
                                    seed: match.awayTeam.seed,
                                  })}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`font-score text-base font-extrabold ${
                              awayWon ? 'text-primary' : 'text-foreground'
                            }`}
                          >
                            {match.awayScore}
                          </span>
                        </div>

                        <div className="flex items-center justify-between border-t border-border bg-muted/40 px-3 py-1.5 text-[11px]">
                          {isLive ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--signal)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--signal-foreground)]">
                              <span
                                className="animate-live-dot h-1.5 w-1.5 rounded-full bg-current"
                                aria-hidden="true"
                              />
                              {t('matchStatuses.LIVE')}
                            </span>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              {t(`matchStatuses.${match.status}`)}
                            </Badge>
                          )}
                          <Link
                            href={`/referee/match/${match.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                          >
                            {isFinalRound && (
                              <Trophy className="h-3 w-3" aria-hidden="true" />
                            )}
                            {t('schedule.openReferee')}
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              {nextRound && nextRound.matches.length > 0 && (
                <div
                  aria-hidden="true"
                  className="flex w-10 shrink-0 flex-col pt-11"
                >
                  <svg
                    viewBox="0 0 40 100"
                    preserveAspectRatio="none"
                    className="h-full w-full"
                    fill="none"
                  >
                    {roundGroup.matches.map((match, idx) => {
                      const srcCount = roundGroup.matches.length;
                      const dstCount = nextRound.matches.length;
                      const targetIdx = Math.min(
                        dstCount - 1,
                        match.nextMatchId
                          ? Math.max(
                              0,
                              nextRound.matches.findIndex(
                                (m) => m.id === match.nextMatchId,
                              ),
                            )
                          : Math.floor(idx / 2),
                      );
                      const y1 = ((idx + 0.5) / srcCount) * 100;
                      const y2 = ((targetIdx + 0.5) / dstCount) * 100;
                      const isDecided = Boolean(match.winnerTeamId);
                      return (
                        <path
                          key={match.id}
                          d={`M 0 ${y1} H 20 V ${y2} H 40`}
                          stroke={
                            isDecided
                              ? 'var(--primary)'
                              : 'var(--border)'
                          }
                          strokeWidth={isDecided ? 2 : 1.5}
                          vectorEffect="non-scaling-stroke"
                        />
                      );
                    })}
                  </svg>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
