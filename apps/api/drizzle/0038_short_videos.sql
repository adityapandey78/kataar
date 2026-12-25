CREATE TABLE "video_queue" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"taken_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "event_greetings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"link_expires_at" timestamp with time zone NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"file_id" uuid,
	"words" text,
	"shown_at" timestamp with time zone,
	"on_all_dates" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "event_greetings_token_unique" UNIQUE("token_hash"),
	CONSTRAINT "event_greetings_shown_with_file" CHECK ("event_greetings"."shown_at" is null or "event_greetings"."file_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "event_greetings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "kind" text DEFAULT 'picture' NOT NULL;--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "seconds" integer;--> statement-breakpoint
ALTER TABLE "media_files" ADD COLUMN "published_as" uuid;--> statement-breakpoint
ALTER TABLE "media_queue" ADD COLUMN "taken_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "video_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "video_words" text;--> statement-breakpoint
ALTER TABLE "video_queue" ADD CONSTRAINT "video_queue_file_id_media_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."media_files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_queue" ADD CONSTRAINT "video_queue_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_greetings" ADD CONSTRAINT "event_greetings_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_greetings" ADD CONSTRAINT "event_greetings_event_same_org_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_greetings" ADD CONSTRAINT "event_greetings_person_fk" FOREIGN KEY ("event_id","person_id") REFERENCES "public"."event_people"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_greetings" ADD CONSTRAINT "event_greetings_file_same_org_fk" FOREIGN KEY ("org_id","file_id") REFERENCES "public"."media_files"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "video_queue_due_idx" ON "video_queue" USING btree ("due_at");--> statement-breakpoint
CREATE INDEX "video_queue_turn_idx" ON "video_queue" USING btree ("org_id","taken_at");--> statement-breakpoint
CREATE INDEX "event_greetings_person_idx" ON "event_greetings" USING btree ("event_id","person_id");--> statement-breakpoint
CREATE INDEX "event_greetings_file_idx" ON "event_greetings" USING btree ("file_id") WHERE "event_greetings"."file_id" is not null;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_video_same_org_fk" FOREIGN KEY ("org_id","video_id") REFERENCES "public"."media_files"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_queue_turn_idx" ON "media_queue" USING btree ("org_id","taken_at");--> statement-breakpoint
CREATE INDEX "events_video_idx" ON "events" USING btree ("video_id") WHERE "events"."video_id" is not null;--> statement-breakpoint
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_ready_with_length" CHECK ("media_files"."kind" <> 'video' or "media_files"."status" <> 'ready' or "media_files"."seconds" > 0);--> statement-breakpoint
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_video_has_address" CHECK ("media_files"."kind" <> 'video' or "media_files"."published_as" is not null);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_words_of_video" CHECK ("events"."video_id" is not null or "events"."video_words" is null);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "event_greetings" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("event_greetings"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("event_greetings"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);