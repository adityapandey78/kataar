CREATE TYPE "public"."payout_account_status" AS ENUM('checking', 'active', 'needs_attention');--> statement-breakpoint
CREATE TYPE "public"."payout_status" AS ENUM('pending', 'sent', 'paid', 'failed');--> statement-breakpoint
ALTER TYPE "public"."journal_entry_kind" ADD VALUE 'refund_returned';--> statement-breakpoint
ALTER TYPE "public"."journal_entry_kind" ADD VALUE 'payout';--> statement-breakpoint
ALTER TYPE "public"."journal_entry_kind" ADD VALUE 'payout_returned';--> statement-breakpoint
CREATE TABLE "payout_accounts" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"provider_account_id" text NOT NULL,
	"provider_product_id" text NOT NULL,
	"status" "payout_account_status" NOT NULL,
	"holder_name" text NOT NULL,
	"account_last4" text NOT NULL,
	"changed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payout_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payout_lines" (
	"org_id" uuid NOT NULL,
	"payout_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "payout_lines_payout_id_event_id_pk" PRIMARY KEY("payout_id","event_id")
);
--> statement-breakpoint
ALTER TABLE "payout_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"provider_account_id" text NOT NULL,
	"status" "payout_status" DEFAULT 'pending' NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"provider_transfer_id" text,
	"bank_reference" text,
	"failure_reason" text,
	"created_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "payouts_org_id_unique" UNIQUE("org_id","id"),
	CONSTRAINT "payouts_amount_positive" CHECK ("payouts"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "payouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "journal_entries" DROP CONSTRAINT "journal_entries_reference_unique";--> statement-breakpoint
ALTER TABLE "journal_entries" ADD COLUMN "attempt" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN "paid_attempt" integer;--> statement-breakpoint
-- Refunds already paid were paid by the attempt they are on.
UPDATE "refunds" SET "paid_attempt" = "attempt" WHERE "status" = 'succeeded';--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_lines" ADD CONSTRAINT "payout_lines_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_lines" ADD CONSTRAINT "payout_lines_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_lines" ADD CONSTRAINT "payout_lines_payout_same_org_fk" FOREIGN KEY ("org_id","payout_id") REFERENCES "public"."payouts"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payout_lines_org_idx" ON "payout_lines" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "payouts_open_idx" ON "payouts" USING btree ("org_id") WHERE "payouts"."status" in ('pending', 'sent');--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_reference_unique" UNIQUE("org_id","kind","reference_id","attempt");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "payout_accounts" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("payout_accounts"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("payout_accounts"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "payout_lines" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("payout_lines"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("payout_lines"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "payouts" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("payouts"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("payouts"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);