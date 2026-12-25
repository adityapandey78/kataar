import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  CHECKOUT_STATUS,
  CHECKOUT_STATUSES,
  PAYMENT_PROVIDER_NAMES,
  REFUND_REASONS,
  REFUND_STATUS,
  REFUND_STATUSES,
} from '@kataar/shared';
import { organization } from '@/common/db/schema/auth.js';
import { bookings, holds } from '@/common/db/schema/inventory.js';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

export const checkoutStatus = pgEnum('checkout_status', CHECKOUT_STATUSES);
export const paymentProvider = pgEnum('payment_provider', PAYMENT_PROVIDER_NAMES);
export const refundReason = pgEnum('refund_reason', REFUND_REASONS);
export const refundStatus = pgEnum('refund_status', REFUND_STATUSES);

/** A buyer paying for one hold. Its id is also the id of the workflow that drives it. */
export const checkouts = pgTable(
  'checkouts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId('restrict'),
    holdId: uuid('hold_id')
      .notNull()
      .references(() => holds.id, { onDelete: 'restrict' }),
    provider: paymentProvider('provider').notNull(),
    status: checkoutStatus('status').notNull().default(CHECKOUT_STATUS.OPENING),
    // Snapshotted when the checkout opens, so later price or fee changes never alter this sale.
    // All that the buyer pays. What it is more than the hold's total is the booking fee.
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    // The organizer's fee, which comes out of the total.
    feeBps: integer('fee_bps').notNull(),
    providerOrderRef: text('provider_order_ref'),
    providerPaymentId: text('provider_payment_id'),
    // What the storefront hands the provider's checkout script. Never secret.
    clientParams: jsonb('client_params').$type<Record<string, string>>(),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'restrict' }),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One live checkout per hold. A checkout whose payment could not be opened frees the hold for another try.
    uniqueIndex('checkouts_open_hold_unique')
      .on(table.holdId)
      .where(sql`${table.status} <> 'failed'`),
    // The orders that took money and gave no booking, newest first.
    index('checkouts_unsold_idx')
      .on(table.orgId, table.holdId)
      .where(sql`${table.bookingId} is null and ${table.status} in ('refunding', 'refunded')`),
    unique('checkouts_org_id_unique').on(table.orgId, table.id),
    check('checkouts_amount_positive', sql`${table.amountMinor} > 0`),
    check(
      'checkouts_completed_has_booking',
      sql`${table.status} <> 'completed' or ${table.bookingId} is not null`,
    ),
    tenantIsolation(table.orgId),
  ],
);

/** Money going back to a buyer: one payment, refunded in full. */
export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId('restrict'),
    checkoutId: uuid('checkout_id').notNull(),
    providerPaymentId: text('provider_payment_id').notNull(),
    reason: refundReason('reason').notNull(),
    status: refundStatus('status').notNull().default(REFUND_STATUS.PENDING),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    // Counts up each time someone tries a refused refund again.
    attempt: integer('attempt').notNull().default(1),
    // The attempt the provider last reported as paid. Kept when that money comes back, to know its old news again.
    paidAttempt: integer('paid_attempt'),
    providerRefundId: text('provider_refund_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One refund per payment, however many times it is asked for.
    unique('refunds_payment_unique').on(table.checkoutId, table.providerPaymentId),
    foreignKey({
      name: 'refunds_checkout_same_org_fk',
      columns: [table.orgId, table.checkoutId],
      foreignColumns: [checkouts.orgId, checkouts.id],
    }).onDelete('restrict'),
    tenantIsolation(table.orgId),
  ],
);

/**
 * Which organization and checkout a provider's order or payment id belongs to. Webhooks arrive with no tenant, so
 * this platform table has no row-level security: it holds only ids, and is how a webhook finds its tenant.
 */
export const paymentRoutes = pgTable(
  'payment_routes',
  {
    provider: paymentProvider('provider').notNull(),
    providerRef: text('provider_ref').notNull(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    checkoutId: uuid('checkout_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.providerRef] }),
    foreignKey({
      name: 'payment_routes_checkout_same_org_fk',
      columns: [table.orgId, table.checkoutId],
      foreignColumns: [checkouts.orgId, checkouts.id],
    }).onDelete('restrict'),
  ],
);
