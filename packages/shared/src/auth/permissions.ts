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
});

export const referee = ac.newRole({
  ac: ['read'],
  tournament: ['read'],
  team: ['read'],
  match: ['read', 'officiate', 'close'],
  matchEvent: ['create', 'void'],
  document: ['generate', 'download'],
});

export const captain = ac.newRole({
  ac: ['read'],
  tournament: ['read'],
  team: ['read', 'manage-roster'],
  match: ['read'],
  document: ['download'],
});

export const organizationRoles = {
  organizer,
  referee,
  captain,
} as const;
