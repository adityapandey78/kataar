DROP INDEX "holds_event_idx";--> statement-breakpoint
CREATE INDEX "holds_event_buyer_idx" ON "holds" USING btree ("event_id","buyer_id");