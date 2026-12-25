ALTER TABLE "venue_gates" DROP CONSTRAINT "venue_gates_venue_id_venues_id_fk";
--> statement-breakpoint
ALTER TABLE "venue_gates" ADD CONSTRAINT "venue_gates_venue_same_org_fk" FOREIGN KEY ("org_id","venue_id") REFERENCES "public"."venues"("org_id","id") ON DELETE cascade ON UPDATE no action;