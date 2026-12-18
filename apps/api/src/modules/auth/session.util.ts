import { ForbiddenException } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';

export function getActiveOrganizationId(session: UserSession): string | null {
  const sessionRecord = session.session as UserSession['session'] & {
    activeOrganizationId?: string | null;
  };
  return sessionRecord.activeOrganizationId ?? null;
}

export function requireActiveOrganizationId(session: UserSession): string {
  const organizationId = getActiveOrganizationId(session);
  if (!organizationId) {
    throw new ForbiddenException('An active organization is required');
  }
  return organizationId;
}
