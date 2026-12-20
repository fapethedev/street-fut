CREATE TYPE "public"."sport_category" AS ENUM('FOOTBALL', 'BASKETBALL', 'VOLLEYBALL', 'HANDBALL');--> statement-breakpoint
CREATE TYPE "public"."sport_variant" AS ENUM('football_11v11', 'futsal', 'beach_soccer', 'super_7', 'football_5v5', 'basketball_5v5', 'basketball_3v3', 'basketball_1v1', 'beach_volley', 'soft_volley', 'snow_volley', 'handball_7v7', 'beach_hand', 'handball_4v4', 'handball_11v11');--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'SUBSTITUTION' BEFORE 'PERIOD_START';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'TIMEOUT' BEFORE 'CUSTOM';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'FREE_THROW_1PT';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'FIELD_GOAL_2PT';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'THREE_POINTER_3PT';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'REBOUND';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'STEAL';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'BLOCK';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'PERSONAL_FOUL';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'TECHNICAL_FOUL';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'UNSPORTSMANLIKE_FOUL';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'POINT_SCORED';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'ACE';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'BLOCK_POINT';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'ATTACK_KILL';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'SERVICE_ERROR';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'SET_END';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'DOUBLE_GOAL_2PT';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'SEVEN_METER_SCORED';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'SEVEN_METER_MISSED';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'TWO_MINUTE_SUSPENSION';--> statement-breakpoint
ALTER TYPE "public"."match_event_type" ADD VALUE 'BLUE_CARD';--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "period_scores" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "sport_category" "sport_category" DEFAULT 'FOOTBALL' NOT NULL;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "sport_variant" "sport_variant" DEFAULT 'football_5v5' NOT NULL;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "rules_config" jsonb DEFAULT '{"scoringMode":"GOALS","periodsCount":2,"periodDurationMinutes":15,"targetScore":null,"setsToWin":null,"winByTwo":false,"tieBreakTargetScore":null,"allowDraw":true,"hasOvertime":false,"hasShootout":true,"startersCount":5,"maxSubstitutes":3,"pointsWin":3,"pointsDraw":1,"pointsLoss":0,"allowedEvents":["GOAL","ASSIST","PENALTY_SCORED","PENALTY_MISSED","OWN_GOAL","YELLOW_CARD","RED_CARD","SUBSTITUTION","PERIOD_START","PERIOD_END","MATCH_START","MATCH_END","TIMEOUT","CUSTOM"],"disciplinary":{"yellowCardsForSuspension":3,"directRedSuspensionMatches":1,"blueCardSuspensionMatches":null,"twoMinuteExclusionsForRed":null,"personalFoulsLimit":null}}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "tournaments_sport_category_idx" ON "tournaments" USING btree ("sport_category");--> statement-breakpoint
CREATE INDEX "tournaments_sport_variant_idx" ON "tournaments" USING btree ("sport_variant");