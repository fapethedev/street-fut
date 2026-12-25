import { createAccessControl, type AccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';

/**
 * Shared Better Auth RBAC statement for league/tournament organizations.
 * Extends Better Auth's default organization statements with tournament domain resources.
 */
export const organizationStatement = {
  ...defaultStatements,
  tournament: ['create', 'read', 'update', 'delete', 'publish'],
  team: ['create', 'read', 'update', 'delete', 'manage-roster'],
  match: ['create', 'read', 'update', 'officiate', 'close', 'resolve-dispute'],
  matchEvent: ['create', 'void'],
  document: ['generate', 'download'],
  commentary: ['create', 'delete'],
  playerSelf: ['read', 'rsvp'],
  branding: ['read', 'update'],
  sponsor: ['create', 'read', 'update', 'delete'],
  ticket: ['create', 'read', 'issue', 'revoke', 'checkin'],
  notification: ['read', 'manage'],
  analytics: ['ask'],
  apiKey: ['read', 'create', 'revoke'],
  season: ['create', 'read', 'update', 'archive'],
  archive: ['create', 'read', 'download'],
  bulkImport: ['preview', 'commit'],
} as const;

export const ac = createAccessControl(organizationStatement);

/**
 * Widened AccessControl handle for Better Auth `organization()` / `organizationClient()`
 * options under strict TypeScript function-parameter variance.
 */
export const organizationAc: AccessControl = ac as unknown as AccessControl;

export const organizer = ac.newRole({
  organization: ['update', 'delete'],
  member: ['create', 'update', 'delete'],
  invitation: ['create', 'cancel'],
  ac: ['create', 'read', 'update', 'delete'],
  tournament: ['create', 'read', 'update', 'delete', 'publish'],
  team: ['create', 'read', 'update', 'delete', 'manage-roster'],
  match: ['create', 'read', 'update', 'officiate', 'close', 'resolve-dispute'],
  matchEvent: ['create', 'void'],
  document: ['generate', 'download'],
  commentary: ['create', 'delete'],
  branding: ['read', 'update'],
  sponsor: ['create', 'read', 'update', 'delete'],
  ticket: ['create', 'read', 'issue', 'revoke', 'checkin'],
  notification: ['read', 'manage'],
  analytics: ['ask'],
  apiKey: ['read', 'create', 'revoke'],
  season: ['create', 'read', 'update', 'archive'],
  archive: ['create', 'read', 'download'],
  bulkImport: ['preview', 'commit'],
});

export const referee = ac.newRole({
  ac: ['read'],
  tournament: ['read'],
  team: ['read'],
  match: ['read', 'officiate', 'close'],
  matchEvent: ['create', 'void'],
  document: ['generate', 'download'],
  branding: ['read'],
  sponsor: ['read'],
  ticket: ['read', 'checkin'],
});

export const captain = ac.newRole({
  ac: ['read'],
  tournament: ['read'],
  team: ['read', 'manage-roster'],
  match: ['read'],
  document: ['download'],
  branding: ['read'],
  sponsor: ['read'],
});

export const player = ac.newRole({
  ac: ['read'],
  tournament: ['read'],
  team: ['read'],
  match: ['read'],
  playerSelf: ['read', 'rsvp'],
  document: ['download'],
  branding: ['read'],
  sponsor: ['read'],
});

export const commentator = ac.newRole({
  ac: ['read'],
  tournament: ['read'],
  team: ['read'],
  match: ['read'],
  commentary: ['create', 'delete'],
  branding: ['read'],
  sponsor: ['read'],
  analytics: ['ask'],
  apiKey: ['read', 'create', 'revoke'],
});

export const organizationRoles = {
  organizer,
  referee,
  captain,
  player,
  commentator,
} as const;

export interface RoleCapabilities {
  canManageOrganization: boolean;
  canManageTournaments: boolean;
  canOfficiate: boolean;
  canManageCaptainTeam: boolean;
  canViewPlayerSpace: boolean;
  canCommentate: boolean;
  canAccessAdmin: boolean;
}

export interface ComputeCapabilitiesOptions {
  hasLinkedPlayer?: boolean;
  hasCaptainedTeam?: boolean;
}

/**
 * Computes strict role-isolated UI & API capabilities for an authenticated user.
 * Used identically on NestJS (`GET /api/auth-context/me`) and Next.js (`/dashboard/*`).
 */
export function computeRoleCapabilities(
  organizationRole: string | null | undefined,
  platformRole: string | null | undefined,
  options: ComputeCapabilitiesOptions = {},
): RoleCapabilities {
  const tokens = new Set(
    (organizationRole ?? '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );

  const isOrganizer =
    tokens.has('organizer') || tokens.has('owner') || tokens.has('admin');
  const isReferee = tokens.has('referee');
  const isCaptain = tokens.has('captain');
  const isPlayer = tokens.has('player');
  const isCommentator = tokens.has('commentator');
  const isPlatformAdmin = (platformRole ?? '').trim().toLowerCase() === 'admin';

  return {
    canManageOrganization: isOrganizer,
    canManageTournaments: isOrganizer,
    canOfficiate: isOrganizer || isReferee,
    canManageCaptainTeam: isCaptain || Boolean(options.hasCaptainedTeam),
    canViewPlayerSpace: isPlayer || Boolean(options.hasLinkedPlayer),
    canCommentate: isOrganizer || isCommentator,
    canAccessAdmin: isPlatformAdmin,
  };
}
