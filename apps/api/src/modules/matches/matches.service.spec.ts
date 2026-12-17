import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { JobsService } from '../jobs/jobs.service.js';
import type { MatchesRepository, MatchContext } from './matches.repository.js';
import { MatchesService } from './matches.service.js';

function makeContext(overrides: Partial<MatchContext['match']> = {}): MatchContext {
  return {
    organizationId: 'org-1',
    tournamentSlug: 'cup-2026',
    tournamentFormat: 'LEAGUE',
    eloKFactor: 32,
    match: {
      id: 'm1',
      tournamentId: 't1',
      homeTeamId: 'team-a',
      awayTeamId: 'team-b',
      winnerTeamId: null,
      refereeUserId: 'ref-1',
      round: 1,
      leg: 1,
      bracketSlot: null,
      nextMatchId: null,
      nextMatchSlot: null,
      status: 'LIVE',
      homeScore: 1,
      awayScore: 1,
      scheduledAt: null,
      startedAt: new Date(),
      finishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    },
  };
}

describe('MatchesService', () => {
  const jobs = { send: vi.fn().mockResolvedValue('job-1') } as unknown as JobsService;

  it('forbids a referee not assigned to the match', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext({ refereeUserId: 'ref-1' })),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('referee'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs);
    await expect(
      service.recordEvent('m1', 'org-1', 'ref-other', {
        clientEventId: '00000000-0000-4000-8000-000000000001',
        type: 'GOAL',
        teamId: 'team-a',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects scoring event with teamId not participating in the match', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext()),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('referee'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs);
    await expect(
      service.recordEvent('m1', 'org-1', 'ref-1', {
        clientEventId: '00000000-0000-4000-8000-000000000002',
        type: 'GOAL',
        teamId: 'team-stranger',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('requires explicit winnerTeamId on a knockout draw', async () => {
    const ctx = makeContext({ homeScore: 2, awayScore: 2 });
    ctx.tournamentFormat = 'KNOCKOUT';
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(ctx),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('organizer'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs);
    await expect(
      service.finishMatch('m1', 'org-1', 'org-user', {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects starting a match that is already LIVE', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext({ status: 'LIVE' })),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('organizer'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs);
    await expect(service.startMatch('m1', 'org-1', 'org-user')).rejects.toThrow(
      ConflictException,
    );
  });

  it('forbids a non-participating captain from disputing a finished match', async () => {
    const repo = {
      findMatchContext: vi
        .fn()
        .mockResolvedValue(makeContext({ status: 'FINISHED' })),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('captain'),
      isUserCaptainOfMatchTeam: vi.fn().mockResolvedValue(false),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs);
    await expect(
      service.disputeMatch('m1', 'org-1', 'outsider-captain', {
        reason: 'Wrong score recorded',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('requires a reason for post-closure event voiding by organizer', async () => {
    const repo = {
      findMatchContext: vi
        .fn()
        .mockResolvedValue(makeContext({ status: 'FINISHED' })),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('organizer'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs);
    await expect(
      service.voidEvent('m1', 'ev-1', 'org-1', 'org-user'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects post-closure correction on a LIVE match', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext({ status: 'LIVE' })),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs);
    await expect(
      service.correctMatch('m1', 'org-1', 'org-user', {
        homeScore: 2,
        awayScore: 1,
        status: 'FINISHED',
        reason: 'Score sheet fix',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
