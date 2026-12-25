CREATE TABLE "organizer_profiles" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"legal_name" text NOT NULL,
	"address" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"gstin" text,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizer_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "venue_gates" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"venue_id" uuid NOT NULL,
	"name" text NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"note" text,
	CONSTRAINT "venue_gates_point_whole" CHECK (("venue_gates"."latitude" is null) = ("venue_gates"."longitude" is null) and "venue_gates"."latitude" between -90 and 90 and "venue_gates"."longitude" between -180 and 180)
);
--> statement-breakpoint
ALTER TABLE "venue_gates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "min_age" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "languages" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "terms" text;--> statement-breakpoint
ALTER TABLE "venue_sections" ADD COLUMN "gate_id" uuid;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "organizer_profiles" ADD CONSTRAINT "organizer_profiles_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_gates" ADD CONSTRAINT "venue_gates_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_gates" ADD CONSTRAINT "venue_gates_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "venue_gates_venue_idx" ON "venue_gates" USING btree ("venue_id");--> statement-breakpoint
ALTER TABLE "venue_sections" ADD CONSTRAINT "venue_sections_gate_id_venue_gates_id_fk" FOREIGN KEY ("gate_id") REFERENCES "public"."venue_gates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "venue_sections_gate_idx" ON "venue_sections" USING btree ("gate_id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_min_age_range" CHECK ("events"."min_age" between 1 and 99);--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_point_whole" CHECK (("venues"."latitude" is null) = ("venues"."longitude" is null) and "venues"."latitude" between -90 and 90 and "venues"."longitude" between -180 and 180);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "organizer_profiles" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("organizer_profiles"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("organizer_profiles"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "venue_gates" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("venue_gates"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("venue_gates"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);