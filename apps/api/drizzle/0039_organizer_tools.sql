CREATE TYPE "public"."paid_by" AS ENUM('cash', 'upi', 'card', 'free');--> statement-breakpoint
ALTER TYPE "public"."refund_reason" ADD VALUE 'buyer_request';--> statement-breakpoint
CREATE TABLE "event_moves" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"starts_at_before" timestamp with time zone NOT NULL,
	"ends_at_before" timestamp with time zone NOT NULL,
	"moved_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_moves" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" DROP CONSTRAINT "events_series_same_org_fk";
--> statement-breakpoint
ALTER TABLE "mail_queue" ADD COLUMN "booking_id" uuid;--> statement-breakpoint
ALTER TABLE "mail_queue" ADD COLUMN "move_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "paid_by" "paid_by";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "buyer_name" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "buyer_email" text;--> statement-breakpoint
ALTER TABLE "event_moves" ADD CONSTRAINT "event_moves_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_moves" ADD CONSTRAINT "event_moves_event_same_org_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_moves_event_idx" ON "event_moves" USING btree ("event_id","id");--> statement-breakpoint
ALTER TABLE "mail_queue" ADD CONSTRAINT "mail_queue_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_queue" ADD CONSTRAINT "mail_queue_move_id_event_moves_id_fk" FOREIGN KEY ("move_id") REFERENCES "public"."event_moves"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "event_moves" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("event_moves"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("event_moves"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);