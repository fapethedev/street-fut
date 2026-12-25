CREATE TYPE "public"."archive_scope" AS ENUM('TOURNAMENT', 'SEASON');--> statement-breakpoint
CREATE TYPE "public"."archive_status" AS ENUM('PENDING', 'READY', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."season_status" AS ENUM('ACTIVE', 'ARCHIVED');--> statement-breakpoint
CREATE TABLE "season_archives" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"season_id" uuid,
	"tournament_id" uuid,
	"scope" "archive_scope" NOT NULL,
	"locale" "app_locale" DEFAULT 'fr' NOT NULL,
	"status" "archive_status" DEFAULT 'PENDING' NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text DEFAULT 'application/zip' NOT NULL,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"storage_driver" text DEFAULT 'postgres' NOT NULL,
	"storage_key" text,
	"sha256" text,
	"summary_snapshot" jsonb,
	"content" "bytea",
	"error_message" text,
	"requested_by_user_id" text,
	"generated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "season_archives_size_non_negative_check" CHECK ("season_archives"."size_bytes" >= 0),
	CONSTRAINT "season_archives_scope_target_check" CHECK (("season_archives"."scope" = 'TOURNAMENT' AND "season_archives"."tournament_id" IS NOT NULL) OR ("season_archives"."scope" = 'SEASON' AND "season_archives"."season_id" IS NOT NULL)),
	CONSTRAINT "season_archives_pg_ready_content_check" CHECK ("season_archives"."storage_driver" <> 'postgres' OR "season_archives"."status" <> 'READY' OR "season_archives"."content" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"status" "season_status" DEFAULT 'ACTIVE' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seasons_dates_order_check" CHECK ("seasons"."ends_at" IS NULL OR "seasons"."starts_at" IS NULL OR "seasons"."ends_at" >= "seasons"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "season_id" uuid;--> statement-breakpoint
ALTER TABLE "season_archives" ADD CONSTRAINT "season_archives_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_archives" ADD CONSTRAINT "season_archives_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_archives" ADD CONSTRAINT "season_archives_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_archives" ADD CONSTRAINT "season_archives_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "season_archives_org_created_idx" ON "season_archives" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "season_archives_season_id_idx" ON "season_archives" USING btree ("season_id");--> statement-breakpoint
CREATE INDEX "season_archives_tournament_id_idx" ON "season_archives" USING btree ("tournament_id");--> statement-breakpoint
CREATE INDEX "season_archives_status_idx" ON "season_archives" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "seasons_org_slug_uidx" ON "seasons" USING btree ("organization_id","slug");--> statement-breakpoint
CREATE INDEX "seasons_org_status_idx" ON "seasons" USING btree ("organization_id","status");--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tournaments_season_id_idx" ON "tournaments" USING btree ("season_id");