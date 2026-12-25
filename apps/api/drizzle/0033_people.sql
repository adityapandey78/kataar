CREATE TYPE "public"."person_kind" AS ENUM('performer', 'sponsor');--> statement-breakpoint
CREATE TABLE "event_people" (
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"kind" "person_kind" NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"role" text,
	"picture_id" uuid,
	"picture_width" integer,
	"picture_height" integer,
	"link" text,
	CONSTRAINT "event_people_event_id_id_pk" PRIMARY KEY("event_id","id"),
	CONSTRAINT "event_people_picture_with_size" CHECK (num_nulls("event_people"."picture_id", "event_people"."picture_width", "event_people"."picture_height") in (0, 3)),
	CONSTRAINT "event_people_link_of_sponsor" CHECK ("event_people"."link" is null or ("event_people"."kind" = 'sponsor' and "event_people"."link" ~* '^https://'))
);
--> statement-breakpoint
ALTER TABLE "event_people" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "performer_names" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "event_people" ADD CONSTRAINT "event_people_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_people" ADD CONSTRAINT "event_people_event_same_org_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_people" ADD CONSTRAINT "event_people_picture_same_org_fk" FOREIGN KEY ("org_id","picture_id") REFERENCES "public"."media_files"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_people_picture_idx" ON "event_people" USING btree ("picture_id") WHERE "event_people"."picture_id" is not null;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "event_people" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("event_people"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("event_people"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);