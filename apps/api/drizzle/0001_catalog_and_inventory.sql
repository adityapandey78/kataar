CREATE TYPE "public"."event_status" AS ENUM('draft', 'on_sale', 'closed');--> statement-breakpoint
CREATE TYPE "public"."section_kind" AS ENUM('reserved', 'general_admission');--> statement-breakpoint
CREATE TYPE "public"."hold_status" AS ENUM('active', 'confirmed', 'released', 'expired');--> statement-breakpoint
CREATE TYPE "public"."seat_status" AS ENUM('available', 'held', 'sold');--> statement-breakpoint
CREATE TABLE "event_sections" (
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"ticket_type_id" uuid NOT NULL,
	CONSTRAINT "event_sections_event_id_section_id_pk" PRIMARY KEY("event_id","section_id")
);
--> statement-breakpoint
ALTER TABLE "event_sections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"venue_id" uuid NOT NULL,
	"name" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"status" "event_status" DEFAULT 'draft' NOT NULL,
	"hold_ttl_seconds" integer NOT NULL,
	"max_tickets_per_hold" integer NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_org_id_unique" UNIQUE("org_id","id"),
	CONSTRAINT "events_hold_ttl_range" CHECK ("events"."hold_ttl_seconds" between 60 and 3600),
	CONSTRAINT "events_max_tickets_range" CHECK ("events"."max_tickets_per_hold" between 1 and 50)
);
--> statement-breakpoint
ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ticket_types" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	CONSTRAINT "ticket_types_name_unique" UNIQUE("event_id","name"),
	CONSTRAINT "ticket_types_price_non_negative" CHECK ("ticket_types"."price_minor" >= 0),
	CONSTRAINT "ticket_types_currency_iso" CHECK ("ticket_types"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "ticket_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "venue_seats" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"row_label" text NOT NULL,
	"seat_number" integer NOT NULL,
	CONSTRAINT "venue_seats_position_unique" UNIQUE("section_id","row_label","seat_number")
);
--> statement-breakpoint
ALTER TABLE "venue_seats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "venue_sections" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"venue_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "section_kind" NOT NULL,
	"capacity" integer NOT NULL,
	CONSTRAINT "venue_sections_org_id_unique" UNIQUE("org_id","id"),
	CONSTRAINT "venue_sections_name_unique" UNIQUE("venue_id","name"),
	CONSTRAINT "venue_sections_capacity_positive" CHECK ("venue_sections"."capacity" > 0)
);
--> statement-breakpoint
ALTER TABLE "venue_sections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "venues" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"timezone" text NOT NULL,
	"capacity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venues_org_id_unique" UNIQUE("org_id","id")
);
--> statement-breakpoint
ALTER TABLE "venues" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"hold_id" uuid NOT NULL,
	"total_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bookings_hold_unique" UNIQUE("hold_id")
);
--> statement-breakpoint
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "event_seats" (
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"seat_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"ticket_type_id" uuid NOT NULL,
	"status" "seat_status" DEFAULT 'available' NOT NULL,
	"hold_id" uuid,
	"hold_expires_at" timestamp with time zone,
	"booking_id" uuid,
	CONSTRAINT "event_seats_event_id_seat_id_pk" PRIMARY KEY("event_id","seat_id"),
	CONSTRAINT "event_seats_held_has_hold" CHECK (("event_seats"."status" = 'held') = ("event_seats"."hold_id" is not null and "event_seats"."hold_expires_at" is not null)),
	CONSTRAINT "event_seats_sold_has_booking" CHECK (("event_seats"."status" = 'sold') = ("event_seats"."booking_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "event_seats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ga_buckets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"section_id" uuid NOT NULL,
	"ticket_type_id" uuid NOT NULL,
	"bucket_number" integer NOT NULL,
	"capacity" integer NOT NULL,
	"held" integer DEFAULT 0 NOT NULL,
	"sold" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ga_buckets_number_unique" UNIQUE("event_id","section_id","bucket_number"),
	CONSTRAINT "ga_buckets_counts_valid" CHECK ("ga_buckets"."held" >= 0 and "ga_buckets"."sold" >= 0 and "ga_buckets"."held" + "ga_buckets"."sold" <= "ga_buckets"."capacity")
);
--> statement-breakpoint
ALTER TABLE "ga_buckets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "hold_ga_items" (
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"hold_id" uuid NOT NULL,
	"bucket_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "hold_ga_items_hold_id_bucket_id_pk" PRIMARY KEY("hold_id","bucket_id"),
	CONSTRAINT "hold_ga_items_quantity_positive" CHECK ("hold_ga_items"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "hold_ga_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "holds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"status" "hold_status" DEFAULT 'active' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "holds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event_sections" ADD CONSTRAINT "event_sections_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_sections" ADD CONSTRAINT "event_sections_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_sections" ADD CONSTRAINT "event_sections_ticket_type_id_ticket_types_id_fk" FOREIGN KEY ("ticket_type_id") REFERENCES "public"."ticket_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_sections" ADD CONSTRAINT "event_sections_section_same_org_fk" FOREIGN KEY ("org_id","section_id") REFERENCES "public"."venue_sections"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_venue_same_org_fk" FOREIGN KEY ("org_id","venue_id") REFERENCES "public"."venues"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_types" ADD CONSTRAINT "ticket_types_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_types" ADD CONSTRAINT "ticket_types_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_seats" ADD CONSTRAINT "venue_seats_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_seats" ADD CONSTRAINT "venue_seats_section_id_venue_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."venue_sections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_sections" ADD CONSTRAINT "venue_sections_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_sections" ADD CONSTRAINT "venue_sections_venue_id_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_hold_id_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."holds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_seat_id_venue_seats_id_fk" FOREIGN KEY ("seat_id") REFERENCES "public"."venue_seats"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_section_id_venue_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."venue_sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_ticket_type_id_ticket_types_id_fk" FOREIGN KEY ("ticket_type_id") REFERENCES "public"."ticket_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga_buckets" ADD CONSTRAINT "ga_buckets_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga_buckets" ADD CONSTRAINT "ga_buckets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga_buckets" ADD CONSTRAINT "ga_buckets_section_id_venue_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."venue_sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga_buckets" ADD CONSTRAINT "ga_buckets_ticket_type_id_ticket_types_id_fk" FOREIGN KEY ("ticket_type_id") REFERENCES "public"."ticket_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_ga_items" ADD CONSTRAINT "hold_ga_items_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_ga_items" ADD CONSTRAINT "hold_ga_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_ga_items" ADD CONSTRAINT "hold_ga_items_hold_id_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."holds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_ga_items" ADD CONSTRAINT "hold_ga_items_bucket_id_ga_buckets_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."ga_buckets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holds" ADD CONSTRAINT "holds_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holds" ADD CONSTRAINT "holds_event_same_org_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_org_idx" ON "events" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "bookings_event_idx" ON "bookings" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "event_seats_section_idx" ON "event_seats" USING btree ("event_id","section_id");--> statement-breakpoint
CREATE INDEX "event_seats_hold_idx" ON "event_seats" USING btree ("hold_id");--> statement-breakpoint
CREATE INDEX "holds_event_idx" ON "holds" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "holds_active_expiry_idx" ON "holds" USING btree ("expires_at") WHERE "holds"."status" = 'active';--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "event_sections" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("event_sections"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("event_sections"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "events" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("events"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("events"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "ticket_types" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("ticket_types"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ticket_types"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "venue_seats" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("venue_seats"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("venue_seats"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "venue_sections" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("venue_sections"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("venue_sections"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "venues" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("venues"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("venues"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "bookings" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("bookings"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("bookings"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "event_seats" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("event_seats"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("event_seats"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "ga_buckets" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("ga_buckets"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ga_buckets"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "hold_ga_items" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("hold_ga_items"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("hold_ga_items"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "holds" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("holds"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("holds"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);