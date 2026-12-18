CREATE TYPE "public"."checkout_status" AS ENUM('opening', 'awaiting_payment', 'completed', 'refunding', 'refunded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."payment_provider" AS ENUM('razorpay', 'stripe');--> statement-breakpoint
CREATE TYPE "public"."refund_reason" AS ENUM('late_payment', 'duplicate_payment', 'organizer_request');--> statement-breakpoint
CREATE TYPE "public"."refund_status" AS ENUM('pending', 'succeeded', 'failed');--> statement-breakpoint
ALTER TYPE "public"."journal_entry_kind" ADD VALUE 'sale_reversal' BEFORE 'refund';--> statement-breakpoint
ALTER TYPE "public"."journal_entry_kind" ADD VALUE 'payment_to_refund' BEFORE 'refund';--> statement-breakpoint
ALTER TYPE "public"."ledger_account" ADD VALUE 'refunds_payable';--> statement-breakpoint
CREATE TABLE "checkouts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"hold_id" uuid NOT NULL,
	"provider" "payment_provider" NOT NULL,
	"status" "checkout_status" DEFAULT 'opening' NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"fee_bps" integer NOT NULL,
	"provider_order_ref" text,
	"provider_payment_id" text,
	"client_params" jsonb,
	"booking_id" uuid,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkouts_org_id_unique" UNIQUE("org_id","id"),
	CONSTRAINT "checkouts_amount_positive" CHECK ("checkouts"."amount_minor" > 0),
	CONSTRAINT "checkouts_completed_has_booking" CHECK ("checkouts"."status" <> 'completed' or "checkouts"."booking_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "checkouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payment_routes" (
	"provider" "payment_provider" NOT NULL,
	"provider_ref" text NOT NULL,
	"org_id" uuid NOT NULL,
	"checkout_id" uuid NOT NULL,
	CONSTRAINT "payment_routes_provider_provider_ref_pk" PRIMARY KEY("provider","provider_ref")
);
--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"checkout_id" uuid NOT NULL,
	"provider_payment_id" text NOT NULL,
	"reason" "refund_reason" NOT NULL,
	"status" "refund_status" DEFAULT 'pending' NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"provider_refund_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_payment_unique" UNIQUE("checkout_id","provider_payment_id")
);
--> statement-breakpoint
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "holds" ADD COLUMN "checkout_id" uuid;--> statement-breakpoint
ALTER TABLE "checkouts" ADD CONSTRAINT "checkouts_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkouts" ADD CONSTRAINT "checkouts_hold_id_holds_id_fk" FOREIGN KEY ("hold_id") REFERENCES "public"."holds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkouts" ADD CONSTRAINT "checkouts_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_routes" ADD CONSTRAINT "payment_routes_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_routes" ADD CONSTRAINT "payment_routes_checkout_same_org_fk" FOREIGN KEY ("org_id","checkout_id") REFERENCES "public"."checkouts"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_checkout_same_org_fk" FOREIGN KEY ("org_id","checkout_id") REFERENCES "public"."checkouts"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "checkouts_open_hold_unique" ON "checkouts" USING btree ("hold_id") WHERE "checkouts"."status" <> 'failed';--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "checkouts" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("checkouts"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("checkouts"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "refunds" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("refunds"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("refunds"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
-- Routes are written once; the API role may not rewrite where a payment belongs.
REVOKE UPDATE, DELETE, TRUNCATE ON "payment_routes" FROM "kataar_app";
