import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { HOLD_STATUS, HOLD_STATUSES, PAID_BY } from '@kataar/shared';
import { SEAT_STATUS, SEAT_STATUSES } from '@/common/constants/inventory.js';
import { user } from '@/common/db/schema/auth.js';
import {
  events,
  ticketBatches,
  ticketTypes,
  venueSeats,
  venueSections,
} from '@/common/db/schema/catalog.js';
import { buyerReads, tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

// Every inventory table carries event_id, so a hot event can later move to its own shard (PLAN.md section 2.1).

const eventId = () =>
  uuid('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' });

export const seatStatus = pgEnum('seat_status', SEAT_STATUSES);

/**
 * One row per reserved seat per event: the only place a seat's state lives.
 * A held seat whose hold has passed its expiry counts as available, so correctness never waits on a cleanup job.
 */
export const eventSeats = pgTable(
  'event_seats',
  {
    orgId: tenantOrgId(),
    eventId: eventId(),
    seatId: uuid('seat_id')
      .notNull()
      .references(() => venueSeats.id, { onDelete: 'restrict' }),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => venueSections.id, { onDelete: 'restrict' }),
    ticketTypeId: uuid('ticket_type_id')
      .notNull()
      .references(() => ticketTypes.id, { onDelete: 'restrict' }),
    // The seat's position in the event, from 0, in section and row order: its bit in the live seat map. Never changes.
    seatIndex: integer('seat_index').notNull(),
    status: seatStatus('status').notNull().default(SEAT_STATUS.AVAILABLE),
    holdId: uuid('hold_id'),
    holdExpiresAt: timestamp('hold_expires_at', { withTimezone: true }),
    // No index needed: Postgres checks the reference against bookings' primary key.
    bookingId: uuid('booking_id').references((): AnyPgColumn => bookings.id, {
      onDelete: 'restrict',
    }),
  },
  (table) => [
    // One row per event and seat, with a single booking_id: a seat cannot be sold twice.
    // The primary key is the only index, on purpose:
    // - Updating an indexed column blocks Postgres's in-place (HOT) updates, and every hold and release writes here,
    //   so seats of a hold are found through holds.seat_ids, not an index on hold_id.
    // - Right after publish, statistics do not know the new event yet; with a second index starting with event_id
    //   the planner picked it and scanned every seat of the event on each hold (found under load, k6 throughput.js).
    primaryKey({ columns: [table.eventId, table.seatId] }),
    check(
      'event_seats_held_has_hold',
      sql`(${table.status} = 'held') = (${table.holdId} is not null and ${table.holdExpiresAt} is not null)`,
    ),
    check(
      'event_seats_sold_has_booking',
      sql`(${table.status} = 'sold') = (${table.bookingId} is not null)`,
    ),
    tenantIsolation(table.orgId),
  ],
);

/**
 * General admission capacity, split into buckets so concurrent buyers update different rows.
 * The check constraint makes overselling impossible even if application code is wrong.
 */
export const gaBuckets = pgTable(
  'ga_buckets',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: eventId(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => venueSections.id, { onDelete: 'restrict' }),
    ticketTypeId: uuid('ticket_type_id')
      .notNull()
      .references(() => ticketTypes.id, { onDelete: 'restrict' }),
    bucketNumber: integer('bucket_number').notNull(),
    capacity: integer('capacity').notNull(),
    held: integer('held').notNull().default(0),
    sold: integer('sold').notNull().default(0),
  },
  (table) => [
    unique('ga_buckets_number_unique').on(table.eventId, table.sectionId, table.bucketNumber),
    check(
      'ga_buckets_counts_valid',
      sql`${table.held} >= 0 and ${table.sold} >= 0 and ${table.held} + ${table.sold} <= ${table.capacity}`,
    ),
    tenantIsolation(table.orgId),
  ],
);

export const holdStatus = pgEnum('hold_status', HOLD_STATUSES);

