ALTER TABLE "event_sections" ADD COLUMN "places" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "series_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "is_pass" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "capacity" integer;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_series_same_org_fk" FOREIGN KEY ("org_id","series_id") REFERENCES "public"."events"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_series_idx" ON "events" USING btree ("series_id","starts_at") WHERE "events"."series_id" is not null;--> statement-breakpoint
ALTER TABLE "event_sections" ADD CONSTRAINT "event_sections_places_positive" CHECK ("event_sections"."places" > 0);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_pass_of_series" CHECK ("events"."series_id" is not null or not "events"."is_pass");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_capacity_positive" CHECK ("events"."capacity" > 0);