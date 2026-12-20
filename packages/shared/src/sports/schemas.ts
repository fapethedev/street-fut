import { z } from 'zod';
import { matchEventTypeSchema } from '../schemas/common.js';
import {
  SCORING_MODES,
  SPORT_CATEGORIES,
  SPORT_VARIANTS,
} from './constants.js';

export const sportCategorySchema = z.enum(SPORT_CATEGORIES);
export const sportVariantSchema = z.enum(SPORT_VARIANTS);
export const scoringModeSchema = z.enum(SCORING_MODES);

export const disciplinaryRulesSchema = z.object({
  yellowCardsForSuspension: z.number().int().min(1).max(10).nullable(),
  directRedSuspensionMatches: z.number().int().min(1).max(10).default(1),
  blueCardSuspensionMatches: z.number().int().min(1).max(10).nullable(),
  twoMinuteExclusionsForRed: z.number().int().min(1).max(5).nullable(),
  personalFoulsLimit: z.number().int().min(1).max(10).nullable(),
});
export type DisciplinaryRules = z.infer<typeof disciplinaryRulesSchema>;

export const sportRulesConfigSchema = z.object({
  scoringMode: scoringModeSchema,
  periodsCount: z.number().int().min(1).max(5),
  periodDurationMinutes: z.number().int().min(1).max(60).nullable(),
  targetScore: z.number().int().min(1).max(200).nullable(),
  setsToWin: z.number().int().min(1).max(3).nullable(),
  winByTwo: z.boolean().default(false),
  tieBreakTargetScore: z.number().int().min(5).max(50).nullable(),
  allowDraw: z.boolean(),
  hasOvertime: z.boolean(),
  hasShootout: z.boolean(),
  startersCount: z.number().int().min(1).max(15),
  maxSubstitutes: z.number().int().min(0).max(20),
  pointsWin: z.number().int().min(0).max(10),
  pointsDraw: z.number().int().min(0).max(10),
  pointsLoss: z.number().int().min(0).max(10),
  allowedEvents: z.array(matchEventTypeSchema).min(1),
  disciplinary: disciplinaryRulesSchema,
});
export type SportRulesConfig = z.infer<typeof sportRulesConfigSchema>;

export const sportRulesConfigPatchSchema = sportRulesConfigSchema
  .omit({ disciplinary: true })
  .partial()
  .extend({
    disciplinary: disciplinaryRulesSchema.partial().optional(),
  });
export type SportRulesConfigPatch = z.infer<typeof sportRulesConfigPatchSchema>;

export const periodScoreSchema = z.object({
  period: z.number().int().min(1),
  home: z.number().int().min(0),
  away: z.number().int().min(0),
  completed: z.boolean(),
});
export type PeriodScore = z.infer<typeof periodScoreSchema>;

export const sportPresetSchema = z.object({
  category: sportCategorySchema,
  variant: sportVariantSchema,
  labelFr: z.string(),
  labelEn: z.string(),
  descriptionFr: z.string(),
  descriptionEn: z.string(),
  rules: sportRulesConfigSchema,
});
export type SportPreset = z.infer<typeof sportPresetSchema>;
