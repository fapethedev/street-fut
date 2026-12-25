'use client';

import type { components } from '@street-fut/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, Check, LogOut, Shield, SlidersHorizontal, UserCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApiKeysPanel } from '@/components/dashboard/api-keys-panel';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { SoundToggle } from '@/components/ui/sound-toggle';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { useRouter } from '@/i18n/navigation';
import { authClient } from '@/lib/auth-client';
import { playSoundEffect } from '@/lib/sound-engine';
import { extractApiErrorMessage } from '@/lib/utils';

type AuthContextDto = components['schemas']['AuthContextResponseDto'];

interface ProfileViewProps {
  authContext: AuthContextDto;
}

const KNOWN_ROLES = new Set([
  'organizer',
  'referee',
  'captain',
  'player',
  'commentator',
]);

export function ProfileView({ authContext }: ProfileViewProps) {
  const t = useTranslations('dashboard.profile');
  const tRoles = useTranslations('dashboard.members.roles');
  const tCommon = useTranslations('common.actions');
  const router = useRouter();
  const queryClient = useQueryClient();

  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initials = authContext.user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  async function handleSwitchOrg(organizationId: string) {
    setSwitchingOrgId(organizationId);
    setError(null);
    try {
      const res = await authClient.organization.setActive({ organizationId });
      if (res.error) {
        setError(extractApiErrorMessage(res.error));
        return;
      }
      playSoundEffect('tapConfirm');
      await queryClient.invalidateQueries();
      router.refresh();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSwitchingOrgId(null);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      queryClient.clear();
      router.push('/auth/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="space-y-6" data-testid="dashboard-profile-view">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="font-score inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-lg font-extrabold text-primary-foreground shadow-xs">
              {initials || <UserCircle2 className="h-7 w-7" />}
            </span>
            <div className="min-w-0">
              <CardTitle className="truncate text-xl">
                {authContext.user.name}
              </CardTitle>
              <CardDescription className="truncate">
                {authContext.user.email}
              </CardDescription>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant="outline">
                  <Shield className="mr-1 h-3 w-3 text-primary" aria-hidden="true" />
                  {t('platformRole')}: {authContext.user.role ?? 'user'}
                </Badge>
                <Badge variant="secondary">
                  {t('activeOrg')}:{' '}
                  {authContext.session.activeOrganizationName ??
                    t('noActiveOrg')}
                </Badge>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            <LogOut className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {tCommon('signOut')}
          </Button>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle>{t('membershipsTitle')}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          {authContext.memberships.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('membershipsEmpty')}
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {authContext.memberships.map((m) => {
                const isActive =
                  m.organizationId === authContext.session.activeOrganizationId;
                const roleTokens = m.role
                  .split(',')
                  .map((r) => r.trim())
                  .filter(Boolean);

                return (
                  <li
                    key={m.organizationId}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {m.organizationName}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        /{m.organizationSlug}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {roleTokens.map((token) => (
                        <Badge key={token} variant="secondary">
                          {KNOWN_ROLES.has(token)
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

                      {isActive ? (
                        <Badge variant="default">
                          <Check className="mr-1 h-3 w-3" aria-hidden="true" />
                          {t('activeBadge')}
                        </Badge>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={switchingOrgId === m.organizationId}
                          onClick={() => void handleSwitchOrg(m.organizationId)}
                        >
                          {t('switchOrg')}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />
            <CardTitle>{t('preferencesTitle')}</CardTitle>
          </div>
          <CardDescription>{t('preferencesDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <ThemeToggle />
          <SoundToggle />
          <LocaleSwitcher />
        </CardContent>
      </Card>

      {authContext.session.activeOrganizationId &&
        (authContext.capabilities.canCommentate ||
          authContext.capabilities.canManageTournaments) && (
          <ApiKeysPanel
            locale={authContext.locale}
            organizationId={authContext.session.activeOrganizationId}
            canCreateOrganizerKey={
              authContext.capabilities.canManageTournaments
            }
          />
        )}
    </div>
  );
}
