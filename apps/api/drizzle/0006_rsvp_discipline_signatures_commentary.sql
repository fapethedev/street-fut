CREATE TYPE "public"."commentary_kind" AS ENUM('TEXT', 'TACTICAL_SUB', 'PHOTO', 'HIGHLIGHT');--> statement-breakpoint
CREATE TYPE "public"."lineup_role" AS ENUM('STARTER', 'SUBSTITUTE');--> statement-breakpoint
CREATE TYPE "public"."player_availability_status" AS ENUM('AVAILABLE', 'INJURED', 'UNAVAILABLE', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."rsvp_status" AS ENUM('PENDING', 'CONFIRMED', 'DECLINED');--> statement-breakpoint
CREATE TYPE "public"."signature_role" AS ENUM('HOME_CAPTAIN', 'AWAY_CAPTAIN', 'REFEREE');--> statement-breakpoint
CREATE TABLE "match_commentary" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"match_id" uuid NOT NULL,
	"author_user_id" text NOT NULL,
	"kind" "commentary_kind" DEFAULT 'TEXT' NOT NULL,
	"content" text NOT NULL,
	"minute" integer,
	"media_asset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_commentary_minute_non_negative_check" CHECK ("match_commentary"."minute" IS NULL OR "match_commentary"."minute" >= 0)
);
--> statement-breakpoint
CREATE TABLE "match_lineups" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"match_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"role" "lineup_role" DEFAULT 'STARTER' NOT NULL,
	"confirmed_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_rsvps" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"match_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"status" "rsvp_status" DEFAULT 'PENDING' NOT NULL,
	"note" text,
	"responded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "match_signatures" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"match_id" uuid NOT NULL,
	"signer_role" "signature_role" NOT NULL,
	"signer_user_id" text,
	"signer_name" text NOT NULL,
	"signature_png" "bytea" NOT NULL,
	"score_sha256" text NOT NULL,
	"signed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_signatures_png_size_check" CHECK (octet_length("match_signatures"."signature_png") > 0 AND octet_length("match_signatures"."signature_png") <= 262144)
);
--> statement-breakpoint
CREATE TABLE "player_suspensions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"source_match_id" uuid,
	"reason" text NOT NULL,
	"matches_total" integer DEFAULT 1 NOT NULL,
	"matches_served" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "player_suspensions_matches_bounds_check" CHECK ("player_suspensions"."matches_total" >= 1 AND "player_suspensions"."matches_served" >= 0 AND "player_suspensions"."matches_served" <= "player_suspensions"."matches_total")
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "availability_status" "player_availability_status" DEFAULT 'AVAILABLE' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "availability_note" text;--> statement-breakpoint
ALTER TABLE "match_commentary" ADD CONSTRAINT "match_commentary_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_commentary" ADD CONSTRAINT "match_commentary_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_commentary" ADD CONSTRAINT "match_commentary_media_asset_id_media_assets_id_fk" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_lineups" ADD CONSTRAINT "match_lineups_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_lineups" ADD CONSTRAINT "match_lineups_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_lineups" ADD CONSTRAINT "match_lineups_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_lineups" ADD CONSTRAINT "match_lineups_confirmed_by_user_id_user_id_fk" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_rsvps" ADD CONSTRAINT "match_rsvps_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_rsvps" ADD CONSTRAINT "match_rsvps_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_signatures" ADD CONSTRAINT "match_signatures_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_signatures" ADD CONSTRAINT "match_signatures_signer_user_id_user_id_fk" FOREIGN KEY ("signer_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_suspensions" ADD CONSTRAINT "player_suspensions_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_suspensions" ADD CONSTRAINT "player_suspensions_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_suspensions" ADD CONSTRAINT "player_suspensions_source_match_id_matches_id_fk" FOREIGN KEY ("source_match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_commentary_match_created_idx" ON "match_commentary" USING btree ("match_id","created_at");--> statement-breakpoint
CREATE INDEX "match_commentary_author_idx" ON "match_commentary" USING btree ("author_user_id");--> statement-breakpoint
CREATE INDEX "match_commentary_media_idx" ON "match_commentary" USING btree ("media_asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "match_lineups_match_player_uidx" ON "match_lineups" USING btree ("match_id","player_id");--> statement-breakpoint
CREATE INDEX "match_lineups_match_team_idx" ON "match_lineups" USING btree ("match_id","team_id");--> statement-breakpoint
CREATE INDEX "match_lineups_player_id_idx" ON "match_lineups" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "match_lineups_confirmed_by_idx" ON "match_lineups" USING btree ("confirmed_by_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "match_rsvps_match_player_uidx" ON "match_rsvps" USING btree ("match_id","player_id");--> statement-breakpoint
CREATE INDEX "match_rsvps_match_id_idx" ON "match_rsvps" USING btree ("match_id");--> statement-breakpoint
CREATE INDEX "match_rsvps_player_id_idx" ON "match_rsvps" USING btree ("player_id");--> statement-breakpoint
CREATE UNIQUE INDEX "match_signatures_match_role_uidx" ON "match_signatures" USING btree ("match_id","signer_role");--> statement-breakpoint
CREATE INDEX "match_signatures_match_id_idx" ON "match_signatures" USING btree ("match_id");--> statement-breakpoint
CREATE INDEX "match_signatures_signer_user_idx" ON "match_signatures" USING btree ("signer_user_id");--> statement-breakpoint
CREATE INDEX "player_suspensions_tournament_active_idx" ON "player_suspensions" USING btree ("tournament_id","active");--> statement-breakpoint
CREATE INDEX "player_suspensions_player_active_idx" ON "player_suspensions" USING btree ("player_id","active");--> statement-breakpoint
CREATE INDEX "player_suspensions_source_match_idx" ON "player_suspensions" USING btree ("source_match_id");--> statement-breakpoint
CREATE INDEX "players_availability_idx" ON "players" USING btree ("availability_status");