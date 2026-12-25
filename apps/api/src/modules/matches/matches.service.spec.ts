import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { getDefaultRulesForVariant } from '@street-fut/shared';
import { describe, expect, it, vi } from 'vitest';
import type { JobsService } from '../jobs/jobs.service.js';
import type { RealtimeService } from '../realtime/realtime.service.js';
import type { MatchesRepository, MatchContext } from './matches.repository.js';
import { MatchesService } from './matches.service.js';

function makeContext(overrides: Partial<MatchContext['match']> = {}): MatchContext {
  return {
    organizationId: 'org-1',
    tournamentName: 'Cup 2026',
    tournamentSlug: 'cup-2026',
    tournamentFormat: 'LEAGUE',
    sportCategory: 'FOOTBALL',
    sportVariant: 'football_5v5',
    rulesConfig: getDefaultRulesForVariant('football_5v5'),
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
      periodScores: [],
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
  const publish = vi.fn().mockResolvedValue(undefined);
  const realtime = { publish } as unknown as RealtimeService;

  it('forbids a referee not assigned to the match', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext({ refereeUserId: 'ref-1' })),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('referee'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs, realtime);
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

    const service = new MatchesService(repo, jobs, realtime);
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

    const service = new MatchesService(repo, jobs, realtime);
    await expect(
      service.finishMatch('m1', 'org-1', 'org-user', {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects starting a match that is already LIVE', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext({ status: 'LIVE' })),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('organizer'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs, realtime);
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

    const service = new MatchesService(repo, jobs, realtime);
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

    const service = new MatchesService(repo, jobs, realtime);
    await expect(
      service.voidEvent('m1', 'ev-1', 'org-1', 'org-user'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects post-closure correction on a LIVE match', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext({ status: 'LIVE' })),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs, realtime);
    await expect(
      service.correctMatch('m1', 'org-1', 'org-user', {
        homeScore: 2,
        awayScore: 1,
        status: 'FINISHED',
        reason: 'Score sheet fix',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects event types disallowed by the tournament sport rulesConfig', async () => {
    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(makeContext()),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('referee'),
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs, realtime);
    await expect(
      service.recordEvent('m1', 'org-1', 'ref-1', {
        clientEventId: '00000000-0000-4000-8000-000000000099',
        type: 'THREE_POINTER_3PT',
        teamId: 'team-a',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('publishes a live notification only when a recorded event is not deduplicated', async () => {
    publish.mockClear();
    const ctx = makeContext();
    const eventRow = {
      id: 'ev-1',
      matchId: 'm1',
      clientEventId: '00000000-0000-4000-8000-000000000010',
      teamId: 'team-a',
      playerId: null,
      assistPlayerId: null,
      refereeUserId: 'ref-1',
      type: 'GOAL' as const,
      minute: 12,
      payload: {},
      voidedAt: null,
      occurredAt: new Date(),
      createdAt: new Date(),
    };
    const recordEventIdempotent = vi
      .fn()
      .mockResolvedValueOnce({
        event: eventRow,
        match: { ...ctx.match, homeScore: 2 },
        deduplicated: false,
      })
      .mockResolvedValueOnce({
        event: eventRow,
        match: { ...ctx.match, homeScore: 2 },
        deduplicated: true,
      });

    const repo = {
      findMatchContext: vi.fn().mockResolvedValue(ctx),
      getOrganizationMemberRole: vi.fn().mockResolvedValue('referee'),
      findMatchParticipants: vi.fn().mockResolvedValue({
        refereeName: null,
        homeTeam: { id: 'team-a', name: 'Team A' },
        awayTeam: { id: 'team-b', name: 'Team B' },
      }),
      recordEventIdempotent,
    } as unknown as MatchesRepository;

    const service = new MatchesService(repo, jobs, realtime);
    await service.recordEvent('m1', 'org-1', 'ref-1', {
      clientEventId: eventRow.clientEventId,
      type: 'GOAL',
      teamId: 'team-a',
      minute: 12,
    });
    await service.recordEvent('m1', 'org-1', 'ref-1', {
      clientEventId: eventRow.clientEventId,
      type: 'GOAL',
      teamId: 'team-a',
      minute: 12,
    });

    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'match.event_recorded',
        matchId: 'm1',
        homeScore: 2,
      }),
    );
  });
});
