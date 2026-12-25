import { describe, expect, it } from 'vitest';
import { SPORT_VARIANTS } from './constants.js';
import {
  SPORT_PRESETS,
  getDefaultRulesForVariant,
  mergeSportRules,
  resolveSportCategoryFromVariant,
} from './presets.js';
import { computeMatchScoreFromEvents } from './scoring.js';

describe('multi-sport presets & scoring engine', () => {
  it('defines all 15 requested sport variants across 4 categories', () => {
    expect(SPORT_PRESETS).toHaveLength(15);
    const variants = SPORT_PRESETS.map((p) => p.variant);
    expect(new Set(variants)).toEqual(new Set(SPORT_VARIANTS));
    expect(resolveSportCategoryFromVariant('football_11v11')).toBe('FOOTBALL');
    expect(resolveSportCategoryFromVariant('futsal')).toBe('FOOTBALL');
    expect(resolveSportCategoryFromVariant('beach_soccer')).toBe('FOOTBALL');
    expect(resolveSportCategoryFromVariant('super_7')).toBe('FOOTBALL');
    expect(resolveSportCategoryFromVariant('football_5v5')).toBe('FOOTBALL');
    expect(resolveSportCategoryFromVariant('basketball_5v5')).toBe('BASKETBALL');
    expect(resolveSportCategoryFromVariant('basketball_3v3')).toBe('BASKETBALL');
    expect(resolveSportCategoryFromVariant('basketball_1v1')).toBe('BASKETBALL');
    expect(resolveSportCategoryFromVariant('beach_volley')).toBe('VOLLEYBALL');
    expect(resolveSportCategoryFromVariant('soft_volley')).toBe('VOLLEYBALL');
    expect(resolveSportCategoryFromVariant('snow_volley')).toBe('VOLLEYBALL');
    expect(resolveSportCategoryFromVariant('handball_7v7')).toBe('HANDBALL');
    expect(resolveSportCategoryFromVariant('beach_hand')).toBe('HANDBALL');
    expect(resolveSportCategoryFromVariant('handball_4v4')).toBe('HANDBALL');
    expect(resolveSportCategoryFromVariant('handball_11v11')).toBe('HANDBALL');
  });

  it('computes Basketball 3v3 points (+1/+2/+3) and ignores voided events', () => {
    const rules = getDefaultRulesForVariant('basketball_3v3');
    const score = computeMatchScoreFromEvents(
      [
        { type: 'FIELD_GOAL_2PT', teamId: 'home' },
        { type: 'THREE_POINTER_3PT', teamId: 'home' },
        { type: 'FREE_THROW_1PT', teamId: 'away' },
        {
          type: 'THREE_POINTER_3PT',
          teamId: 'away',
          voidedAt: '2026-12-20T12:00:00Z',
        },
      ],
      'home',
      'away',
      rules,
    );

    expect(score.homeScore).toBe(5);
    expect(score.awayScore).toBe(1);
    expect(score.periodScores).toEqual([
      { period: 1, home: 5, away: 1, completed: false },
    ]);
  });

  it('computes Beach Volleyball sets with win-by-2 enforcement and tie-break', () => {
    const rules = mergeSportRules('beach_volley', {
      targetScore: 3,
      tieBreakTargetScore: 5,
      winByTwo: true,
    });

    const events = [
      // Set 1: Home wins 4-2 (deuce at 2-2 -> 3-2 not enough -> 4-2 closes set!)
      { type: 'POINT_SCORED' as const, teamId: 'home' },
      { type: 'ACE' as const, teamId: 'home' },
      { type: 'BLOCK_POINT' as const, teamId: 'away' },
      { type: 'SERVICE_ERROR' as const, teamId: 'home' }, // credits away (2-2)
      { type: 'ATTACK_KILL' as const, teamId: 'home' }, // 3-2 (winByTwo -> still open)
      { type: 'ACE' as const, teamId: 'home' }, // 4-2 -> Set 1 closed!
      // Set 2: Away wins 3-0
      { type: 'POINT_SCORED' as const, teamId: 'away' },
      { type: 'POINT_SCORED' as const, teamId: 'away' },
      { type: 'POINT_SCORED' as const, teamId: 'away' },
      // Set 3 (tie-break to 5, win by 2): Home wins 5-0
      { type: 'ACE' as const, teamId: 'home' },
      { type: 'BLOCK_POINT' as const, teamId: 'home' },
      { type: 'ATTACK_KILL' as const, teamId: 'home' },
      { type: 'POINT_SCORED' as const, teamId: 'home' },
      { type: 'ACE' as const, teamId: 'home' },
    ];

    const score = computeMatchScoreFromEvents(events, 'home', 'away', rules);
    expect(score.homeScore).toBe(2);
    expect(score.awayScore).toBe(1);
    expect(score.periodScores).toEqual([
      { period: 1, home: 4, away: 2, completed: true },
      { period: 2, home: 0, away: 3, completed: true },
      { period: 3, home: 5, away: 0, completed: true },
    ]);
  });

  it('computes Beach Handball 2-point spectacular goals across sets', () => {
    const rules = getDefaultRulesForVariant('beach_hand');
    const score = computeMatchScoreFromEvents(
      [
        { type: 'DOUBLE_GOAL_2PT', teamId: 'home' },
        { type: 'GOAL', teamId: 'away' },
        { type: 'SET_END', teamId: null },
        { type: 'DOUBLE_GOAL_2PT', teamId: 'home' },
        { type: 'SET_END', teamId: null },
      ],
      'home',
      'away',
      rules,
    );

    expect(score.homeScore).toBe(2);
    expect(score.awayScore).toBe(0);
    expect(score.periodScores).toEqual([
      { period: 1, home: 2, away: 1, completed: true },
      { period: 2, home: 2, away: 0, completed: true },
    ]);
  });
});
