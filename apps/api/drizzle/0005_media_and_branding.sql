CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"organization_id" text NOT NULL,
	"purpose" text DEFAULT 'ORG_LOGO' NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_driver" text DEFAULT 'postgres' NOT NULL,
	"storage_key" text NOT NULL,
	"content" "bytea",
	"sha256" text NOT NULL,
	"uploaded_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_size_bounds_check" CHECK ("media_assets"."size_bytes" > 0 AND "media_assets"."size_bytes" <= 5242880),
	CONSTRAINT "media_assets_pg_content_check" CHECK ("media_assets"."storage_driver" <> 'postgres' OR "media_assets"."content" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "organization_branding" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"primary_color" text DEFAULT '#4ab18b' NOT NULL,
	"secondary_color" text DEFAULT '#f6f2e8' NOT NULL,
	"accent_color" text DEFAULT '#c43d25' NOT NULL,
	"logo_media_id" uuid,
	"tagline" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "org_branding_primary_hex_check" CHECK ("organization_branding"."primary_color" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "org_branding_secondary_hex_check" CHECK ("organization_branding"."secondary_color" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "org_branding_accent_hex_check" CHECK ("organization_branding"."accent_color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploaded_by_user_id_user_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_branding" ADD CONSTRAINT "organization_branding_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_branding" ADD CONSTRAINT "organization_branding_logo_media_id_media_assets_id_fk" FOREIGN KEY ("logo_media_id") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_assets_org_purpose_idx" ON "media_assets" USING btree ("organization_id","purpose");