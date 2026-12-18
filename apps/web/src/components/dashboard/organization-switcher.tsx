'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, LogOut, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useRouter } from '@/i18n/navigation';
import { authClient } from '@/lib/auth-client';
import { extractApiErrorMessage, slugify } from '@/lib/utils';

interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
}

interface OrganizationSwitcherProps {
  userName: string;
  userEmail: string;
  activeOrganizationId: string | null;
  onActiveOrganizationChange: (organizationId: string) => void;
}

export function OrganizationSwitcher({
  userName,
  userEmail,
  activeOrganizationId,
  onActiveOrganizationChange,
}: OrganizationSwitcherProps) {
  const t = useTranslations('dashboard.org');
  const tDash = useTranslations('dashboard');
  const tCommon = useTranslations('common.actions');
  const router = useRouter();
  const queryClient = useQueryClient();

  const selectId = useId();
  const nameId = useId();
  const slugId = useId();

  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const orgsQuery = useQuery<OrganizationSummary[]>({
    queryKey: ['organizations'],
    queryFn: async () => {
      const result = await authClient.organization.list();
      if (result.error) {
        throw new Error(extractApiErrorMessage(result.error));
      }
      return (result.data ?? []).map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
      }));
    },
  });

  const organizations = orgsQuery.data ?? [];
  const activeOrg =
    organizations.find((o) => o.id === activeOrganizationId) ?? null;

  async function handleSelectOrganization(organizationId: string) {
    if (!organizationId || organizationId === activeOrganizationId) return;
    setSwitching(true);
    setError(null);
    setNotice(null);
    try {
      const result = await authClient.organization.setActive({
        organizationId,
      });
      if (result.error) {
        setError(
          t('error', { detail: extractApiErrorMessage(result.error) }),
        );
        return;
      }
      onActiveOrganizationChange(organizationId);
      await queryClient.invalidateQueries();
      router.refresh();
    } catch (err) {
      setError(t('error', { detail: extractApiErrorMessage(err) }));
    } finally {
      setSwitching(false);
    }
  }

  async function handleCreateOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = orgName.trim();
    const resolvedSlug = slugify(orgSlug || trimmedName);
    if (trimmedName.length < 2 || resolvedSlug.length < 2) return;

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await authClient.organization.create({
        name: trimmedName,
        slug: resolvedSlug,
      });
      if (created.error || !created.data) {
        setError(
          t('error', { detail: extractApiErrorMessage(created.error) }),
        );
        return;
      }

      const activated = await authClient.organization.setActive({
        organizationId: created.data.id,
      });
      if (activated.error) {
        setError(
          t('error', { detail: extractApiErrorMessage(activated.error) }),
        );
        return;
      }

      setOrgName('');
      setOrgSlug('');
      setSlugTouched(false);
      setNotice(t('createdNotice'));
      onActiveOrganizationChange(created.data.id);
      await queryClient.invalidateQueries();
      router.refresh();
    } catch (err) {
      setError(t('error', { detail: extractApiErrorMessage(err) }));
    } finally {
      setSubmitting(false);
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
    <Card data-testid="organization-switcher">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle>{tDash('welcome', { name: userName })}</CardTitle>
            {activeOrg && (
              <Badge variant="default" data-testid="active-org-badge">
                {activeOrg.name} · {t('activeBadge')}
              </Badge>
            )}
          </div>
          <CardDescription>{userEmail}</CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
        >
          <LogOut className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {tCommon('signOut')}
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {organizations.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor={selectId}>{t('selectLabel')}</Label>
            <select
              id={selectId}
              value={activeOrganizationId ?? ''}
              disabled={switching}
              onChange={(e) => void handleSelectOrganization(e.target.value)}
              className="flex h-10 w-full max-w-md rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              {!activeOrganizationId && (
                <option value="">{t('noneSelected')}</option>
              )}
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} ({org.slug})
                </option>
              ))}
            </select>
          </div>
        )}

        <form
          onSubmit={handleCreateOrganization}
          className="space-y-3 rounded-lg border border-border bg-muted/20 p-4"
          data-testid="create-organization-form"
        >
          <p className="text-sm font-semibold">{t('createHeading')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={nameId}>{t('nameLabel')}</Label>
              <Input
                id={nameId}
                type="text"
                required
                minLength={2}
                value={orgName}
                onChange={(e) => {
                  const next = e.target.value;
                  setOrgName(next);
                  if (!slugTouched) {
                    setOrgSlug(slugify(next));
                  }
                }}
                placeholder={t('namePlaceholder')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={slugId}>{t('slugLabel')}</Label>
              <Input
                id={slugId}
                type="text"
                required
                minLength={2}
                pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
                value={orgSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setOrgSlug(e.target.value.toLowerCase());
                }}
                placeholder={t('slugPlaceholder')}
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
            >
              {notice}
            </p>
          )}

          <Button type="submit" disabled={submitting}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {submitting ? t('creating') : t('createButton')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
