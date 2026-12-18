import { describe, expect, it } from 'vitest';
import { computeEloUpdate } from './elo.js';

describe('computeEloUpdate', () => {
  it('awards K/2 points for an evenly matched win', () => {
    const result = computeEloUpdate({
      homeRating: 1000,
      awayRating: 1000,
      homeScore: 2,
      awayScore: 1,
      kFactor: 32,
    });

    expect(result.homeRatingAfter).toBe(1016);
    expect(result.awayRatingAfter).toBe(984);
    expect(result.homeDelta).toBe(16);
    expect(result.awayDelta).toBe(-16);
  });

  it('produces zero delta on a draw between equal ratings', () => {
    const result = computeEloUpdate({
      homeRating: 1200,
      awayRating: 1200,
      homeScore: 1,
      awayScore: 1,
    });

    expect(result.homeDelta).toBe(0);
    expect(result.awayDelta).toBe(0);
  });

  it('rewards upsets more heavily than expected wins', () => {
    const upset = computeEloUpdate({
      homeRating: 900,
      awayRating: 1300,
      homeScore: 3,
      awayScore: 0,
      kFactor: 32,
    });
    const expected = computeEloUpdate({
      homeRating: 1300,
      awayRating: 900,
      homeScore: 3,
      awayScore: 0,
      kFactor: 32,
    });

    expect(upset.homeDelta).toBeGreaterThan(expected.homeDelta);
    expect(upset.homeDelta).toBeGreaterThan(25);
    expect(expected.homeDelta).toBeLessThan(6);
  });

  it('clamps ratings at 0 and rejects invalid inputs', () => {
    const low = computeEloUpdate({
      homeRating: 5,
      awayRating: 5,
      homeScore: 0,
      awayScore: 2,
      kFactor: 32,
    });
    expect(low.homeRatingAfter).toBe(0);
    expect(low.homeDelta).toBe(-5);

    expect(() =>
      computeEloUpdate({
        homeRating: 1000,
        awayRating: 1000,
        homeScore: -1,
        awayScore: 0,
      }),
    ).toThrow();
    expect(() =>
      computeEloUpdate({
        homeRating: 1000,
        awayRating: 1000,
        homeScore: 1,
        awayScore: 0,
        kFactor: 0,
      }),
    ).toThrow();
  });
});
