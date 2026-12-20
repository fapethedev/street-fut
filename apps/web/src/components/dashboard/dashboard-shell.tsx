'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { MembersInvitationsPanel } from './members-invitations-panel';
import { OrganizationSwitcher } from './organization-switcher';
import { TournamentsManager } from './tournaments-manager';

type AuthContextDto = components['schemas']['AuthContextResponseDto'];

interface DashboardShellProps {
  locale: AppLocale;
  authContext: AuthContextDto;
}

export function DashboardShell({ locale, authContext }: DashboardShellProps) {
  const tOrg = useTranslations('dashboard.org');
  const [activeOrgId, setActiveOrgId] = useState<string | null>(
    authContext.session.activeOrganizationId,
  );

  return (
    <div className="space-y-6">
      <OrganizationSwitcher
        userName={authContext.user.name}
        userEmail={authContext.user.email}
        activeOrganizationId={activeOrgId}
        onActiveOrganizationChange={setActiveOrgId}
      />

      {activeOrgId ? (
        <>
          <TournamentsManager locale={locale} organizationId={activeOrgId} />
          <MembersInvitationsPanel
            locale={locale}
            organizationId={activeOrgId}
          />
        </>
      ) : (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {tOrg('noneSelected')}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
