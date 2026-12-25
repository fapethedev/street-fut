'use client';

import { ORG_ROLES, type AppLocale, type OrgRole } from '@street-fut/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, Users } from 'lucide-react';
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
import { authClient } from '@/lib/auth-client';
import { extractApiErrorMessage } from '@/lib/utils';

type OrgMemberRole = OrgRole;

interface OrgMemberSummary {
  id: string;
  userId: string;
  role: string;
  name: string;
  email: string;
}

interface MembersInvitationsPanelProps {
  locale: AppLocale;
  organizationId: string;
}

function isKnownRole(role: string): role is OrgMemberRole {
  return (ORG_ROLES as readonly string[]).includes(role);
}

export function MembersInvitationsPanel({
  locale,
  organizationId,
}: MembersInvitationsPanelProps) {
  const t = useTranslations('dashboard.members');
  const queryClient = useQueryClient();

  const emailId = useId();
  const roleId = useId();

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgMemberRole>('referee');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const membersQuery = useQuery<OrgMemberSummary[]>({
    queryKey: ['organization-members', organizationId],
    queryFn: async () => {
      const result = await authClient.organization.getFullOrganization({
        query: { organizationId },
      });
      if (result.error || !result.data) {
        throw new Error(extractApiErrorMessage(result.error));
      }
      return (result.data.members ?? []).map((member) => ({
        id: member.id,
        userId: member.userId,
        role: member.role,
        name: member.user.name,
        email: member.user.email,
      }));
    },
  });

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;

    setSubmitting(true);
    setNotice(null);
    setError(null);
    try {
      const result = await authClient.organization.inviteMember({
        email: trimmedEmail,
        role,
        organizationId,
        fetchOptions: {
          headers: {
            'Accept-Language': locale,
          },
        },
      });
      if (result.error) {
        setError(
          t('error', { detail: extractApiErrorMessage(result.error) }),
        );
        return;
      }
      setEmail('');
      setNotice(t('invitedNotice'));
      await queryClient.invalidateQueries({
        queryKey: ['organization-members', organizationId],
      });
    } catch (err) {
      setError(t('error', { detail: extractApiErrorMessage(err) }));
    } finally {
      setSubmitting(false);
    }
  }

  const members = membersQuery.data ?? [];

  return (
    <Card data-testid="members-invitations-panel">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" aria-hidden="true" />
          <CardTitle>{t('title')}</CardTitle>
        </div>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <form
          onSubmit={handleInvite}
          className="grid gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:grid-cols-[1fr_200px_auto] sm:items-end"
          data-testid="invite-member-form"
        >
          <div className="space-y-1.5">
            <Label htmlFor={emailId}>{t('emailLabel')}</Label>
            <Input
              id={emailId}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('emailPlaceholder')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={roleId}>{t('roleLabel')}</Label>
            <select
              id={roleId}
              value={role}
              onChange={(e) => setRole(e.target.value as OrgMemberRole)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="referee">{t('roles.referee')}</option>
              <option value="captain">{t('roles.captain')}</option>
              <option value="player">{t('roles.player')}</option>
              <option value="commentator">{t('roles.commentator')}</option>
              <option value="organizer">{t('roles.organizer')}</option>
            </select>
          </div>

          <Button type="submit" disabled={submitting}>
            <Mail className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {submitting ? t('inviting') : t('inviteButton')}
          </Button>
        </form>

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

        {members.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {members.map((member) => {
              const roleTokens = member.role
                .split(',')
                .map((r) => r.trim())
                .filter(Boolean);
              return (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">{member.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {member.email}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {roleTokens.map((token) => (
                      <Badge key={token} variant="secondary">
                        {isKnownRole(token) ? t(`roles.${token}`) : token}
                      </Badge>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
