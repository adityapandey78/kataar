ALTER TABLE "event_seats" ADD COLUMN "seat_index" integer;--> statement-breakpoint
-- Events published before this migration: same order as stockEvent gives new ones.
UPDATE "event_seats" SET "seat_index" = numbered."seat_index"
FROM (
  SELECT "event_id", "seat_id", row_number() OVER (PARTITION BY "event_id" ORDER BY "section_id", "seat_id") - 1 AS "seat_index"
  FROM "event_seats"
) AS numbered
WHERE numbered."event_id" = "event_seats"."event_id" AND numbered."seat_id" = "event_seats"."seat_id";--> statement-breakpoint
ALTER TABLE "event_seats" ALTER COLUMN "seat_index" SET NOT NULL;
