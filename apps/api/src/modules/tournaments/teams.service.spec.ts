import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { TeamsRepository } from './teams.repository.js';
import { TeamsService } from './teams.service.js';

describe('TeamsService', () => {
  it('blocks creating a team in another organization tournament', async () => {
    const repo = {
      tournamentBelongsToOrg: vi.fn().mockResolvedValue(false),
    } as unknown as TeamsRepository;

    const service = new TeamsService(repo);
    await expect(
      service.create('t1', 'org-other', { name: 'Alpha', eloRating: 1000 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('blocks updating a team belonging to another organization', async () => {
    const repo = {
      findByIdWithOrg: vi.fn().mockResolvedValue({
        team: { id: 'team-1' },
        organizationId: 'org-owner',
      }),
    } as unknown as TeamsRepository;

    const service = new TeamsService(repo);
    await expect(
      service.update('team-1', 'org-other', { name: 'Renamed' }),
    ).rejects.toThrow(NotFoundException);
  });
});
