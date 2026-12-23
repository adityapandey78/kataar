CREATE TYPE "public"."event_category" AS ENUM('music', 'comedy', 'theatre', 'dance', 'sports', 'festival', 'workshop', 'talk', 'other');--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "category" "event_category" DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "city" text;--> statement-breakpoint
CREATE INDEX "events_on_sale_idx" ON "events" USING btree ("starts_at","id") WHERE "events"."status" = 'on_sale';--> statement-breakpoint
CREATE INDEX "events_venue_idx" ON "events" USING btree ("venue_id");--> statement-breakpoint
CREATE POLICY "public_reads_published" ON "events" AS PERMISSIVE FOR SELECT TO "kataar_app" USING (current_setting('app.audience', true) = 'public' and "events"."status" <> 'draft');--> statement-breakpoint
CREATE POLICY "public_reads_published" ON "ticket_types" AS PERMISSIVE FOR SELECT TO "kataar_app" USING (current_setting('app.audience', true) = 'public' and exists (select 1 from events where events.id = "ticket_types"."event_id"));--> statement-breakpoint
CREATE POLICY "public_reads_published" ON "venues" AS PERMISSIVE FOR SELECT TO "kataar_app" USING (current_setting('app.audience', true) = 'public' and exists (select 1 from events where events.venue_id = "venues"."id"));