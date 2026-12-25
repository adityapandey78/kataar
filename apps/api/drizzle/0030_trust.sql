CREATE TABLE "event_reports" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"details" text,
	"email" text,
	"created_at" timestamp with time zone NOT NULL,
	"answer" text,
	"answer_text" text,
	"answered_at" timestamp with time zone,
	CONSTRAINT "event_reports_org_id_unique" UNIQUE("org_id","id"),
	CONSTRAINT "event_reports_answered" CHECK (("event_reports"."answer" is null) = ("event_reports"."answered_at" is null))
);
--> statement-breakpoint
ALTER TABLE "event_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "organizer_checks" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"reason" text,
	"asked_at" timestamp with time zone NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "organizer_checks_decided" CHECK (("organizer_checks"."state" = 'waiting') = ("organizer_checks"."decided_at" is null)),
	CONSTRAINT "organizer_checks_reason" CHECK (("organizer_checks"."state" = 'not_yet') = ("organizer_checks"."reason" is not null))
);
--> statement-breakpoint
ALTER TABLE "organizer_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "mail_queue" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"kind" text NOT NULL,
	"org_id" uuid NOT NULL,
	"event_id" uuid,
	"user_id" uuid,
	"report_id" uuid,
	"due_at" timestamp with time zone NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "on_explore" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "taken_off_because" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "stopped_because" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "status_before_stop" "event_status";--> statement-breakpoint
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_event_same_org_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_checks" ADD CONSTRAINT "organizer_checks_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_queue" ADD CONSTRAINT "mail_queue_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_queue" ADD CONSTRAINT "mail_queue_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_queue" ADD CONSTRAINT "mail_queue_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_queue" ADD CONSTRAINT "mail_queue_report_id_event_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."event_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_reports_event_idx" ON "event_reports" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "event_reports_open_idx" ON "event_reports" USING btree ("created_at") WHERE "event_reports"."answer" is null;--> statement-breakpoint
CREATE INDEX "mail_queue_due_idx" ON "mail_queue" USING btree ("due_at");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_stopped_is_closed" CHECK (num_nulls("events"."stopped_because", "events"."status_before_stop") in (0, 2) and ("events"."stopped_because" is null or "events"."status" = 'closed'));--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "event_reports" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("event_reports"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("event_reports"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "operator_reads" ON "event_reports" AS PERMISSIVE FOR SELECT TO "kataar_app" USING (current_setting('app.audience', true) = 'operator');--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "organizer_checks" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("organizer_checks"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("organizer_checks"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "public_reads_published" ON "organizer_checks" AS PERMISSIVE FOR SELECT TO "kataar_app" USING (current_setting('app.audience', true) = 'public' and "organizer_checks"."state" = 'approved');--> statement-breakpoint
CREATE POLICY "operator_reads" ON "organizer_checks" AS PERMISSIVE FOR SELECT TO "kataar_app" USING (current_setting('app.audience', true) = 'operator');--> statement-breakpoint
-- Whoever has published something has asked to be on Explore by that
INSERT INTO "organizer_checks" ("org_id", "asked_at") SELECT DISTINCT "org_id", now() FROM "events" WHERE "status" <> 'draft';
