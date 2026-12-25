CREATE TABLE "saved_events" (
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "saved_events_user_id_event_id_pk" PRIMARY KEY("user_id","event_id")
);
--> statement-breakpoint
ALTER TABLE "saved_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ticket_waits" (
	"org_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"asked_at" timestamp with time zone NOT NULL,
	"told_at" timestamp with time zone,
	"waits" boolean DEFAULT true NOT NULL,
	"stopped" boolean DEFAULT false NOT NULL,
	"stop_code" uuid DEFAULT gen_random_uuid() NOT NULL,
	CONSTRAINT "ticket_waits_event_id_user_id_pk" PRIMARY KEY("event_id","user_id"),
	CONSTRAINT "ticket_waits_stop_code_unique" UNIQUE("stop_code")
);
--> statement-breakpoint
ALTER TABLE "ticket_waits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "saved_events" ADD CONSTRAINT "saved_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_events" ADD CONSTRAINT "saved_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_waits" ADD CONSTRAINT "ticket_waits_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_waits" ADD CONSTRAINT "ticket_waits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_waits" ADD CONSTRAINT "ticket_waits_event_same_org_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ticket_waits_user_idx" ON "ticket_waits" USING btree ("user_id");--> statement-breakpoint
CREATE POLICY "person_owns" ON "saved_events" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("saved_events"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK ("saved_events"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "person_owns" ON "ticket_waits" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("ticket_waits"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid) WITH CHECK ("ticket_waits"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "kataar_serves" ON "ticket_waits" AS PERMISSIVE FOR ALL TO "kataar_app" USING (current_setting('app.audience', true) = 'kataar') WITH CHECK (current_setting('app.audience', true) = 'kataar');