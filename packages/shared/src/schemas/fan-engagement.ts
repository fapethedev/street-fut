import { z } from 'zod';

export const PICKEM_EXACT_SCORE_POINTS = 3;
export const PICKEM_CORRECT_OUTCOME_POINTS = 1;
export const MVP_VOTING_WINDOW_LAST_MINUTES = 10;
export const MVP_VOTING_POST_FINISH_MINUTES = 15;

export const upsertPredictionSchema = z.object({
  predictedHomeScore: z.coerce.number().int().min(0).max(500),
  predictedAwayScore: z.coerce.number().int().min(0).max(500),
});
export type UpsertPredictionInput = z.infer<typeof upsertPredictionSchema>;

export const castMvpVoteSchema = z.object({
  playerId: z.uuid(),
  voterFingerprint: z.string().trim().min(8).max(128).optional(),
});
export type CastMvpVoteInput = z.infer<typeof castMvpVoteSchema>;

export function scorePickemPrediction(
  predictedHome: number,
  predictedAway: number,
  actualHome: number,
  actualAway: number,
): number {
  if (predictedHome === actualHome && predictedAway === actualAway) {
    return PICKEM_EXACT_SCORE_POINTS;
  }
  const predDiff = Math.sign(predictedHome - predictedAway);
  const actualDiff = Math.sign(actualHome - actualAway);
  if (predDiff === actualDiff) {
    return PICKEM_CORRECT_OUTCOME_POINTS;
  }
  return 0;
}
