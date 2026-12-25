CREATE TABLE "throttler_entries" (
	"key" text PRIMARY KEY NOT NULL,
	"hits" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"blocked_until" timestamp with time zone,
	CONSTRAINT "throttler_entries_hits_positive_check" CHECK ("throttler_entries"."hits" >= 1)
);
--> statement-breakpoint
CREATE INDEX "throttler_entries_expires_at_idx" ON "throttler_entries" USING btree ("expires_at");