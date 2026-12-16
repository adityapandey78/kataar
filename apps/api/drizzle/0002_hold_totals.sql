ALTER TABLE "holds" ADD COLUMN "total_minor" bigint NOT NULL;--> statement-breakpoint
ALTER TABLE "holds" ADD COLUMN "currency" text NOT NULL;--> statement-breakpoint
ALTER TABLE "holds" ADD COLUMN "seat_count" integer NOT NULL;