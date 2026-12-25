import { getDefaultRulesForVariant } from '@street-fut/shared';
import { describe, expect, it } from 'vitest';
import { evaluateMvpVotingWindow } from './mvp-window.util.js';

describe('evaluateMvpVotingWindow', () => {
  const rules = getDefaultRulesForVariant('football_5v5'); // 2 x 15 min = 30 min -> opens at 20'

  it('keeps voting closed before kick-off and early in a live match', () => {
    const now = new Date('2026-12-25T12:10:00Z');
    expect(
      evaluateMvpVotingWindow({
        status: 'SCHEDULED',
        startedAt: null,
        finishedAt: null,
        homeScore: 0,
        awayScore: 0,
        periodScores: [],
        rulesConfig: rules,
        now,
      }),
    ).toMatchObject({ open: false, reason: 'NOT_STARTED' });

    expect(
      evaluateMvpVotingWindow({
        status: 'LIVE',
        startedAt: new Date('2026-12-25T12:00:00Z'),
        finishedAt: null,
        homeScore: 1,
        awayScore: 0,
        periodScores: [],
        rulesConfig: rules,
        now,
      }),
    ).toMatchObject({ open: false, reason: 'TOO_EARLY', opensInMinutes: 10 });
  });

  it('opens in the last 10 minutes of LIVE play and stays open 15 minutes after FINISHED', () => {
    const liveLate = evaluateMvpVotingWindow({
      status: 'LIVE',
      startedAt: new Date('2026-12-25T12:00:00Z'),
      finishedAt: null,
      homeScore: 2,
      awayScore: 1,
      periodScores: [],
      rulesConfig: rules,
      now: new Date('2026-12-25T12:22:00Z'),
    });
    expect(liveLate).toMatchObject({ open: true, reason: 'LIVE_FINAL_WINDOW' });

    const postMatchOpen = evaluateMvpVotingWindow({
      status: 'FINISHED',
      startedAt: new Date('2026-12-25T12:00:00Z'),
      finishedAt: new Date('2026-12-25T12:30:00Z'),
      homeScore: 2,
      awayScore: 1,
      periodScores: [],
      rulesConfig: rules,
      now: new Date('2026-12-25T12:40:00Z'),
    });
    expect(postMatchOpen).toMatchObject({
      open: true,
      reason: 'POST_MATCH_WINDOW',
    });

    const postMatchClosed = evaluateMvpVotingWindow({
      status: 'FINISHED',
      startedAt: new Date('2026-12-25T12:00:00Z'),
      finishedAt: new Date('2026-12-25T12:30:00Z'),
      homeScore: 2,
      awayScore: 1,
      periodScores: [],
      rulesConfig: rules,
      now: new Date('2026-12-25T12:50:00Z'),
    });
    expect(postMatchClosed).toMatchObject({
      open: false,
      reason: 'WINDOW_CLOSED',
    });
  });
});
