import { describe, expect, it } from 'vitest';
import { computeRoleCapabilities } from './permissions.js';

describe('computeRoleCapabilities', () => {
  it('grants full league ops and officiating to organizer without platform admin', () => {
    const caps = computeRoleCapabilities('organizer', 'user');
    expect(caps).toEqual({
      canManageOrganization: true,
      canManageTournaments: true,
      canOfficiate: true,
      canManageCaptainTeam: false,
      canViewPlayerSpace: false,
      canCommentate: true,
      canAccessAdmin: false,
    });
  });

  it('strictly isolates referee from organizer, captain, player, media and admin spaces', () => {
    const caps = computeRoleCapabilities('referee', 'user');
    expect(caps).toEqual({
      canManageOrganization: false,
      canManageTournaments: false,
      canOfficiate: true,
      canManageCaptainTeam: false,
      canViewPlayerSpace: false,
      canCommentate: false,
      canAccessAdmin: false,
    });
  });

  it('strictly isolates captain to captain roster management only', () => {
    const caps = computeRoleCapabilities('captain', 'user');
    expect(caps).toEqual({
      canManageOrganization: false,
      canManageTournaments: false,
      canOfficiate: false,
      canManageCaptainTeam: true,
      canViewPlayerSpace: false,
      canCommentate: false,
      canAccessAdmin: false,
    });
  });

  it('strictly isolates player and commentator roles', () => {
    expect(computeRoleCapabilities('player', 'user')).toEqual({
      canManageOrganization: false,
      canManageTournaments: false,
      canOfficiate: false,
      canManageCaptainTeam: false,
      canViewPlayerSpace: true,
      canCommentate: false,
      canAccessAdmin: false,
    });

    expect(computeRoleCapabilities('commentator', 'user')).toEqual({
      canManageOrganization: false,
      canManageTournaments: false,
      canOfficiate: false,
      canManageCaptainTeam: false,
      canViewPlayerSpace: false,
      canCommentate: true,
      canAccessAdmin: false,
    });
  });

  it('handles composite roles, linked records, and platform super-admin independently', () => {
    const caps = computeRoleCapabilities('referee,captain', 'admin', {
      hasLinkedPlayer: true,
    });
    expect(caps).toEqual({
      canManageOrganization: false,
      canManageTournaments: false,
      canOfficiate: true,
      canManageCaptainTeam: true,
      canViewPlayerSpace: true,
      canCommentate: false,
      canAccessAdmin: true,
    });
  });
});
