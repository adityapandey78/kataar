import { and, eq, inArray, sql } from 'drizzle-orm';
import { HOLD_ERROR, SECTION_KIND } from '@kataar/shared';
import {
  eventSeats,
  eventSections,
  gaBuckets,
  ticketTypes,
  venueSections,
} from '@/common/db/schema/index.js';
import { ConflictError, DomainError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import { allocateAcrossBuckets } from '@/modules/inventory/domain/ga-buckets.js';
import { isSeatFree } from '@/modules/inventory/domain/hold-lifecycle.js';
import type { BucketAllocation, GeneralAdmissionLine } from '@/modules/inventory/types/domain.js';

// Finding and locking what a new hold wants: seats first, in id order, then the sections in id order, and each section's buckets in id order.

/**
 * Locks the requested seats in seat-id order, skipping any another buyer has locked right now, and checks each is free.
 * Throws `hold.unknown_seat` (422) for seats that are not part of the event and `hold.seats_unavailable` (409) for taken ones.
 */
export const lockFreeSeats = async (tx: Tx, eventId: string, seatIds: string[], now: Date) => {
  if (seatIds.length === 0) {
    return [];
  }
  const lockedSeats = await tx
    .select({
      seatId: eventSeats.seatId,
      seatIndex: eventSeats.seatIndex,
      status: eventSeats.status,
      holdExpiresAt: eventSeats.holdExpiresAt,
      ticketTypeId: eventSeats.ticketTypeId,
      priceMinor: ticketTypes.priceMinor,
      currency: ticketTypes.currency,
    })
    .from(eventSeats)
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSeats.ticketTypeId))
    .where(and(eq(eventSeats.eventId, eventId), inArray(eventSeats.seatId, seatIds)))
    .orderBy(eventSeats.seatId)
    // Lock only the seat rows: every buyer reads the same ticket type rows.
    .for('update', { of: eventSeats, skipLocked: true });

  const lockedIds = new Set(lockedSeats.map((seat) => seat.seatId));
  const lockedByOthers = seatIds.filter((id) => !lockedIds.has(id));
  if (lockedByOthers.length > 0) {
    await assertSeatsBelongToEvent(tx, eventId, lockedByOthers);
  }

  const taken = [
    ...lockedByOthers,
    ...lockedSeats.filter((seat) => !isSeatFree(seat, now)).map((seat) => seat.seatId),
  ];
  if (taken.length > 0) {
    throw new ConflictError(
      HOLD_ERROR.SEATS_UNAVAILABLE,
      'Someone just took a seat you picked. Choose another.',
      { seatIds: taken.toSorted() },
    );
  }
  return lockedSeats;
};

const assertSeatsBelongToEvent = async (
  tx: Tx,
  eventId: string,
  seatIds: string[],
): Promise<void> => {
  const known = await tx
    .select({ seatId: eventSeats.seatId })
    .from(eventSeats)
    .where(and(eq(eventSeats.eventId, eventId), inArray(eventSeats.seatId, seatIds)));
  const knownIds = new Set(known.map((seat) => seat.seatId));
  const unknown = seatIds.filter((id) => !knownIds.has(id));
  if (unknown.length > 0) {
    throw new DomainError(
      HOLD_ERROR.UNKNOWN_SEAT,
      'We do not know one of these seats. Nothing is held yet. Load the page again, then choose.',
      { seatIds: unknown },
    );
  }
};

/** The price of each general admission line. Throws `hold.unknown_section` for a section that is not general admission in this event. */
export const gaPriceLines = async (tx: Tx, eventId: string, lines: GeneralAdmissionLine[]) => {
  if (lines.length === 0) {
    return [];
  }
  // Priced from the event's static section map, never from ga_buckets: every hold and sale rewrites those few rows,
  // and reading them here made concurrent buyers queue on the same pages (7.5 ms a query at 150 checkouts/s).
  const sections = await tx
    .select({
      sectionId: eventSections.sectionId,
      ticketTypeId: eventSections.ticketTypeId,
      priceMinor: ticketTypes.priceMinor,
      currency: ticketTypes.currency,
    })
    .from(eventSections)
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
    .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
    .where(
      and(
        eq(eventSections.eventId, eventId),
        inArray(
          eventSections.sectionId,
          lines.map((line) => line.sectionId),
        ),
        eq(venueSections.kind, SECTION_KIND.GENERAL_ADMISSION),
      ),
    );
  const priceBySection = new Map(sections.map(({ sectionId, ...price }) => [sectionId, price]));

  return lines.map((line) => {
    const price = priceBySection.get(line.sectionId);
    if (!price) {
      throw new DomainError(
        HOLD_ERROR.UNKNOWN_SECTION,
        'Not a general admission section of this event',
        { sectionId: line.sectionId },
      );
    }
    return { ...price, quantity: line.quantity };
  });
};

/** Fast path: one random bucket that fits the whole quantity and that no other buyer is touching right now. */
export const takeFromOneBucket = async (
  tx: Tx,
  eventId: string,
  line: GeneralAdmissionLine,
): Promise<BucketAllocation[] | null> => {
  const [bucket] = await tx
    .select({ id: gaBuckets.id })
    .from(gaBuckets)
    .where(
      and(
        eq(gaBuckets.eventId, eventId),
        eq(gaBuckets.sectionId, line.sectionId),
        sql`${gaBuckets.capacity} - ${gaBuckets.held} - ${gaBuckets.sold} >= ${line.quantity}`,
      ),
    )
    .orderBy(sql`random()`)
    .limit(1)
    .for('update', { skipLocked: true });
  if (!bucket) {
    return null;
  }

  const allocation = { bucketId: bucket.id, quantity: line.quantity };
  await addHeldPlaces(tx, allocation);
  return [allocation];
};

/**
 * Slow path, near sell-out: waits for every bucket of the section, locked in id order so two buyers can never
 * deadlock each other, then spreads the quantity across whatever is left.
 */
export const takeAcrossBuckets = async (
  tx: Tx,
  eventId: string,
  line: GeneralAdmissionLine,
): Promise<BucketAllocation[]> => {
  const buckets = await tx
    .select({
      bucketId: gaBuckets.id,
      remaining: sql<number>`${gaBuckets.capacity} - ${gaBuckets.held} - ${gaBuckets.sold}`.mapWith(
        Number,
      ),
    })
    .from(gaBuckets)
    .where(and(eq(gaBuckets.eventId, eventId), eq(gaBuckets.sectionId, line.sectionId)))
    .orderBy(gaBuckets.id)
    .for('update');
  const allocation = allocateAcrossBuckets(buckets, line.quantity);
  if (!allocation) {
    throw new ConflictError(
      HOLD_ERROR.SOLD_OUT,
      'There are not that many places left here. Choose fewer, or another section.',
      { sectionId: line.sectionId },
    );
  }

  for (const part of allocation) {
    await addHeldPlaces(tx, part);
  }
  return allocation;
};

/** To a bucket that this transaction has locked. */
const addHeldPlaces = async (tx: Tx, { bucketId, quantity }: BucketAllocation): Promise<void> => {
  await tx
    .update(gaBuckets)
    .set({ held: sql`${gaBuckets.held} + ${quantity}` })
    .where(eq(gaBuckets.id, bucketId));
};
