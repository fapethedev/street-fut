CREATE TYPE "public"."ai_provider" AS ENUM('deterministic', 'gemini', 'openai', 'ollama');--> statement-breakpoint
CREATE TYPE "public"."embedding_source_type" AS ENUM('MATCH_RECAP', 'COMMENTARY', 'MATCH_SUMMARY');--> statement-breakpoint
CREATE TABLE "apikey" (
	"id" text PRIMARY KEY NOT NULL,
	"config_id" text DEFAULT 'default' NOT NULL,
	"name" text,
	"start" text,
	"reference_id" text NOT NULL,
	"prefix" text,
	"key" text NOT NULL,
	"refill_interval" integer,
	"refill_amount" integer,
	"last_refill_at" timestamp with time zone,
	"enabled" boolean DEFAULT true,
	"rate_limit_enabled" boolean DEFAULT true,
	"rate_limit_time_window" integer DEFAULT 86400000,
	"rate_limit_max" integer DEFAULT 10,
	"request_count" integer DEFAULT 0,
	"remaining" integer,
	"last_request" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"permissions" text,
	"metadata" text
);
--> statement-breakpoint
CREATE TABLE "analytics_embeddings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"tournament_id" uuid NOT NULL,
	"match_id" uuid,
	"source_type" "embedding_source_type" NOT NULL,
	"source_id" text NOT NULL,
	"locale" "app_locale" DEFAULT 'fr' NOT NULL,
	"content_text" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"embedding" real[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "analytics_embeddings_dimensions_check" CHECK (cardinality("analytics_embeddings"."embedding") = 384)
);
--> statement-breakpoint
CREATE TABLE "match_mvp_votes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"match_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"voter_user_id" text,
	"voter_fingerprint" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_mvp_votes_voter_present_check" CHECK ("match_mvp_votes"."voter_user_id" IS NOT NULL OR "match_mvp_votes"."voter_fingerprint" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "match_predictions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"match_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"predicted_home_score" integer NOT NULL,
	"predicted_away_score" integer NOT NULL,
	"points_awarded" integer,
	"scored_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_predictions_scores_non_negative_check" CHECK ("match_predictions"."predicted_home_score" >= 0 AND "match_predictions"."predicted_away_score" >= 0),
	CONSTRAINT "match_predictions_points_non_negative_check" CHECK ("match_predictions"."points_awarded" IS NULL OR "match_predictions"."points_awarded" >= 0)
);
--> statement-breakpoint
CREATE TABLE "match_recaps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"match_id" uuid NOT NULL,
	"locale" "app_locale" NOT NULL,
	"headline" text NOT NULL,
	"summary" text NOT NULL,
	"highlights" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"provider" "ai_provider" DEFAULT 'deterministic' NOT NULL,
	"model_name" text DEFAULT 'deterministic-v1' NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "analytics_embeddings" ADD CONSTRAINT "analytics_embeddings_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_embeddings" ADD CONSTRAINT "analytics_embeddings_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_embeddings" ADD CONSTRAINT "analytics_embeddings_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_votes" ADD CONSTRAINT "match_mvp_votes_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_votes" ADD CONSTRAINT "match_mvp_votes_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_votes" ADD CONSTRAINT "match_mvp_votes_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_mvp_votes" ADD CONSTRAINT "match_mvp_votes_voter_user_id_user_id_fk" FOREIGN KEY ("voter_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_predictions" ADD CONSTRAINT "match_predictions_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_predictions" ADD CONSTRAINT "match_predictions_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_predictions" ADD CONSTRAINT "match_predictions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_recaps" ADD CONSTRAINT "match_recaps_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_recaps" ADD CONSTRAINT "match_recaps_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "apikey_config_id_idx" ON "apikey" USING btree ("config_id");--> statement-breakpoint
CREATE INDEX "apikey_reference_id_idx" ON "apikey" USING btree ("reference_id");--> statement-breakpoint
CREATE INDEX "apikey_key_idx" ON "apikey" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_embeddings_source_uidx" ON "analytics_embeddings" USING btree ("source_type","source_id","locale");--> statement-breakpoint
CREATE INDEX "analytics_embeddings_tournament_idx" ON "analytics_embeddings" USING btree ("tournament_id","locale");--> statement-breakpoint
CREATE INDEX "analytics_embeddings_org_idx" ON "analytics_embeddings" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "analytics_embeddings_match_idx" ON "analytics_embeddings" USING btree ("match_id");--> statement-breakpoint
CREATE UNIQUE INDEX "match_mvp_votes_match_user_uidx" ON "match_mvp_votes" USING btree ("match_id","voter_user_id") WHERE "match_mvp_votes"."voter_user_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "match_mvp_votes_match_fingerprint_uidx" ON "match_mvp_votes" USING btree ("match_id","voter_fingerprint") WHERE "match_mvp_votes"."voter_fingerprint" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "match_mvp_votes_match_player_idx" ON "match_mvp_votes" USING btree ("match_id","player_id");--> statement-breakpoint
CREATE INDEX "match_mvp_votes_tournament_idx" ON "match_mvp_votes" USING btree ("tournament_id");--> statement-breakpoint
CREATE INDEX "match_mvp_votes_player_idx" ON "match_mvp_votes" USING btree ("player_id");--> statement-breakpoint
CREATE UNIQUE INDEX "match_predictions_match_user_uidx" ON "match_predictions" USING btree ("match_id","user_id");--> statement-breakpoint
CREATE INDEX "match_predictions_tournament_user_idx" ON "match_predictions" USING btree ("tournament_id","user_id");--> statement-breakpoint
CREATE INDEX "match_predictions_match_id_idx" ON "match_predictions" USING btree ("match_id");--> statement-breakpoint
CREATE INDEX "match_predictions_user_id_idx" ON "match_predictions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "match_recaps_match_locale_uidx" ON "match_recaps" USING btree ("match_id","locale");--> statement-breakpoint
CREATE INDEX "match_recaps_tournament_idx" ON "match_recaps" USING btree ("tournament_id");--> statement-breakpoint
CREATE INDEX "match_recaps_match_id_idx" ON "match_recaps" USING btree ("match_id");