'use client';

import { Radio, Trophy, Users, Calendar } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { AppLocale } from '@street-fut/shared';
import { useEffect, useMemo, useState } from 'react';
import { SportFieldBackdrop } from '@/components/brand/sport-field-backdrop';
import { StreetFutLogo } from '@/components/brand/street-fut-logo';
import { BrandThemeProvider } from '@/components/branding/brand-theme-provider';
import { Badge } from '@/components/ui/badge';
import { TeamCrest } from '@/components/ui/team-crest';
import { Link, useRouter } from '@/i18n/navigation';
import type { PublicTournamentPortalBundle } from '@/lib/public-tournaments-cache';
import { playSoundEffect } from '@/lib/sound-engine';
import { EloTable } from './elo-table';
import { InteractiveBracket } from './interactive-bracket';
import { LivePlayByPlayFeed } from './live-play-by-play-feed';
import { MatchesScheduleTable } from './matches-schedule-table';
import { PickemMvpPanel } from './pickem-mvp-panel';
import { PublicTicketingCard } from './public-ticketing-card';
import { PushSubscribeButton } from './push-subscribe-button';
import { SponsorsStrip } from './sponsors-strip';
import { StandingsTable } from './standings-table';
import { TopScorersTable } from './top-scorers-table';

type PortalTab =
  | 'standings'
  | 'schedule'
  | 'bracket'
  | 'scorers'
  | 'elo'
  | 'live'
  | 'pickem';

interface TournamentPortalViewProps {
  bundle: PublicTournamentPortalBundle;
}

