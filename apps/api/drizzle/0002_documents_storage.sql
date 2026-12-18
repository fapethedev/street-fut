CREATE TYPE "public"."document_status" AS ENUM('PENDING', 'READY', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."document_type" AS ENUM('MATCH_SHEET', 'PLAYER_LICENSE', 'TOURNAMENT_BRACKET');--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"tournament_id" uuid,
	"match_id" uuid,
	"player_id" uuid,
	"type" "document_type" NOT NULL,
	"locale" "app_locale" DEFAULT 'fr' NOT NULL,
	"status" "document_status" DEFAULT 'PENDING' NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text DEFAULT 'application/pdf' NOT NULL,
	"size_bytes" integer,
	"content" "bytea",
	"error_message" text,
	"requested_by_user_id" text,
	"generated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_size_non_negative_check" CHECK ("documents"."size_bytes" IS NULL OR "documents"."size_bytes" >= 0),
	CONSTRAINT "documents_target_consistency_check" CHECK (("documents"."type" = 'MATCH_SHEET' AND "documents"."match_id" IS NOT NULL) OR ("documents"."type" = 'PLAYER_LICENSE' AND "documents"."player_id" IS NOT NULL) OR ("documents"."type" = 'TOURNAMENT_BRACKET' AND "documents"."tournament_id" IS NOT NULL)),
	CONSTRAINT "documents_ready_payload_check" CHECK ("documents"."status" <> 'READY' OR ("documents"."content" IS NOT NULL AND "documents"."size_bytes" IS NOT NULL AND "documents"."size_bytes" > 0))
);
--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "documents_org_created_idx" ON "documents" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "documents_match_type_locale_idx" ON "documents" USING btree ("match_id","type","locale");--> statement-breakpoint
CREATE INDEX "documents_tournament_type_locale_idx" ON "documents" USING btree ("tournament_id","type","locale");--> statement-breakpoint
CREATE INDEX "documents_player_type_locale_idx" ON "documents" USING btree ("player_id","type","locale");--> statement-breakpoint
CREATE INDEX "documents_requested_by_idx" ON "documents" USING btree ("requested_by_user_id");