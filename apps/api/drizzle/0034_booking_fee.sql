ALTER TYPE "public"."journal_entry_kind" ADD VALUE 'booking_fee' BEFORE 'sale_reversal';--> statement-breakpoint
ALTER TYPE "public"."journal_entry_kind" ADD VALUE 'booking_fee_reversal' BEFORE 'payment_to_refund';--> statement-breakpoint
ALTER TYPE "public"."ledger_account" ADD VALUE 'booking_fee_revenue' BEFORE 'refunds_payable';--> statement-breakpoint
ALTER TYPE "public"."ledger_account" ADD VALUE 'booking_fee_gst_payable' BEFORE 'refunds_payable';--> statement-breakpoint
ALTER TABLE "holds" ADD COLUMN "booking_fee_minor" bigint DEFAULT 0 NOT NULL;