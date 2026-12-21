'use client';

import type { AppLocale, components } from '@street-fut/shared';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  Flag,
  Mic,
  UserCircle2,
  Users,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { createBrowserApiClient } from '@/lib/api-client';
import { BrandingSettingsPanel } from './branding-settings-panel';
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
  const tSidebar = useTranslations('dashboard.sidebar');
  const tHub = useTranslations('dashboard.roleHub');
  const [activeOrgId, setActiveOrgId] = useState<string | null>(
    authContext.session.activeOrganizationId,
  );

  const authQuery = useQuery<AuthContextDto>({
    queryKey: ['auth-context', activeOrgId],
    queryFn: async () => {
      const api = createBrowserApiClient(locale);
      const { data, response } = await api.GET('/api/auth-context/me', {
        params: { header: { 'accept-language': locale } },
      });
      if (!response.ok || !data) {
        return authContext;
      }
      return data;
    },
    initialData:
      activeOrgId === authContext.session.activeOrganizationId
        ? authContext
        : undefined,
  });

  const liveAuth = authQuery.data ?? authContext;
  const { capabilities } = liveAuth;
  const isOrganizer = capabilities.canManageTournaments;

  const quickSpaces: Array<{
    href: string;
    title: string;
    description: string;
    icon: typeof Flag;
  }> = [];

  if (capabilities.canOfficiate) {
    quickSpaces.push({
      href: '/dashboard/referee',
      title: tSidebar('referee'),
      description: tHub('refereeDesc'),
      icon: Flag,
    });
  }
  if (capabilities.canManageCaptainTeam) {
    quickSpaces.push({
      href: '/dashboard/captain',
      title: tSidebar('captain'),
      description: tHub('captainDesc'),
      icon: Users,
    });
  }
  if (capabilities.canViewPlayerSpace) {
    quickSpaces.push({
      href: '/dashboard/player',
      title: tSidebar('player'),
      description: tHub('playerDesc'),
      icon: Award,
    });
  }
  if (capabilities.canCommentate) {
    quickSpaces.push({
      href: '/dashboard/media',
      title: tSidebar('media'),
      description: tHub('mediaDesc'),
      icon: Mic,
    });
  }
  quickSpaces.push({
    href: '/dashboard/profile',
    title: tSidebar('profile'),
    description: tHub('profileDesc'),
    icon: UserCircle2,
  });

  return (
    <div className="space-y-6">
      <OrganizationSwitcher
        userName={authContext.user.name}
        userEmail={authContext.user.email}
        activeOrganizationId={activeOrgId}
        onActiveOrganizationChange={setActiveOrgId}
      />

      {activeOrgId ? (
        isOrganizer ? (
          <>
            <TournamentsManager
              locale={locale}
              organizationId={activeOrgId}
            />
            <BrandingSettingsPanel
              locale={locale}
              organizationId={activeOrgId}
            />
            <MembersInvitationsPanel
              locale={locale}
              organizationId={activeOrgId}
            />
          </>
        ) : (
          <section className="space-y-4" data-testid="role-isolated-hub">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">
                {tHub('title')}
              </h2>
              <p className="text-sm text-muted-foreground">
                {tHub('subtitle')}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {quickSpaces.map((space) => {
                const Icon = space.icon;
                return (
                  <Card key={space.href} className="flex flex-col justify-between">
                    <CardHeader>
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <CardTitle className="text-base">{space.title}</CardTitle>
                      </div>
                      <CardDescription>{space.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Link
                        href={space.href}
                        className={buttonVariants({ size: 'sm' })}
                      >
                        {tHub('openSpace')}
                        <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                      </Link>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        )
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
