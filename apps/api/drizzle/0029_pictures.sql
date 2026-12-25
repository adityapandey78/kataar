CREATE TABLE "media_files" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"problem" text,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "media_files_org_id_unique" UNIQUE("org_id","id"),
	CONSTRAINT "media_files_ready_with_size" CHECK ("media_files"."status" <> 'ready' or ("media_files"."width" > 0 and "media_files"."height" > 0)),
	CONSTRAINT "media_files_refused_with_reason" CHECK (("media_files"."status" = 'refused') = ("media_files"."problem" is not null))
);
--> statement-breakpoint
ALTER TABLE "media_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "media_queue" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "poster_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "poster_width" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "poster_height" integer;--> statement-breakpoint
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_queue" ADD CONSTRAINT "media_queue_file_id_media_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."media_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_queue" ADD CONSTRAINT "media_queue_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_queue_due_idx" ON "media_queue" USING btree ("due_at");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_poster_same_org_fk" FOREIGN KEY ("org_id","poster_id") REFERENCES "public"."media_files"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_poster_idx" ON "events" USING btree ("poster_id") WHERE "events"."poster_id" is not null;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_poster_with_size" CHECK (num_nulls("events"."poster_id", "events"."poster_width", "events"."poster_height") in (0, 3));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "media_files" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("media_files"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("media_files"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);