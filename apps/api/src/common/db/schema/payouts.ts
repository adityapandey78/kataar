import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { PAYOUT_ACCOUNT_STATUSES, PAYOUT_STATUS, PAYOUT_STATUSES } from '@kataar/shared';
import { events } from '@/common/db/schema/catalog.js';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

export const payoutAccountStatus = pgEnum('payout_account_status', PAYOUT_ACCOUNT_STATUSES);
export const payoutStatus = pgEnum('payout_status', PAYOUT_STATUSES);

/** Where an organization is paid. Its PAN and full account number are sent to Razorpay and never kept. */
export const payoutAccounts = pgTable(
  'payout_accounts',
  {
    orgId: tenantOrgId('restrict').primaryKey(),
    // Razorpay's ids for the linked account and its bank settings.
    providerAccountId: text('provider_account_id').notNull(),
    providerProductId: text('provider_product_id').notNull(),
    status: payoutAccountStatus('status').notNull(),
    holderName: text('holder_name').notNull(),
    accountLast4: text('account_last4').notNull(),
    // When the bank details were last given: nothing is paid out for a day after.
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull(),
  },
  (table) => [tenantIsolation(table.orgId)],
);

/** One transfer to an organizer, covering every event that was due. One that failed stays, and a new one follows. */
export const payouts = pgTable(
  'payouts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId('restrict'),
    // The linked account. Its bank account is Razorpay's to know, and can change until the transfer is made.
    providerAccountId: text('provider_account_id').notNull(),
    status: payoutStatus('status').notNull().default(PAYOUT_STATUS.PENDING),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    providerTransferId: text('provider_transfer_id'),
    bankReference: text('bank_reference'),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (table) => [
    unique('payouts_org_id_unique').on(table.orgId, table.id),
    index('payouts_open_idx')
      .on(table.orgId)
      .where(sql`${table.status} in ('pending', 'sent')`),
    check('payouts_amount_positive', sql`${table.amountMinor} > 0`),
    tenantIsolation(table.orgId),
  ],
);

/** What each event added to a payout, or took from it. */
export const payoutLines = pgTable(
  'payout_lines',
  {
    orgId: tenantOrgId('restrict'),
    payoutId: uuid('payout_id').notNull(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.payoutId, table.eventId] }),
    foreignKey({
      name: 'payout_lines_payout_same_org_fk',
      columns: [table.orgId, table.payoutId],
      foreignColumns: [payouts.orgId, payouts.id],
    }).onDelete('restrict'),
    index('payout_lines_org_idx').on(table.orgId),
    tenantIsolation(table.orgId),
  ],
);
