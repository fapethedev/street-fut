import { describe, expect, it } from 'vitest';
import { generateKnockoutBracket } from './knockout-bracket.js';

describe('generateKnockoutBracket', () => {
  it.each([2, 3, 4, 5, 6, 8, 9, 12, 16])(
    'always emits exactly n - 1 matches with valid wiring for %i teams',
    (count) => {
      const teams = Array.from({ length: count }, (_, i) => ({
        id: `team-${i + 1}`,
        seed: i + 1,
      }));
      const bracket = generateKnockoutBracket(teams);

      expect(bracket).toHaveLength(count - 1);

      const finals = bracket.filter((m) => m.nextMatchIndex === null);
      expect(finals).toHaveLength(1);

      // Every initial team appears exactly once across the bracket's pre-filled slots
      const placedTeams: string[] = [];
      for (const m of bracket) {
        if (m.homeTeamId) placedTeams.push(m.homeTeamId);
        if (m.awayTeamId) placedTeams.push(m.awayTeamId);
        if (m.homeTeamId && m.awayTeamId) {
          expect(m.homeTeamId).not.toBe(m.awayTeamId);
        }
        if (m.nextMatchIndex !== null) {
          const parent = bracket[m.nextMatchIndex];
          expect(parent).toBeDefined();
          expect(parent!.round).toBe(m.round + 1);
          expect(['HOME', 'AWAY']).toContain(m.nextMatchSlot);
        }
      }

      expect(placedTeams.sort()).toEqual(teams.map((t) => t.id).sort());
    },
  );

  it('places #1 and #2 seeds on opposite halves of an 8-team bracket', () => {
    const teams = Array.from({ length: 8 }, (_, i) => ({
      id: `seed-${i + 1}`,
      seed: i + 1,
    }));
    const bracket = generateKnockoutBracket(teams);
    const round1 = bracket.filter((m) => m.round === 1);

    expect(round1.map((m) => [m.homeTeamId, m.awayTeamId])).toEqual([
      ['seed-1', 'seed-8'],
      ['seed-4', 'seed-5'],
      ['seed-2', 'seed-7'],
      ['seed-3', 'seed-6'],
    ]);

    // Seed 1 feeds SF1, Seed 2 feeds SF2 -> cannot meet before final
    expect(round1[0]!.nextMatchIndex).not.toBe(round1[2]!.nextMatchIndex);
  });

  it('auto-promotes top seeds on BYEs for 5 teams', () => {
    const teams = Array.from({ length: 5 }, (_, i) => ({
      id: `seed-${i + 1}`,
      seed: i + 1,
    }));
    const bracket = generateKnockoutBracket(teams);

    expect(bracket).toHaveLength(4);
    const round1 = bracket.filter((m) => m.round === 1);
    const round2 = bracket.filter((m) => m.round === 2);

    // Only seed 4 vs seed 5 plays in round 1; seeds 1, 2, 3 get BYEs to round 2
    expect(round1).toHaveLength(1);
    expect([round1[0]!.homeTeamId, round1[0]!.awayTeamId]).toEqual([
      'seed-4',
      'seed-5',
    ]);
    expect(round2).toHaveLength(2);
    expect(round2[0]!.homeTeamId).toBe('seed-1');
    expect(round2[0]!.awayTeamId).toBeNull();
    expect(round2[1]!.homeTeamId).toBe('seed-2');
    expect(round2[1]!.awayTeamId).toBe('seed-3');
  });

  it('rejects fewer than 2 teams or duplicate IDs', () => {
    expect(() => generateKnockoutBracket([{ id: 'only' }])).toThrow();
    expect(() =>
      generateKnockoutBracket([{ id: 'dup' }, { id: 'dup' }]),
    ).toThrow();
  });
});
