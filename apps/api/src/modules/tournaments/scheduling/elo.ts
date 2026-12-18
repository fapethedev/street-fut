export interface EloCalculationInput {
  homeRating: number;
  awayRating: number;
  homeScore: number;
  awayScore: number;
  kFactor?: number;
}

export interface EloCalculationResult {
  homeRatingBefore: number;
  awayRatingBefore: number;
  homeRatingAfter: number;
  awayRatingAfter: number;
  homeDelta: number;
  awayDelta: number;
}

/**
 * Computes updated integer ELO ratings for a completed match.
 * Ratings are clamped at 0 to satisfy PostgreSQL `CHECK (elo_rating >= 0)`.
 */
export function computeEloUpdate(
  input: EloCalculationInput,
): EloCalculationResult {
  const kFactor = input.kFactor ?? 32;
  if (kFactor <= 0) {
    throw new Error('ELO K-factor must be positive');
  }
  if (input.homeScore < 0 || input.awayScore < 0) {
    throw new Error('Scores must be non-negative');
  }

  const expectedHome =
    1 / (1 + 10 ** ((input.awayRating - input.homeRating) / 400));
  const expectedAway = 1 - expectedHome;

  const actualHome =
    input.homeScore > input.awayScore
      ? 1
      : input.homeScore === input.awayScore
        ? 0.5
        : 0;
  const actualAway = 1 - actualHome;

  const rawHomeAfter = Math.round(
    input.homeRating + kFactor * (actualHome - expectedHome),
  );
  const rawAwayAfter = Math.round(
    input.awayRating + kFactor * (actualAway - expectedAway),
  );

  const homeRatingAfter = Math.max(0, rawHomeAfter);
  const awayRatingAfter = Math.max(0, rawAwayAfter);

  return {
    homeRatingBefore: input.homeRating,
    awayRatingBefore: input.awayRating,
    homeRatingAfter,
    awayRatingAfter,
    homeDelta: homeRatingAfter - input.homeRating,
    awayDelta: awayRatingAfter - input.awayRating,
  };
}
