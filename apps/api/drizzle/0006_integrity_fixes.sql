ALTER TABLE "event_seats" ADD CONSTRAINT "event_seats_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- The audit trail is append-only for the API, like the ledger: history is never rewritten.
REVOKE UPDATE, DELETE, TRUNCATE ON "audit_events" FROM "kataar_app";
