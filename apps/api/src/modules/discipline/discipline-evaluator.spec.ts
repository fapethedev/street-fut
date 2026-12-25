import { describe, expect, it } from 'vitest';
import { evaluateMatchDiscipline } from './discipline-evaluator.js';

describe('evaluateMatchDiscipline', () => {
  it('triggers automatic suspension for direct red card in football', () => {
    const proposals = evaluateMatchDiscipline({
      rules: {
        yellowCardsForSuspension: 3,
        directRedSuspensionMatches: 1,
        blueCardSuspensionMatches: null,
        twoMinuteExclusionsForRed: null,
        personalFoulsLimit: null,
      },
      matchEvents: [{ playerId: 'p1', type: 'RED_CARD' }],
      priorYellowCardCounts: new Map(),
    });

    expect(proposals).toEqual([
      { playerId: 'p1', matchesTotal: 1, reason: 'DIRECT_RED_CARD' },
    ]);
  });

  it('triggers 1-match suspension when cumulative yellow cards hit threshold (3rd yellow)', () => {
    const proposals = evaluateMatchDiscipline({
      rules: {
        yellowCardsForSuspension: 3,
        directRedSuspensionMatches: 1,
        blueCardSuspensionMatches: null,
        twoMinuteExclusionsForRed: null,
        personalFoulsLimit: null,
      },
      matchEvents: [
        { playerId: 'p1', type: 'YELLOW_CARD' },
        { playerId: 'p2', type: 'YELLOW_CARD' },
      ],
      priorYellowCardCounts: new Map([
        ['p1', 2], // crosses 3!
        ['p2', 1], // only 2 total
      ]),
    });

    expect(proposals).toEqual([
      { playerId: 'p1', matchesTotal: 1, reason: 'YELLOW_CARD_ACCUMULATION_3' },
    ]);
  });

  it('handles handball blue card and 3x 2-minute exclusions', () => {
    const proposals = evaluateMatchDiscipline({
      rules: {
        yellowCardsForSuspension: 3,
        directRedSuspensionMatches: 1,
        blueCardSuspensionMatches: 2,
        twoMinuteExclusionsForRed: 3,
        personalFoulsLimit: null,
      },
      matchEvents: [
        { playerId: 'h1', type: 'BLUE_CARD' },
        { playerId: 'h2', type: 'TWO_MINUTE_SUSPENSION' },
        { playerId: 'h2', type: 'TWO_MINUTE_SUSPENSION' },
        { playerId: 'h2', type: 'TWO_MINUTE_SUSPENSION' },
      ],
      priorYellowCardCounts: new Map(),
    });

    expect(proposals).toEqual([
      { playerId: 'h1', matchesTotal: 2, reason: 'BLUE_CARD' },
      { playerId: 'h2', matchesTotal: 1, reason: 'THREE_TWO_MIN_EXCLUSIONS_3' },
    ]);
  });

  it('does not trigger yellow suspension when rule threshold is null (basketball)', () => {
    const proposals = evaluateMatchDiscipline({
      rules: {
        yellowCardsForSuspension: null,
        directRedSuspensionMatches: 1,
        blueCardSuspensionMatches: null,
        twoMinuteExclusionsForRed: null,
        personalFoulsLimit: 5,
      },
      matchEvents: [
        { playerId: 'b1', type: 'YELLOW_CARD' },
        { playerId: 'b1', type: 'YELLOW_CARD' },
      ],
      priorYellowCardCounts: new Map([['b1', 5]]),
    });

    expect(proposals).toEqual([]);
  });
});
