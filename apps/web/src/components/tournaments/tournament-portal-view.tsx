'use client';

import { Radio } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { useRouter } from '@/i18n/navigation';
import type { PublicTournamentPortalBundle } from '@/lib/public-tournaments-cache';
import { EloTable } from './elo-table';
import { InteractiveBracket } from './interactive-bracket';
import { MatchesScheduleTable } from './matches-schedule-table';
import { StandingsTable } from './standings-table';
import { TopScorersTable } from './top-scorers-table';

type PortalTab = 'standings' | 'schedule' | 'bracket' | 'scorers' | 'elo';

interface TournamentPortalViewProps {
  bundle: PublicTournamentPortalBundle;
}

export function TournamentPortalView({ bundle }: TournamentPortalViewProps) {
  const t = useTranslations('tournaments');
  const router = useRouter();
  const { tournament, standings, topScorers, elo, bracket, teams, matches } =
    bundle;

  const defaultTab: PortalTab =
    tournament.format === 'KNOCKOUT' ? 'bracket' : 'standings';
  const [activeTab, setActiveTab] = useState<PortalTab>(defaultTab);
  const [liveConnected, setLiveConnected] = useState(false);

  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      return;
    }

    const source = new EventSource(
      `/api/realtime/tournaments/${tournament.id}`,
    );

    const handleConnected = () => setLiveConnected(true);
    const handleRefresh = () => {
      setLiveConnected(true);
      router.refresh();
    };

    source.addEventListener('connected', handleConnected);
    source.addEventListener('match.started', handleRefresh);
    source.addEventListener('match.event_recorded', handleRefresh);
    source.addEventListener('match.event_voided', handleRefresh);
    source.addEventListener('match.finished', handleRefresh);
    source.addEventListener('match.corrected', handleRefresh);
    source.onerror = () => setLiveConnected(false);

    return () => {
      source.close();
    };
  }, [router, tournament.id]);

  const tabs: PortalTab[] =
    tournament.format === 'KNOCKOUT'
      ? ['bracket', 'schedule', 'standings', 'scorers', 'elo']
      : ['standings', 'schedule', 'scorers', 'elo', 'bracket'];

  return (
    <div className="space-y-6">
      <header className="rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">{t(`formats.${tournament.format}`)}</Badge>
          <Badge variant="secondary">
            {t(`statuses.${tournament.status}`)}
          </Badge>
          <Badge variant="outline">{tournament.sportOrGame}</Badge>
          {liveConnected && (
            <Badge variant="outline" className="text-emerald-700 dark:text-emerald-400">
              <Radio className="mr-1 h-3 w-3" aria-hidden="true" />
              {t('liveConnected')}
            </Badge>
          )}
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {tournament.name}
        </h1>

        {tournament.description && (
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            {tournament.description}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>{t('teamsCount', { count: tournament.teamsCount })}</span>
          <span>{t('matchesCount', { count: tournament.matchesCount })}</span>
          <span>
            {t('pointsRule', {
              win: tournament.pointsWin,
              draw: tournament.pointsDraw,
              loss: tournament.pointsLoss,
            })}
          </span>
        </div>
      </header>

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
              onClick={() => setActiveTab(tab)}
              className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors ${
                selected
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-muted-foreground hover:text-foreground'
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
      </div>
    </div>
  );
}
