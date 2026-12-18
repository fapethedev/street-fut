'use client';

import type { components } from '@street-fut/shared';
import { Trophy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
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
      <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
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
      className="overflow-x-auto pb-2"
      data-testid="tournament-bracket"
    >
      <div className="flex min-w-max gap-6">
        {bracket.rounds.map((roundGroup) => (
          <div key={roundGroup.round} className="w-64 shrink-0 space-y-3">
            <h3 className="rounded-md bg-muted px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-foreground">
              {getRoundTitle(roundGroup.round)}
            </h3>

            <div className="flex flex-col justify-around gap-4">
              {roundGroup.matches.map((match) => {
                const homeWon =
                  Boolean(match.winnerTeamId) &&
                  match.winnerTeamId === match.homeTeam?.id;
                const awayWon =
                  Boolean(match.winnerTeamId) &&
                  match.winnerTeamId === match.awayTeam?.id;

                return (
                  <article
                    key={match.id}
                    className="overflow-hidden rounded-lg border border-border bg-card shadow-2xs"
                  >
                    <div
                      className={`flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-sm ${
                        homeWon ? 'bg-primary/10 font-bold' : ''
                      }`}
                    >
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
                          <span className="text-[11px] text-muted-foreground">
                            {t('bracket.seedBadge', {
                              seed: match.homeTeam.seed,
                            })}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-foreground">
                        {match.homeScore}
                      </span>
                    </div>

                    <div
                      className={`flex items-center justify-between gap-2 px-3 py-2 text-sm ${
                        awayWon ? 'bg-primary/10 font-bold' : ''
                      }`}
                    >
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
                          <span className="text-[11px] text-muted-foreground">
                            {t('bracket.seedBadge', {
                              seed: match.awayTeam.seed,
                            })}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-foreground">
                        {match.awayScore}
                      </span>
                    </div>

                    <div className="flex items-center justify-between border-t border-border bg-muted/40 px-3 py-1.5 text-[11px]">
                      <Badge variant="secondary" className="text-[10px]">
                        {t(`matchStatuses.${match.status}`)}
                      </Badge>
                      <Link
                        href={`/referee/match/${match.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                      >
                        {roundGroup.round === totalRounds && (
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
        ))}
      </div>
    </div>
  );
}
