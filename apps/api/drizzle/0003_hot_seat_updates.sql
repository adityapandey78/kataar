-- Seat updates must stay in place (HOT): no index may cover a column a hold or release changes.
DROP INDEX IF EXISTS "event_seats_hold_idx";--> statement-breakpoint
-- Free space on every page, so an updated seat or counter row fits next to its old version.
ALTER TABLE "event_seats" SET (fillfactor = 70);--> statement-breakpoint
ALTER TABLE "ga_buckets" SET (fillfactor = 50);--> statement-breakpoint
-- Holds remember their seats. Existing rows (development data only) get an empty list.
ALTER TABLE "holds" ADD COLUMN "seat_ids" uuid[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "holds" ALTER COLUMN "seat_ids" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "holds" DROP COLUMN "seat_count";
