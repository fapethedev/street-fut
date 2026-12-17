import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { TournamentsRepository } from './tournaments.repository.js';
import { TournamentsService } from './tournaments.service.js';

function createMockRepo(overrides: Partial<TournamentsRepository> = {}) {
  return {
    list: vi.fn(),
    findBySlugWithCounts: vi.fn(),
    findByIdForOrganization: vi.fn(),
    create: vi.fn(),
    updateForOrganization: vi.fn(),
    deleteForOrganization: vi.fn(),
    listTeamsForSchedule: vi.fn(),
    getMatchScheduleState: vi.fn(),
    persistRoundRobinSchedule: vi.fn(),
    persistKnockoutSchedule: vi.fn(),
    ...overrides,
  } as unknown as TournamentsRepository;
}

describe('TournamentsService', () => {
  it('blocks schedule regeneration when LIVE or FINISHED matches exist', async () => {
    const repo = createMockRepo({
      findByIdForOrganization: vi.fn().mockResolvedValue({
        id: 't1',
        format: 'LEAGUE',
        isDoubleRoundRobin: false,
      }),
      getMatchScheduleState: vi
        .fn()
        .mockResolvedValue({ total: 4, nonScheduled: 1 }),
    });
    const service = new TournamentsService(repo);

    await expect(
      service.generateSchedule('t1', 'org-1', { replaceScheduled: true }),
    ).rejects.toThrow(ConflictException);
  });

  it('requires at least 2 teams to generate a schedule', async () => {
    const repo = createMockRepo({
      findByIdForOrganization: vi.fn().mockResolvedValue({
        id: 't1',
        format: 'KNOCKOUT',
        isDoubleRoundRobin: false,
      }),
      getMatchScheduleState: vi
        .fn()
        .mockResolvedValue({ total: 0, nonScheduled: 0 }),
      listTeamsForSchedule: vi.fn().mockResolvedValue([{ id: 'only', seed: 1 }]),
    });
    const service = new TournamentsService(repo);

    await expect(
      service.generateSchedule('t1', 'org-1', { replaceScheduled: false }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException when tournament is outside organization scope', async () => {
    const repo = createMockRepo({
      findByIdForOrganization: vi.fn().mockResolvedValue(null),
    });
    const service = new TournamentsService(repo);

    await expect(
      service.generateSchedule('t1', 'other-org', { replaceScheduled: false }),
    ).rejects.toThrow(NotFoundException);
  });

  it('dispatches round-robin generation for LEAGUE format', async () => {
    const persistRoundRobinSchedule = vi.fn().mockResolvedValue([
      {
        id: 'm1',
        round: 1,
        leg: 1,
        bracketSlot: null,
        homeTeamId: 'a',
        awayTeamId: 'b',
        nextMatchId: null,
        nextMatchSlot: null,
        status: 'SCHEDULED',
      },
    ]);
    const repo = createMockRepo({
      findByIdForOrganization: vi.fn().mockResolvedValue({
        id: 't1',
        format: 'LEAGUE',
        isDoubleRoundRobin: false,
      }),
      getMatchScheduleState: vi
        .fn()
        .mockResolvedValue({ total: 0, nonScheduled: 0 }),
      listTeamsForSchedule: vi.fn().mockResolvedValue([
        { id: 'a', seed: 1 },
        { id: 'b', seed: 2 },
      ]),
      persistRoundRobinSchedule,
    });
    const service = new TournamentsService(repo);

    const res = await service.generateSchedule('t1', 'org-1', {
      replaceScheduled: false,
    });

    expect(res.matchesCreated).toBe(1);
    expect(persistRoundRobinSchedule).toHaveBeenCalledOnce();
  });
});
