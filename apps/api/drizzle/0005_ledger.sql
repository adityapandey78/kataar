CREATE TYPE "public"."journal_entry_kind" AS ENUM('sale', 'refund');--> statement-breakpoint
CREATE TYPE "public"."ledger_account" AS ENUM('gateway_clearing', 'organizer_payable', 'platform_fee_revenue', 'gst_payable');--> statement-breakpoint
CREATE TABLE "journal_entries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" "journal_entry_kind" NOT NULL,
	"reference_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "journal_entries_reference_unique" UNIQUE("org_id","kind","reference_id"),
	CONSTRAINT "journal_entries_org_id_unique" UNIQUE("org_id","id")
);
--> statement-breakpoint
ALTER TABLE "journal_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ledger_lines" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"org_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"account" "ledger_account" NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "ledger_lines_amount_nonzero" CHECK ("ledger_lines"."amount_minor" <> 0)
);
--> statement-breakpoint
ALTER TABLE "ledger_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_lines" ADD CONSTRAINT "ledger_lines_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_lines" ADD CONSTRAINT "ledger_lines_entry_same_org_fk" FOREIGN KEY ("org_id","entry_id") REFERENCES "public"."journal_entries"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ledger_lines_entry_idx" ON "ledger_lines" USING btree ("entry_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "journal_entries" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("journal_entries"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("journal_entries"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "ledger_lines" AS PERMISSIVE FOR ALL TO "kataar_app" USING ("ledger_lines"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ledger_lines"."org_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
-- Ledger rows are append-only for the API: a mistake is corrected by a reversing entry, never by an edit.
REVOKE UPDATE, DELETE, TRUNCATE ON "journal_entries", "ledger_lines" FROM "kataar_app";--> statement-breakpoint
-- Every journal entry must have at least two lines summing to zero when its transaction commits, however the
-- lines were written. Deferred, so an entry and its lines can be inserted in any order within the transaction.
CREATE FUNCTION "ledger_entry_balances"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  checked_entry uuid;
  line_count bigint;
  line_sum numeric;
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' THEN
    checked_entry := NEW.id;
  ELSE
    checked_entry := NEW.entry_id;
  END IF;
  SELECT count(*), coalesce(sum(amount_minor), 0) INTO line_count, line_sum
    FROM ledger_lines WHERE entry_id = checked_entry;
  IF line_count < 2 OR line_sum <> 0 THEN
    RAISE EXCEPTION 'journal entry % does not balance (% lines, sum %)', checked_entry, line_count, line_sum
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "journal_entries_balanced" AFTER INSERT ON "journal_entries"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "ledger_entry_balances"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "ledger_lines_balanced" AFTER INSERT ON "ledger_lines"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "ledger_entry_balances"();
