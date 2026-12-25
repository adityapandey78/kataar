CREATE TABLE "ticket_batches" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"ticket_type_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"price_minor" bigint NOT NULL,
	"opens_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"quantity" integer,
	"full_at" timestamp with time zone,
	CONSTRAINT "ticket_batches_position_unique" UNIQUE("event_id","ticket_type_id","position"),
	CONSTRAINT "ticket_batches_price_non_negative" CHECK ("ticket_batches"."price_minor" >= 0),
	CONSTRAINT "ticket_batches_end_after_opening" CHECK ("ticket_batches"."ends_at" > "ticket_batches"."opens_at"),
	CONSTRAINT "ticket_batches_quantity_positive" CHECK ("ticket_batches"."quantity" > 0),
	CONSTRAINT "ticket_batches_full_has_quantity" CHECK ("ticket_batches"."full_at" is null or "ticket_batches"."quantity" is not null)
);
--> statement-breakpoint
ALTER TABLE "ticket_batches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "batch_buckets" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"capacity" integer NOT NULL,
	"held" integer DEFAULT 0 NOT NULL,
	"sold" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "batch_buckets_counts_valid" CHECK ("batch_buckets"."held" >= 0 and "batch_buckets"."sold" >= 0 and "batch_buckets"."held" + "batch_buckets"."sold" <= "batch_buckets"."capacity")
);
--> statement-breakpoint
ALTER TABLE "batch_buckets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "hold_batches" (
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"hold_id" uuid NOT NULL,
	"ticket_type_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"bucket_id" uuid,
	"held_until" timestamp with time zone,
	"quantity" integer NOT NULL,
	"price_minor" bigint NOT NULL,
	CONSTRAINT "hold_batches_hold_id_ticket_type_id_pk" PRIMARY KEY("hold_id","ticket_type_id"),
	CONSTRAINT "hold_batches_quantity_positive" CHECK ("hold_batches"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "hold_batches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "price_minor" bigint;--> statement-breakpoint
ALTER TABLE "ticket_batches" ADD CONSTRAINT "ticket_batches_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_batches" ADD CONSTRAINT "ticket_batches_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_batches" ADD CONSTRAINT "ticket_batches_ticket_type_id_ticket_types_id_fk" FOREIGN KEY ("ticket_type_id") REFERENCES "public"."ticket_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_buckets" ADD CONSTRAINT "batch_buckets_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_buckets" ADD CONSTRAINT "batch_buckets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_buckets" ADD CONSTRAINT "batch_buckets_batch_id_ticket_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."ticket_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_batches" ADD CONSTRAINT "hold_batches_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_batches" ADD CONSTRAINT "hold_batches_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_batches" ADD CONSTRAINT "hold_batches_hold_id_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."holds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_batches" ADD CONSTRAINT "hold_batches_batch_id_ticket_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."ticket_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hold_batches" ADD CONSTRAINT "hold_batches_bucket_id_batch_buckets_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."batch_buckets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batch_buckets_batch_idx" ON "batch_buckets" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "hold_batches_batch_idx" ON "hold_batches" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "hold_batches_held_idx" ON "hold_batches" USING btree ("batch_id","held_until") WHERE "hold_batches"."held_until" is not null;--> statement-breakpoint
CREATE INDEX "hold_batches_bucket_idx" ON "hold_batches" USING btree ("bucket_id") WHERE "hold_batches"."bucket_id" is not null;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_price_not_negative" CHECK ("tickets"."price_minor" >= 0);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "ticket_batches" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("ticket_batches"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ticket_batches"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "public_reads_published" ON "ticket_batches" AS PERMISSIVE FOR SELECT TO "kataar_app" USING (current_setting('app.audience', true) = 'public' and exists (select 1 from events where events.id = "ticket_batches"."event_id"));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "batch_buckets" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("batch_buckets"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("batch_buckets"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "hold_batches" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("hold_batches"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("hold_batches"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
-- by hand
-- Every hold and sale rewrites one of these few rows, as in ga_buckets (0003).
ALTER TABLE "batch_buckets" SET (fillfactor = 50);