export function TournamentPortalView({ bundle }: TournamentPortalViewProps) {
  const t = useTranslations('tournaments');
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const {
    tournament,
    branding,
    sponsors,
    standings,
    topScorers,
    elo,
    bracket,
    teams,
    matches,
  } = bundle;

  const defaultTab: PortalTab =
    tournament.format === 'KNOCKOUT' ? 'bracket' : 'standings';
  const [activeTab, setActiveTab] = useState<PortalTab>(defaultTab);
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveFlashCount, setLiveFlashCount] = useState(0);

  const teamsById = useMemo(
    () => new Map(teams.map((team) => [team.id, team])),
    [teams],
  );

  // Featured ticker matches: prioritize LIVE, then FINISHED (latest), then SCHEDULED
  const tickerMatches = useMemo(() => {
    const rank = (status: string) =>
      status === 'LIVE' ? 0 : status === 'FINISHED' ? 1 : 2;
    return [...matches]
      .sort((a, b) => rank(a.status) - rank(b.status) || a.round - b.round)
      .slice(0, 6);
  }, [matches]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      return;
    }

    const source = new EventSource(
      `/api/realtime/tournaments/${tournament.id}`,
    );

    const handleConnected = () => setLiveConnected(true);
    const handleStarted = () => {
      setLiveConnected(true);
      playSoundEffect('whistleStart');
      router.refresh();
    };
    const handleEventRecorded = () => {
      setLiveConnected(true);
      setLiveFlashCount((c) => c + 1);
      playSoundEffect('goalHorn');
      router.refresh();
    };
    const handleFinished = () => {
      setLiveConnected(true);
      playSoundEffect('whistleFullTime');
      router.refresh();
    };
    const handleRefresh = () => {
      setLiveConnected(true);
      router.refresh();
    };

    source.addEventListener('connected', handleConnected);
    source.addEventListener('match.started', handleStarted);
    source.addEventListener('match.event_recorded', handleEventRecorded);
    source.addEventListener('match.event_voided', handleRefresh);
    source.addEventListener('match.finished', handleFinished);
    source.addEventListener('match.corrected', handleRefresh);
    source.addEventListener('match.commentary_posted', handleRefresh);
    source.addEventListener('match.commentary_deleted', handleRefresh);
    source.onerror = () => setLiveConnected(false);

    return () => {
      source.close();
    };
  }, [router, tournament.id]);

  const tabs: PortalTab[] =
    tournament.format === 'KNOCKOUT'
      ? ['bracket', 'schedule', 'live', 'pickem', 'standings', 'scorers', 'elo']
      : ['standings', 'schedule', 'live', 'pickem', 'scorers', 'elo', 'bracket'];

  const rules = tournament.rulesConfig;

  return (
    <BrandThemeProvider branding={branding}>
      <div className="space-y-6">
        <header className="relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <SportFieldBackdrop
            sportCategory={tournament.sportCategory}
            className="absolute inset-0 h-full w-full text-primary"
          />

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">
                  {t(`formats.${tournament.format}`)}
                </Badge>
                <Badge variant="secondary">
                  {t(`statuses.${tournament.status}`)}
                </Badge>
                <Badge variant="outline">
                  {t(`sports.variants.${tournament.sportVariant}`)}
                </Badge>
                {liveConnected && (
                  <Badge
                    variant="outline"
                    className="border-primary/40 bg-primary/10 text-foreground"
                  >
                    <span
                      className="animate-live-dot mr-1.5 inline-block h-2 w-2 rounded-full bg-[var(--signal)]"
                      aria-hidden="true"
                    />
                    <Radio className="mr-1 h-3 w-3" aria-hidden="true" />
                    {t('liveConnected')}
                  </Badge>
                )}
              </div>

              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                {tournament.name}
              </h1>

              {tournament.description && (
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                  {tournament.description}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-3 self-start rounded-xl border border-border/80 bg-background/85 p-2.5 backdrop-blur-xs">
              {branding?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={branding.logoUrl}
                  alt={tournament.name}
                  className="h-12 w-12 rounded-lg object-contain"
                />
              ) : (
                <StreetFutLogo variant="badge" size={52} />
              )}
            </div>
          </div>

          <div className="relative mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/80 pt-4 text-xs font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {t('teamsCount', { count: tournament.teamsCount })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              {t('matchesCount', { count: tournament.matchesCount })}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {t('pointsRule', {
                win: tournament.pointsWin,
                draw: tournament.pointsDraw,
                loss: tournament.pointsLoss,
              })}
            </span>
            {rules?.scoringMode === 'SETS' &&
            rules.setsToWin &&
            rules.targetScore ? (
              <span className="font-score rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                {t('setsRule', {
                  sets: rules.setsToWin,
                  target: rules.targetScore,
                })}
              </span>
            ) : rules?.periodDurationMinutes ? (
              <span className="font-score rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                {t('periodsRule', {
                  count: rules.periodsCount,
                  minutes: rules.periodDurationMinutes,
                })}
              </span>
            ) : null}
            <div className="ml-auto">
              <PushSubscribeButton
                locale={locale}
                tournamentId={tournament.id}
              />
            </div>
          </div>
        </header>

        {tickerMatches.length > 0 && (
          <section
            aria-label={t('liveTickerHeading')}
            className="space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t('liveTickerHeading')}
              </h2>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-1">
              {tickerMatches.map((match) => {
                const homeTeam = match.homeTeamId
                  ? teamsById.get(match.homeTeamId)
                  : undefined;
                const awayTeam = match.awayTeamId
                  ? teamsById.get(match.awayTeamId)
                  : undefined;
                const isLive = match.status === 'LIVE';

                return (
                  <Link
                    key={`${match.id}-${isLive ? liveFlashCount : 0}`}
                    href={`/referee/match/${match.id}`}
                    className={`group flex min-w-[230px] shrink-0 flex-col gap-2 rounded-xl border p-3 transition-colors ${
                      isLive
                        ? 'border-[var(--signal)]/50 bg-card shadow-xs'
                        : 'border-border bg-card/80 hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-muted-foreground">
                        {t('schedule.roundLabel', {
                          round: match.round,
                          leg: match.leg,
                        })}
                      </span>
                      {isLive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--signal)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--signal-foreground)]">
                          <span
                            className="animate-live-dot h-1.5 w-1.5 rounded-full bg-current"
                            aria-hidden="true"
                          />
                          {t('matchStatuses.LIVE')}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t(`matchStatuses.${match.status}`)}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
                          <TeamCrest
                            name={homeTeam?.name ?? t('tbdTeam')}
                            shortName={homeTeam?.shortName}
                            size="sm"
                          />
                          <span className="truncate">
                            {homeTeam?.name ?? t('tbdTeam')}
                          </span>
                        </span>
                        <span
                          className={`font-score text-sm font-extrabold text-foreground ${
                            isLive && liveFlashCount > 0
                              ? 'animate-score-pop'
                              : ''
                          }`}
                        >
                          {match.homeScore}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
                          <TeamCrest
                            name={awayTeam?.name ?? t('tbdTeam')}
                            shortName={awayTeam?.shortName}
                            size="sm"
                          />
                          <span className="truncate">
                            {awayTeam?.name ?? t('tbdTeam')}
                          </span>
                        </span>
                        <span
                          className={`font-score text-sm font-extrabold text-foreground ${
                            isLive && liveFlashCount > 0
                              ? 'animate-score-pop'
                              : ''
                          }`}
                        >
                          {match.awayScore}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <div
          role="tablist"
          aria-label={t('tabs.label')}
          className="flex flex-wrap gap-2 border-b border-border pb-3"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                id={`tab-${tab}`}
                aria-selected={selected}
                aria-controls={`panel-${tab}`}
                onClick={() => {
                  setActiveTab(tab);
                  playSoundEffect('tapConfirm');
                }}
                className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'border border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'
                }`}
              >
                {t(`tabs.${tab}`)}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
        >
          {activeTab === 'standings' && (
            <StandingsTable
              tournamentSlug={tournament.slug}
              rows={standings.standings}
            />
          )}
          {activeTab === 'schedule' && (
            <MatchesScheduleTable
              tournamentSlug={tournament.slug}
              matches={matches}
              teams={teams}
            />
          )}
          {activeTab === 'bracket' && (
            <InteractiveBracket
              tournamentSlug={tournament.slug}
              bracket={bracket}
            />
          )}
          {activeTab === 'scorers' && (
            <TopScorersTable
              tournamentSlug={tournament.slug}
              rows={topScorers.scorers}
            />
          )}
          {activeTab === 'elo' && (
            <EloTable tournamentSlug={tournament.slug} rows={elo.rankings} />
          )}
          {activeTab === 'live' && (
            <LivePlayByPlayFeed
              locale={locale}
              matches={matches}
              teams={teams}
            />
          )}
          {activeTab === 'pickem' && (
            <PickemMvpPanel
              locale={locale}
              tournamentId={tournament.id}
              matches={matches}
              teams={teams}
            />
          )}
        </div>

        <PublicTicketingCard locale={locale} tournamentId={tournament.id} />

        <SponsorsStrip sponsors={sponsors} />
      </div>
    </BrandThemeProvider>
  );
}
