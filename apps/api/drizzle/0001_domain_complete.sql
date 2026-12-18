CREATE TABLE "elo_history" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"match_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"rating_before" integer NOT NULL,
	"rating_after" integer NOT NULL,
	"delta" integer NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "elo_history_ratings_non_negative_check" CHECK ("elo_history"."rating_before" >= 0 AND "elo_history"."rating_after" >= 0)
);
--> statement-breakpoint
ALTER TABLE "matches" DROP CONSTRAINT "matches_distinct_teams_check";--> statement-breakpoint
ALTER TABLE "matches" ALTER COLUMN "home_team_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ALTER COLUMN "away_team_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "winner_team_id" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "leg" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "next_match_id" uuid;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "next_match_slot" text;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "is_double_round_robin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "elo_k_factor" integer DEFAULT 32 NOT NULL;--> statement-breakpoint
ALTER TABLE "elo_history" ADD CONSTRAINT "elo_history_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elo_history" ADD CONSTRAINT "elo_history_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elo_history" ADD CONSTRAINT "elo_history_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "elo_history_match_team_uidx" ON "elo_history" USING btree ("match_id","team_id");--> statement-breakpoint
CREATE INDEX "elo_history_tournament_team_recorded_idx" ON "elo_history" USING btree ("tournament_id","team_id","recorded_at");--> statement-breakpoint
CREATE INDEX "elo_history_match_id_idx" ON "elo_history" USING btree ("match_id");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_winner_team_id_teams_id_fk" FOREIGN KEY ("winner_team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_next_match_id_matches_id_fk" FOREIGN KEY ("next_match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "matches_tournament_round_slot_idx" ON "matches" USING btree ("tournament_id","round","bracket_slot");--> statement-breakpoint
CREATE INDEX "matches_winner_team_id_idx" ON "matches" USING btree ("winner_team_id");--> statement-breakpoint
CREATE INDEX "matches_next_match_id_idx" ON "matches" USING btree ("next_match_id");--> statement-breakpoint
CREATE UNIQUE INDEX "players_team_jersey_uidx" ON "players" USING btree ("team_id","jersey_number");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_leg_check" CHECK ("matches"."leg" IN (1, 2));--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_next_slot_check" CHECK ("matches"."next_match_slot" IS NULL OR "matches"."next_match_slot" IN ('HOME', 'AWAY'));--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_winner_participant_check" CHECK ("matches"."winner_team_id" IS NULL OR "matches"."winner_team_id" = "matches"."home_team_id" OR "matches"."winner_team_id" = "matches"."away_team_id");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_distinct_teams_check" CHECK ("matches"."home_team_id" IS NULL OR "matches"."away_team_id" IS NULL OR "matches"."home_team_id" <> "matches"."away_team_id");--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_elo_k_factor_positive_check" CHECK ("tournaments"."elo_k_factor" > 0);