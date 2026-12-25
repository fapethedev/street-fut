CREATE TYPE "public"."checkin_result" AS ENUM('ACCEPTED', 'ALREADY_CHECKED_IN', 'INVALID_SIGNATURE', 'REVOKED', 'UNKNOWN_TICKET');--> statement-breakpoint
CREATE TYPE "public"."notification_channel_type" AS ENUM('DISCORD', 'TELEGRAM', 'WHATSAPP', 'CUSTOM_WEBHOOK');--> statement-breakpoint
CREATE TYPE "public"."notification_delivery_status" AS ENUM('SENT', 'SKIPPED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."notification_event_type" AS ENUM('SCHEDULE_PUBLISHED', 'MATCH_STARTED', 'GOAL_SCORED', 'MATCH_FINISHED');--> statement-breakpoint
CREATE TYPE "public"."sponsor_tier" AS ENUM('TITLE', 'GOLD', 'SILVER', 'PARTNER');--> statement-breakpoint
CREATE TYPE "public"."ticket_payment_status" AS ENUM('FREE', 'PAY_AT_GATE', 'PAID', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('VALID', 'CHECKED_IN', 'REVOKED');--> statement-breakpoint
CREATE TABLE "notification_channels" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"tournament_id" uuid,
	"name" text NOT NULL,
	"type" "notification_channel_type" NOT NULL,
	"webhook_url" text NOT NULL,
	"signing_secret" text,
	"telegram_chat_id" text,
	"whatsapp_phone_number_id" text,
	"locale" "app_locale" DEFAULT 'fr' NOT NULL,
	"events" text[] DEFAULT ARRAY['SCHEDULE_PUBLISHED','MATCH_STARTED','GOAL_SCORED','MATCH_FINISHED']::text[] NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"channel_id" uuid,
	"subscription_id" uuid,
	"tournament_id" uuid NOT NULL,
	"event_type" "notification_event_type" NOT NULL,
	"status" "notification_delivery_status" NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"http_status" integer,
	"error_message" text,
	"payload" jsonb,
	"delivered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_deliveries_attempts_positive_check" CHECK ("notification_deliveries"."attempts" >= 1)
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text,
	"tournament_id" uuid,
	"user_id" text,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"locale" "app_locale" DEFAULT 'fr' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sponsors" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"tournament_id" uuid,
	"name" text NOT NULL,
	"tier" "sponsor_tier" DEFAULT 'PARTNER' NOT NULL,
	"website_url" text,
	"logo_media_id" uuid,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sponsors_display_order_non_negative_check" CHECK ("sponsors"."display_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ticket_checkins" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"ticket_id" uuid,
	"client_scan_id" uuid NOT NULL,
	"scanned_token_hash" text NOT NULL,
	"result" "checkin_result" NOT NULL,
	"scanned_by_user_id" text,
	"gate_label" text,
	"scanned_at" timestamp with time zone NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_tiers" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"tournament_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"capacity" integer,
	"sold_count" integer DEFAULT 0 NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ticket_tiers_price_non_negative_check" CHECK ("ticket_tiers"."price_cents" >= 0),
	CONSTRAINT "ticket_tiers_currency_iso_check" CHECK ("ticket_tiers"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "ticket_tiers_capacity_bounds_check" CHECK (("ticket_tiers"."capacity" IS NULL OR ("ticket_tiers"."capacity" >= 1 AND "ticket_tiers"."sold_count" <= "ticket_tiers"."capacity")) AND "ticket_tiers"."sold_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"tournament_id" uuid NOT NULL,
	"tier_id" uuid NOT NULL,
	"ticket_code" text NOT NULL,
	"holder_name" text NOT NULL,
	"holder_email" text,
	"payment_status" "ticket_payment_status" DEFAULT 'FREE' NOT NULL,
	"payment_provider" text DEFAULT 'free_gate' NOT NULL,
	"payment_reference" text,
	"status" "ticket_status" DEFAULT 'VALID' NOT NULL,
	"qr_token" text NOT NULL,
	"qr_token_hash" text NOT NULL,
	"checked_in_at" timestamp with time zone,
	"issued_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tickets_qr_token_hash_hex_check" CHECK ("tickets"."qr_token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "notification_channels" ADD CONSTRAINT "notification_channels_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_channels" ADD CONSTRAINT "notification_channels_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_channel_id_notification_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."notification_channels"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_subscription_id_push_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."push_subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_logo_media_id_media_assets_id_fk" FOREIGN KEY ("logo_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_scanned_by_user_id_user_id_fk" FOREIGN KEY ("scanned_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_tiers" ADD CONSTRAINT "ticket_tiers_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_tiers" ADD CONSTRAINT "ticket_tiers_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_tier_id_ticket_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."ticket_tiers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_issued_by_user_id_user_id_fk" FOREIGN KEY ("issued_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_channels_org_active_idx" ON "notification_channels" USING btree ("organization_id","is_active");--> statement-breakpoint
CREATE INDEX "notification_channels_tournament_active_idx" ON "notification_channels" USING btree ("tournament_id","is_active");--> statement-breakpoint
CREATE INDEX "notification_deliveries_tournament_delivered_idx" ON "notification_deliveries" USING btree ("tournament_id","delivered_at");--> statement-breakpoint
CREATE INDEX "notification_deliveries_channel_idx" ON "notification_deliveries" USING btree ("channel_id");--> statement-breakpoint
CREATE INDEX "notification_deliveries_subscription_idx" ON "notification_deliveries" USING btree ("subscription_id");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_endpoint_uidx" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_subscriptions_tournament_idx" ON "push_subscriptions" USING btree ("tournament_id");--> statement-breakpoint
CREATE INDEX "push_subscriptions_org_idx" ON "push_subscriptions" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sponsors_org_active_order_idx" ON "sponsors" USING btree ("organization_id","is_active","display_order");--> statement-breakpoint
CREATE INDEX "sponsors_tournament_active_idx" ON "sponsors" USING btree ("tournament_id","is_active");--> statement-breakpoint
CREATE INDEX "sponsors_logo_media_idx" ON "sponsors" USING btree ("logo_media_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ticket_checkins_client_scan_uidx" ON "ticket_checkins" USING btree ("client_scan_id");--> statement-breakpoint
CREATE INDEX "ticket_checkins_tournament_scanned_idx" ON "ticket_checkins" USING btree ("tournament_id","scanned_at");--> statement-breakpoint
CREATE INDEX "ticket_checkins_ticket_idx" ON "ticket_checkins" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "ticket_checkins_scanned_by_idx" ON "ticket_checkins" USING btree ("scanned_by_user_id");--> statement-breakpoint
CREATE INDEX "ticket_tiers_tournament_active_idx" ON "ticket_tiers" USING btree ("tournament_id","is_active");--> statement-breakpoint
CREATE INDEX "ticket_tiers_org_idx" ON "ticket_tiers" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tickets_ticket_code_uidx" ON "tickets" USING btree ("ticket_code");--> statement-breakpoint
CREATE UNIQUE INDEX "tickets_qr_token_hash_uidx" ON "tickets" USING btree ("qr_token_hash");--> statement-breakpoint
CREATE INDEX "tickets_tournament_status_idx" ON "tickets" USING btree ("tournament_id","status");--> statement-breakpoint
CREATE INDEX "tickets_tier_id_idx" ON "tickets" USING btree ("tier_id");--> statement-breakpoint
CREATE INDEX "tickets_org_idx" ON "tickets" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "tickets_issued_by_idx" ON "tickets" USING btree ("issued_by_user_id");