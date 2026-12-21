import { Inject, Injectable } from '@nestjs/common';
import { computeRoleCapabilities } from '@street-fut/shared';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { eq } from 'drizzle-orm';
import { resolveRequestLocale } from '../../common/locale.util.js';
import { DRIZZLE_DB } from '../../database/database.constants.js';
import type { Database } from '../../database/database.module.js';
import {
  member,
  organization,
  players,
  teams,
} from '../../database/schema/index.js';
import type { AuthContextResponseDto } from './dto/auth-context.dto.js';

@Injectable()
export class AuthContextService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: Database) {}

  async buildAuthContext(
    session: UserSession,
    acceptLanguage?: string,
  ): Promise<AuthContextResponseDto> {
    const userRecord = session.user as UserSession['user'] & {
      role?: string | null;
    };
    const sessionRecord = session.session as UserSession['session'] & {
      activeOrganizationId?: string | null;
    };

    const activeOrgId = sessionRecord.activeOrganizationId ?? null;

    const [membershipRows, linkedPlayerRow, captainedTeamRow] =
      await Promise.all([
        this.db
          .select({
            organizationId: member.organizationId,
            organizationName: organization.name,
            organizationSlug: organization.slug,
            role: member.role,
          })
          .from(member)
          .innerJoin(organization, eq(member.organizationId, organization.id))
          .where(eq(member.userId, userRecord.id)),
        this.db
          .select({ id: players.id })
          .from(players)
          .where(eq(players.userId, userRecord.id))
          .limit(1),
        this.db
          .select({ id: teams.id })
          .from(teams)
          .where(eq(teams.captainUserId, userRecord.id))
          .limit(1),
      ]);

    const activeMembership = activeOrgId
      ? (membershipRows.find((m) => m.organizationId === activeOrgId) ?? null)
      : null;

    const capabilities = computeRoleCapabilities(
      activeMembership?.role ?? null,
      userRecord.role ?? null,
      {
        hasLinkedPlayer: linkedPlayerRow.length > 0,
        hasCaptainedTeam: captainedTeamRow.length > 0,
      },
    );

    return {
      user: {
        id: userRecord.id,
        email: userRecord.email,
        name: userRecord.name,
        role: userRecord.role ?? null,
      },
      session: {
        id: sessionRecord.id,
        activeOrganizationId: activeOrgId,
        activeOrganizationName: activeMembership?.organizationName ?? null,
        activeOrganizationSlug: activeMembership?.organizationSlug ?? null,
        activeOrganizationRole: activeMembership?.role ?? null,
      },
      memberships: membershipRows,
      capabilities,
      locale: resolveRequestLocale(acceptLanguage),
    };
  }
}
