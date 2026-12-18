import { describe, expect, it } from 'vitest';
import { generateRoundRobinSchedule } from './round-robin.js';

describe('generateRoundRobinSchedule', () => {
  it.each([2, 3, 4, 5, 6, 8])(
    'generates a valid single round-robin for %i teams',
    (count) => {
      const teams = Array.from({ length: count }, (_, i) => `team-${i + 1}`);
      const matches = generateRoundRobinSchedule(teams);

      expect(matches).toHaveLength((count * (count - 1)) / 2);

      const unorderedPairs = new Set<string>();
      const roundAppearances = new Map<number, Set<string>>();

      for (const m of matches) {
        expect(m.leg).toBe(1);
        expect(m.homeTeamId).not.toBe(m.awayTeamId);

        const pairKey = [m.homeTeamId, m.awayTeamId].sort().join('::');
        expect(unorderedPairs.has(pairKey)).toBe(false);
        unorderedPairs.add(pairKey);

        const seenInRound = roundAppearances.get(m.round) ?? new Set<string>();
        expect(seenInRound.has(m.homeTeamId)).toBe(false);
        expect(seenInRound.has(m.awayTeamId)).toBe(false);
        seenInRound.add(m.homeTeamId);
        seenInRound.add(m.awayTeamId);
        roundAppearances.set(m.round, seenInRound);
      }

      expect(unorderedPairs.size).toBe((count * (count - 1)) / 2);
    },
  );

  it('generates home and away legs in double round-robin', () => {
    const teams = ['A', 'B', 'C', 'D', 'E'];
    const matches = generateRoundRobinSchedule(teams, {
      doubleRoundRobin: true,
    });

    expect(matches).toHaveLength(teams.length * (teams.length - 1));

    const directedPairs = new Set<string>();
    for (const m of matches) {
      const key = `${m.homeTeamId}->${m.awayTeamId}`;
      expect(directedPairs.has(key)).toBe(false);
      directedPairs.add(key);
    }

    expect(directedPairs.size).toBe(20);
    expect(matches.filter((m) => m.leg === 1)).toHaveLength(10);
    expect(matches.filter((m) => m.leg === 2)).toHaveLength(10);
  });

  it('rejects fewer than 2 teams or duplicate team IDs', () => {
    expect(() => generateRoundRobinSchedule(['only-one'])).toThrow();
    expect(() => generateRoundRobinSchedule(['A', 'A'])).toThrow();
  });
});
