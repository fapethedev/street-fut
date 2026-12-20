import { getDefaultRulesForVariant } from '@street-fut/shared';
import { describe, expect, it } from 'vitest';
import {
  applyOptimisticEvent,
  applyOptimisticVoidEvent,
  computeElapsedMinutes,
  type MatchDetail,
} from './referee-optimistic';

function makeMatch(): MatchDetail {
  return {
    id: 'm1',
    tournamentId: 't1',
    tournamentName: 'Street Cup',
    tournamentSlug: 'street-cup',
    tournamentFormat: 'LEAGUE',
    sportCategory: 'FOOTBALL',
    sportVariant: 'football_5v5',
    rulesConfig: getDefaultRulesForVariant('football_5v5'),
    homeTeamId: 'team-h',
    awayTeamId: 'team-a',
    winnerTeamId: null,
    refereeUserId: 'ref-1',
    refereeName: 'Alex Martin',
    round: 1,
    leg: 1,
    bracketSlot: null,
    nextMatchId: null,
    nextMatchSlot: null,
    status: 'LIVE',
    homeScore: 0,
    awayScore: 0,
    periodScores: [],
    scheduledAt: null,
    startedAt: '2026-12-18T12:00:00.000Z',
    finishedAt: null,
    createdAt: '2026-12-18T11:00:00.000Z',
    updatedAt: '2026-12-18T12:00:00.000Z',
    homeTeam: { id: 'team-h', name: 'FC Home', shortName: 'HOM', players: [] },
    awayTeam: { id: 'team-a', name: 'FC Away', shortName: 'AWY', players: [] },
    events: [],
  };
}

describe('referee optimistic helpers', () => {
  it('computes score accurately for GOAL, PENALTY_SCORED, OWN_GOAL and VOID', () => {
    let match = makeMatch();

    match = applyOptimisticEvent(match, {
      clientEventId: '00000000-0000-4000-8000-000000000001',
      type: 'GOAL',
      teamId: 'team-h',
      minute: 10,
    });
    expect(match.homeScore).toBe(1);
    expect(match.awayScore).toBe(0);

    // Duplicate clientEventId is idempotent
    match = applyOptimisticEvent(match, {
      clientEventId: '00000000-0000-4000-8000-000000000001',
      type: 'GOAL',
      teamId: 'team-h',
      minute: 10,
    });
    expect(match.events).toHaveLength(1);
    expect(match.homeScore).toBe(1);

    // Own goal by home team awards a goal to away team
    match = applyOptimisticEvent(match, {
      clientEventId: '00000000-0000-4000-8000-000000000002',
      type: 'OWN_GOAL',
      teamId: 'team-h',
      minute: 22,
    });
    expect(match.homeScore).toBe(1);
    expect(match.awayScore).toBe(1);

    // Penalty scored by away team
    match = applyOptimisticEvent(match, {
      clientEventId: '00000000-0000-4000-8000-000000000003',
      type: 'PENALTY_SCORED',
      teamId: 'team-a',
      minute: 35,
    });
    expect(match.homeScore).toBe(1);
    expect(match.awayScore).toBe(2);

    // Voiding the first goal brings home score back to 0
    match = applyOptimisticVoidEvent(
      match,
      'optimistic:00000000-0000-4000-8000-000000000001',
    );
    expect(match.homeScore).toBe(0);
    expect(match.awayScore).toBe(2);
  });

  it('computes basketball 3v3 optimistic points (+2 / +3) accurately', () => {
    let match: MatchDetail = {
      ...makeMatch(),
      sportCategory: 'BASKETBALL',
      sportVariant: 'basketball_3v3',
      rulesConfig: getDefaultRulesForVariant('basketball_3v3'),
    };
    match = applyOptimisticEvent(match, {
      clientEventId: '00000000-0000-4000-8000-000000000011',
      type: 'THREE_POINTER_3PT',
      teamId: 'team-h',
      minute: 2,
    });
    match = applyOptimisticEvent(match, {
      clientEventId: '00000000-0000-4000-8000-000000000012',
      type: 'FIELD_GOAL_2PT',
      teamId: 'team-a',
      minute: 3,
    });
    expect(match.homeScore).toBe(3);
    expect(match.awayScore).toBe(2);
  });

  it('computes elapsed match minute safely clamped to 1..180', () => {
    const start = '2026-12-18T12:00:00.000Z';
    const twentyFiveMinsLater = new Date('2026-12-18T12:24:30.000Z').getTime();
    expect(computeElapsedMinutes(start, twentyFiveMinsLater)).toBe(25);
    expect(computeElapsedMinutes(null, twentyFiveMinsLater)).toBe(1);
  });
});
