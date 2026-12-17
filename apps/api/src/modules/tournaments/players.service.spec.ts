import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PlayersRepository } from './players.repository.js';
import { PlayersService } from './players.service.js';

const sampleRow = {
  id: 'p1',
  teamId: 'team-1',
  userId: null,
  displayName: 'Player One',
  jerseyNumber: 9,
  licenseCode: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('PlayersService', () => {
  it('allows an organizer to add a player to any team in their organization', async () => {
    const repo = {
      findTeamContext: vi.fn().mockResolvedValue({
        teamId: 'team-1',
        tournamentId: 't1',
        organizationId: 'org-1',
        captainUserId: 'other-captain',
      }),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('organizer'),
      create: vi.fn().mockResolvedValue(sampleRow),
    } as unknown as PlayersRepository;

    const service = new PlayersService(repo);
    const created = await service.create('team-1', 'org-1', 'org-user', {
      displayName: 'Player One',
      jerseyNumber: 9,
    });

    expect(created.id).toBe('p1');
  });

  it('allows a captain to manage players of their own team', async () => {
    const repo = {
      findTeamContext: vi.fn().mockResolvedValue({
        teamId: 'team-1',
        tournamentId: 't1',
        organizationId: 'org-1',
        captainUserId: 'captain-1',
      }),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('captain'),
      create: vi.fn().mockResolvedValue(sampleRow),
    } as unknown as PlayersRepository;

    const service = new PlayersService(repo);
    const created = await service.create('team-1', 'org-1', 'captain-1', {
      displayName: 'Player One',
      jerseyNumber: 9,
    });

    expect(created.displayName).toBe('Player One');
  });

  it('forbids a captain from modifying another team roster', async () => {
    const repo = {
      findTeamContext: vi.fn().mockResolvedValue({
        teamId: 'team-2',
        tournamentId: 't1',
        organizationId: 'org-1',
        captainUserId: 'captain-2',
      }),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('captain'),
    } as unknown as PlayersRepository;

    const service = new PlayersService(repo);
    await expect(
      service.create('team-2', 'org-1', 'captain-1', {
        displayName: 'Intruder',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('returns NotFoundException across organization boundaries', async () => {
    const repo = {
      findTeamContext: vi.fn().mockResolvedValue({
        teamId: 'team-1',
        tournamentId: 't1',
        organizationId: 'org-owner',
        captainUserId: 'captain-1',
      }),
    } as unknown as PlayersRepository;

    const service = new PlayersService(repo);
    await expect(
      service.create('team-1', 'org-other', 'captain-1', {
        displayName: 'Cross Org',
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
