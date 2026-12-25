ALTER TABLE "events" ADD COLUMN "level" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "included" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "not_included" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "bring" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "weather" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "opening_hours" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "setting" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "for_children" boolean;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "picked_at" timestamp with time zone;