export const holds = pgTable(
  'holds',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    // Client-supplied, so the foreign key includes org_id (see events_org_id_unique).
    eventId: uuid('event_id').notNull(),
    // Who holds it in the storefront; null when the organizer placed it (box office, API).
    buyerId: uuid('buyer_id').references(() => user.id, { onDelete: 'restrict' }),
    status: holdStatus('status').notNull().default(HOLD_STATUS.ACTIVE),
    // The organizer's prices, set when placed: with the fee below, exactly what the buyer was shown.
    totalMinor: bigint('total_minor', { mode: 'number' }).notNull(),
    // On top of the total, GST included, for whoever pays through Kataar. What the box office sells is without it.
    bookingFeeMinor: bigint('booking_fee_minor', { mode: 'number' }).notNull().default(0),
    currency: text('currency').notNull(),
    // The seats this hold took. Confirm checks it sold every one, so a seat lost to another buyer never goes unnoticed.
    seatIds: uuid('seat_ids').array().notNull(),
    // Set when a checkout opens a payment for this hold: from then on only that checkout may confirm it, until it expires.
    checkoutId: uuid('checkout_id'),
    // When the buyer's turn in the waiting room began, by the gate's clock: it names the turn, which is good for one purchase.
    admittedAt: timestamp('admitted_at', { withTimezone: true }),
    // Whether listing events is worth its work: the buyer had been on Explore. Nothing else is kept about where they came from.
    fromExplore: boolean('from_explore').notNull().default(false),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'holds_event_same_org_fk',
      columns: [table.orgId, table.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    // Both together: what a buyer has done at an event is asked on every hold, and with the event alone Postgres reads all of its holds.
    index('holds_event_buyer_idx').on(table.eventId, table.buyerId),
    // One live hold per buyer and event, so one person cannot fence off seats with many holds.
    uniqueIndex('holds_buyer_active_unique')
      .on(table.eventId, table.buyerId)
      .where(sql`${table.status} = 'active' and ${table.buyerId} is not null`),
    // Finds the stores someone has bought from.
    index('holds_buyer_idx')
      .on(table.buyerId)
      .where(sql`${table.buyerId} is not null`),
    index('holds_active_expiry_idx')
      .on(table.expiresAt)
      .where(sql`${table.status} = 'active'`),
    tenantIsolation(table.orgId),
    buyerReads(table.buyerId),
  ],
);

/** How many general admission places a hold took from each bucket. Kept after confirm: it is the booking's GA record. */
export const holdGaItems = pgTable(
  'hold_ga_items',
  {
    orgId: tenantOrgId(),
    eventId: eventId(),
    holdId: uuid('hold_id')
      .notNull()
      .references(() => holds.id, { onDelete: 'cascade' }),
    bucketId: uuid('bucket_id')
      .notNull()
      .references(() => gaBuckets.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.holdId, table.bucketId] }),
    check('hold_ga_items_quantity_positive', sql`${table.quantity} > 0`),
    tenantIsolation(table.orgId),
  ],
);

export const paidBy = pgEnum('paid_by', PAID_BY);
/** The tickets of a batch with a number, counted like standing places. A refund gives nothing back here: what is sold at this price stays sold at this price. */
export const batchBuckets = pgTable(
  'batch_buckets',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: eventId(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => ticketBatches.id, { onDelete: 'cascade' }),
    capacity: integer('capacity').notNull(),
    held: integer('held').notNull().default(0),
    sold: integer('sold').notNull().default(0),
  },
  (table) => [
    index('batch_buckets_batch_idx').on(table.batchId),
    check(
      'batch_buckets_counts_valid',
      sql`${table.held} >= 0 and ${table.sold} >= 0 and ${table.held} + ${table.sold} <= ${table.capacity}`,
    ),
    tenantIsolation(table.orgId),
  ],
);

/** The batch a hold took its tickets of one type from, and what each costs: it keeps that price, whatever sells by now. Nothing for a type without batches. */
export const holdBatches = pgTable(
  'hold_batches',
  {
    orgId: tenantOrgId(),
    eventId: eventId(),
    holdId: uuid('hold_id')
      .notNull()
      .references(() => holds.id, { onDelete: 'cascade' }),
    // The batch's. All tickets of one type in one hold are of one batch.
    ticketTypeId: uuid('ticket_type_id').notNull(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => ticketBatches.id, { onDelete: 'restrict' }),
    // Null: the batch has no number.
    bucketId: uuid('bucket_id').references(() => batchBuckets.id, { onDelete: 'restrict' }),
    // When the hold runs out, as long as it counts as held in that bucket. So a hold is given back or sold once,
    // and one look says whether a batch that is full still has tickets in holds that ran out.
    heldUntil: timestamp('held_until', { withTimezone: true }),
    quantity: integer('quantity').notNull(),
    priceMinor: bigint('price_minor', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.holdId, table.ticketTypeId] }),
    index('hold_batches_batch_idx').on(table.batchId),
    index('hold_batches_held_idx')
      .on(table.batchId, table.heldUntil)
      .where(sql`${table.heldUntil} is not null`),
    index('hold_batches_bucket_idx')
      .on(table.bucketId)
      .where(sql`${table.bucketId} is not null`),
    check('hold_batches_quantity_positive', sql`${table.quantity} > 0`),
    tenantIsolation(table.orgId),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    orgId: tenantOrgId(),
    eventId: eventId(),
    holdId: uuid('hold_id')
      .notNull()
      .references(() => holds.id, { onDelete: 'restrict' }),
    totalMinor: bigint('total_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    // Set when the booking is refunded and its seats go back on sale.
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    // Only of a sale at the box office. The address is as somebody typed it, and nobody has shown that it is theirs
    paidBy: paidBy('paid_by'),
    buyerName: text('buyer_name'),
    buyerEmail: text('buyer_email'),
  },
  (table) => [
    unique('bookings_hold_unique').on(table.holdId),
    index('bookings_event_idx').on(table.eventId),
    // An organizer's orders, newest first.
    index('bookings_org_hold_idx').on(table.orgId, table.holdId),
    tenantIsolation(table.orgId),
  ],
);
