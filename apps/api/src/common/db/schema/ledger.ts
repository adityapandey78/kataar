import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { JOURNAL_ENTRY_KINDS, LEDGER_ACCOUNTS } from '@/common/constants/ledger.js';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

// Append-only: the API role may only insert, and every entry must balance when its transaction commits
// (both enforced in the migration, drizzle/0005_ledger.sql).

export const journalEntryKind = pgEnum('journal_entry_kind', JOURNAL_ENTRY_KINDS);
export const ledgerAccount = pgEnum('ledger_account', LEDGER_ACCOUNTS);

export const journalEntries = pgTable(
  'journal_entries',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId('restrict'),
    kind: journalEntryKind('kind').notNull(),
    // The checkout, refund or payout this entry records.
    referenceId: uuid('reference_id').notNull(),
    // A refund can be paid, come back and be paid again: each time is its own entry.
    attempt: integer('attempt').notNull().default(1),
    currency: text('currency').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Each of them is posted once, however often the workflow step that posts it is retried.
    unique('journal_entries_reference_unique').on(
      table.orgId,
      table.kind,
      table.referenceId,
      table.attempt,
    ),
    unique('journal_entries_org_id_unique').on(table.orgId, table.id),
    tenantIsolation(table.orgId),
  ],
);

export const ledgerLines = pgTable(
  'ledger_lines',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId('restrict'),
    entryId: uuid('entry_id').notNull(),
    account: ledgerAccount('account').notNull(),
    // Debits positive, credits negative.
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'ledger_lines_entry_same_org_fk',
      columns: [table.orgId, table.entryId],
      foreignColumns: [journalEntries.orgId, journalEntries.id],
    }).onDelete('restrict'),
    check('ledger_lines_amount_nonzero', sql`${table.amountMinor} <> 0`),
    // Used by the balance check at commit.
    index('ledger_lines_entry_idx').on(table.entryId),
    tenantIsolation(table.orgId),
  ],
);
