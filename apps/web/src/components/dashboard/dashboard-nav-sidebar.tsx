'use client';

import type { components } from '@street-fut/shared';
import {
  Archive,
  Award,
  Flag,
  LayoutDashboard,
  Mic,
  Shield,
  ShieldCheck,
  UserCircle2,
  Users,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

type AuthContextDto = components['schemas']['AuthContextResponseDto'];

interface DashboardNavSidebarProps {
  authContext: AuthContextDto;
}

interface NavItem {
  href: string;
  labelKey:
    | 'overview'
    | 'archives'
    | 'referee'
    | 'captain'
    | 'player'
    | 'media'
    | 'admin'
    | 'profile';
  icon: typeof LayoutDashboard;
  exact?: boolean;
}

export function DashboardNavSidebar({ authContext }: DashboardNavSidebarProps) {
  const t = useTranslations('dashboard.sidebar');
  const tRoles = useTranslations('dashboard.members.roles');
  const pathname = usePathname();
  const { capabilities, session, user } = authContext;

  const items: NavItem[] = [
    { href: '/dashboard', labelKey: 'overview', icon: LayoutDashboard, exact: true },
  ];

  if (capabilities.canManageTournaments) {
    items.push({
      href: '/dashboard/archives',
      labelKey: 'archives',
      icon: Archive,
    });
  }

  if (capabilities.canOfficiate) {
    items.push({ href: '/dashboard/referee', labelKey: 'referee', icon: Flag });
  }
  if (capabilities.canManageCaptainTeam) {
    items.push({ href: '/dashboard/captain', labelKey: 'captain', icon: Users });
  }
  if (capabilities.canViewPlayerSpace) {
    items.push({ href: '/dashboard/player', labelKey: 'player', icon: Award });
  }
  if (capabilities.canCommentate) {
    items.push({ href: '/dashboard/media', labelKey: 'media', icon: Mic });
  }
  if (capabilities.canAccessAdmin) {
    items.push({
      href: '/dashboard/admin',
      labelKey: 'admin',
      icon: ShieldCheck,
    });
  }

  // Personal profile is ALWAYS available under /dashboard/profile for every account
  items.push({
    href: '/dashboard/profile',
    labelKey: 'profile',
    icon: UserCircle2,
  });

  const roleTokens = (session.activeOrganizationRole ?? '')
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);

  const knownRoles = new Set([
    'organizer',
    'referee',
    'captain',
    'player',
    'commentator',
  ]);

  return (
    <aside
      aria-label={t('label')}
      className="w-full shrink-0 lg:w-64"
      data-testid="dashboard-sidebar"
    >
      <div className="rounded-2xl border border-border bg-card p-3 shadow-2xs lg:sticky lg:top-20">
        <div className="mb-3 border-b border-border pb-3">
          <p className="truncate text-sm font-bold text-foreground">
            {user.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {session.activeOrganizationName ?? t('noOrg')}
          </p>
          <div className="mt-2 flex flex-wrap gap-1">
            {roleTokens.map((token) => (
              <Badge key={token} variant="secondary" className="text-[11px]">
                {knownRoles.has(token)
                  ? tRoles(
                      token as
                        | 'organizer'
                        | 'referee'
                        | 'captain'
                        | 'player'
                        | 'commentator',
                    )
                  : token}
              </Badge>
            ))}
            {capabilities.canAccessAdmin && (
              <Badge
                variant="outline"
                className="border-primary/50 text-[11px] text-primary"
              >
                <Shield className="mr-1 h-3 w-3" aria-hidden="true" />
                {t('admin')}
              </Badge>
            )}
          </div>
        </div>

        <nav className="flex flex-row gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href ||
                pathname.startsWith('/dashboard/tournaments/')
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
