DROP INDEX "events_on_sale_idx";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "doors_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "sales_end_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "events_selling_idx" ON "events" USING btree (coalesce("sales_end_at", "starts_at")) WHERE "events"."status" = 'on_sale';--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_end_after_start" CHECK ("events"."ends_at" > "events"."starts_at");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_doors_before_start" CHECK ("events"."doors_at" <= "events"."starts_at");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_sales_end_in_time" CHECK ("events"."sales_end_at" <= coalesce("events"."ends_at", "events"."starts_at") and "events"."sales_end_at" > coalesce("events"."sales_open_at", '-infinity'));