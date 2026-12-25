'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { AnalyticsAssistantPanel } from '@/components/dashboard/analytics-assistant-panel';
import { SocialPosterStudio } from '@/components/social/social-poster-studio';
import { BulkImportPanel } from './bulk-import-panel';
import { DisciplinePanel } from './discipline-panel';
import { DisputesAuditPanel } from './disputes-audit-panel';
import { DocumentsCenterPanel } from './documents-center-panel';
import { NotificationsPanel } from './notifications-panel';
import { ScheduleRefereesPanel } from './schedule-referees-panel';
import { SponsorsPanel } from './sponsors-panel';
import { TeamsRosterPanel } from './teams-roster-panel';
import { TicketingPanel } from './ticketing-panel';

type TournamentDetailDto = components['schemas']['TournamentDetailDto'];
type OpsTab =
  | 'teams'
  | 'schedule'
  | 'documents'
  | 'discipline'
  | 'sponsors'
  | 'ticketing'
  | 'social'
  | 'notifications'
  | 'analytics'
  | 'import'
  | 'audit';

interface TournamentOpsConsoleProps {
  locale: AppLocale;
  organizationId: string;
  tournament: TournamentDetailDto;
}

export function TournamentOpsConsole({
  locale,
  organizationId,
  tournament,
}: TournamentOpsConsoleProps) {
  const t = useTranslations('dashboard.ops');
  const tDashTournaments = useTranslations('dashboard.tournaments');
  const tTournaments = useTranslations('tournaments');
  const [activeTab, setActiveTab] = useState<OpsTab>('teams');

  const tabs: OpsTab[] = [
    'teams',
    'schedule',
    'documents',
    'discipline',
    'sponsors',
    'ticketing',
    'social',
    'notifications',
    'analytics',
    'import',
    'audit',
  ];

  return (
    <div className="space-y-6" data-testid="tournament-ops-console">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('backToDashboard')}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {tournament.name}
            </h1>
            <Badge variant="outline">
              {tTournaments(`formats.${tournament.format}`)}
            </Badge>
            <Badge variant="secondary">
              {tTournaments(`statuses.${tournament.status}`)}
            </Badge>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            /{tournament.slug} · {tournament.sportOrGame}
          </p>
        </div>

        <Link
          href={`/tournaments/${tournament.slug}`}
          className={buttonVariants({ variant: 'outline' })}
        >
          <ExternalLink className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {tDashTournaments('publicPortalAction')}
        </Link>
      </div>

      <div
        role="tablist"
        aria-label={t('tabs.label')}
        className="flex flex-wrap gap-1.5 border-b border-border pb-2"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`ops-tab-${tab}`}
              aria-selected={isSelected}
              aria-controls={`ops-panel-${tab}`}
              onClick={() => setActiveTab(tab)}
              className={`min-h-10 rounded-md px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                isSelected
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {t(`tabs.${tab}`)}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`ops-panel-${activeTab}`}
        aria-labelledby={`ops-tab-${activeTab}`}
      >
        {activeTab === 'teams' && (
          <TeamsRosterPanel
            locale={locale}
            tournamentId={tournament.id}
            onDocumentQueued={() => setActiveTab('documents')}
          />
        )}
        {activeTab === 'schedule' && (
          <ScheduleRefereesPanel
            locale={locale}
            organizationId={organizationId}
            tournamentId={tournament.id}
            onDocumentQueued={() => setActiveTab('documents')}
          />
        )}
        {activeTab === 'documents' && (
          <DocumentsCenterPanel locale={locale} tournamentId={tournament.id} />
        )}
        {activeTab === 'discipline' && (
          <DisciplinePanel locale={locale} tournamentId={tournament.id} />
        )}
        {activeTab === 'sponsors' && (
          <SponsorsPanel locale={locale} tournamentId={tournament.id} />
        )}
        {activeTab === 'ticketing' && (
          <TicketingPanel locale={locale} tournamentId={tournament.id} />
        )}
        {activeTab === 'social' && (
          <SocialPosterStudio
            locale={locale}
            tournamentId={tournament.id}
            tournamentSlug={tournament.slug}
            tournamentName={tournament.name}
          />
        )}
        {activeTab === 'notifications' && (
          <NotificationsPanel locale={locale} tournamentId={tournament.id} />
        )}
        {activeTab === 'analytics' && (
          <AnalyticsAssistantPanel
            locale={locale}
            tournamentId={tournament.id}
          />
        )}
        {activeTab === 'import' && (
          <BulkImportPanel locale={locale} tournamentId={tournament.id} />
        )}
        {activeTab === 'audit' && (
          <DisputesAuditPanel locale={locale} tournamentId={tournament.id} />
        )}
      </div>
    </div>
  );
}
