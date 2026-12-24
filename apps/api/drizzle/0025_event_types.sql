ALTER TYPE "public"."event_category" ADD VALUE 'nightlife' BEFORE 'comedy';--> statement-breakpoint
ALTER TYPE "public"."event_category" ADD VALUE 'outdoors' BEFORE 'festival';--> statement-breakpoint
ALTER TYPE "public"."event_category" ADD VALUE 'food' BEFORE 'talk';--> statement-breakpoint
ALTER TYPE "public"."event_category" ADD VALUE 'exhibition' BEFORE 'other';--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "type" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "suggested_type" text;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_type_or_suggestion" CHECK ("events"."type" is null or "events"."suggested_type" is null);