import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { CLOCK, type Clock } from '../../common/clock/clock.js';
import { oneRow, type Tx } from '../../common/db/db.js';
import { bookings, eventSeats, eventSections, events, gaBuckets, holdGaItems, holds, ticketTypes, venueSeats, venueSections } from '../../common/db/schema/index.js';
import { TenantDb } from '../../common/db/tenant-db.service.js';
import { ConflictError, DomainError } from '../../common/errors/domain-error.js';
import { recordEvent } from '../../common/events/record-event.js';
import type { Buyer, Principal } from '../../common/types/principal.js';
import { auditActorFor } from '../audit/audit-actor.js';
import type { AuditActor } from '../audit/audit.types.js';
import { AuditService } from '../audit/audit.service.js';
import { assertManager, buyerScope } from '../auth/permissions.js';
import { cancelTickets, issueTickets } from '../tickets/issue-tickets.js';
import { allocateAcrossBuckets, type BucketAllocation } from './domain/ga-buckets.js';
import { assertConfirmable, assertEventOnSale, assertNoOpenPayment, isSeatFree, releaseAction, visibleHoldStatus } from './domain/hold-lifecycle.js';
import { type GeneralAdmissionLine, normalizeHoldRequest } from './domain/hold-request.js';
import { holdTotal } from './domain/pricing.js';
import { LiveSeats } from './live-seats.js';
import type { PlaceHoldDto } from './dto/place-hold.dto.js';

/** How many expired holds one reclaim pass takes back. */
export const RECLAIM_BATCH = 100;

// ponytail: drizzle builds every statement's SQL per call, about 40% of busy API CPU on the hold path
// (docs/benchmarks/phase-1.md); move hold and release to hand-written SQL once API CPU, not Postgres, limits a shard.
/**
 * Holds are all-or-nothing: every seat and general admission place in a hold is taken in one transaction, or none is.
 * Seats are never locked by a buyer who would have to wait: a seat another buyer is mid-way through is "taken",
 * so a rush on popular seats fails fast instead of queueing thousands of transactions on the same rows.
 */
@Injectable()
export class HoldsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly liveSeats: LiveSeats,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** When expired holds may be what is in the way, takes them back and tries once more. */
  async place(principal: Principal, eventId: string, input: PlaceHoldDto) {
    const { orgId } = principal;
    const buyerId = buyerScope(principal);
    try {
      return await this.placeOnce(orgId, eventId, buyerId, input);
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      let reclaimed = 0;
      switch (error.code) {
        case 'hold.sold_out':
          reclaimed = await this.reclaimExpiredHolds(orgId, eventId);
          break;
        case 'hold.already_active':
          reclaimed = await this.reclaimExpiredHolds(orgId, eventId, buyerId);
          break;
      }
      if (reclaimed === 0) {
        // The buyer's own other request may be what got in the way: name its hold, so they can go to it.
        const active = buyerId === null ? null : await this.tenantDb.withTenant(orgId, (tx) => findActiveHold(tx, eventId, buyerId));
        throw active ? alreadyActive(active) : error;
      }
      return this.placeOnce(orgId, eventId, buyerId, input);
    }
  }

  get(buyer: Buyer, holdId: string) {
    return this.tenantDb.withTenant(buyer.orgId, async (tx) => {
      const [hold] = await tx
        .select({
          id: holds.id,
          eventId: holds.eventId,
          status: holds.status,
          totalMinor: holds.totalMinor,
          currency: holds.currency,
          seatIds: holds.seatIds,
          checkoutId: holds.checkoutId,
          expiresAt: holds.expiresAt,
        })
        .from(holds)
        .where(ownHold(holdId, buyer.userId));
      if (!hold) throw new NotFoundException('Hold not found');
      const generalAdmission = quantitiesBySection(await gaItemsOf(tx, [holdId]));
      const seats = await tx
        .select({ section: venueSections.name, row: venueSeats.rowLabel, number: venueSeats.seatNumber })
        .from(venueSeats)
        .innerJoin(venueSections, eq(venueSections.id, venueSeats.sectionId))
        .where(inArray(venueSeats.id, hold.seatIds))
        .orderBy(venueSeats.id);
      const now = this.clock.now();
      // `now`, because a phone's own clock may be minutes off and its countdown must not be.
      return { ...hold, status: visibleHoldStatus(hold, now), seats, generalAdmission, now };
    });
  }

  /**
   * Confirms a hold sold outside Kataar's payments: a box office sale or complimentary tickets. Money that does not
   * pass through Kataar is not in its ledger. A hold whose checkout is open waits for that payment instead.
   */
  confirm(principal: Principal, holdId: string) {
    assertManager(principal);
    return this.tenantDb.withTenant(principal.orgId, (tx) =>
      this.confirmInTransaction(tx, principal.orgId, holdId, auditActorFor(principal), null),
    );
  }

  /** Confirms a buyer's hold on free tickets, which has nothing to check out. */
  claimFree(buyer: Buyer, holdId: string) {
    return this.tenantDb.withTenant(buyer.orgId, async (tx) => {
      const hold = await lockHold(tx, holdId, buyer.userId);
      if (hold.totalMinor > 0) throw new DomainError('hold.not_free', 'These tickets have a price; pay for them through a checkout');
      return this.confirmInTransaction(tx, buyer.orgId, holdId, auditActorFor(buyer), null);
    });
  }

  /** Confirms a hold its checkout has been paid for, inside the checkout's transaction (with its ledger entry). */
  confirmForCheckout(tx: Tx, orgId: string, holdId: string, checkoutId: string) {
    return this.confirmInTransaction(tx, orgId, holdId, { type: 'system' }, checkoutId);
  }

  /**
   * Locks a hold a checkout is starting for, and says which checkout already owns it. A hold no checkout owns yet must
   * still be confirmable.
   */
  async lockForCheckout(tx: Tx, holdId: string, buyerId: string | null) {
    const hold = await lockHold(tx, holdId, buyerId);
    if (hold.checkoutId === null) assertConfirmable(hold, this.clock.now());
    return { checkoutId: hold.checkoutId, totalMinor: hold.totalMinor, currency: hold.currency, expiresAt: hold.expiresAt };
  }

  /** Until the hold expires, only this checkout can confirm it, and it cannot be released (null frees it again). */
  async setCheckout(tx: Tx, holdId: string, checkoutId: string | null): Promise<void> {
    await tx.update(holds).set({ checkoutId }).where(eq(holds.id, holdId));
  }

  /** Cancels a sold booking and puts its seats and places back on sale, once. False if it was already cancelled. */
  async cancelBooking(tx: Tx, bookingId: string): Promise<boolean> {
    const [booking] = await tx
      .select({ orgId: bookings.orgId, eventId: bookings.eventId, holdId: bookings.holdId, cancelledAt: bookings.cancelledAt, seatIds: holds.seatIds })
      .from(bookings)
      .innerJoin(holds, eq(holds.id, bookings.holdId))
      .where(eq(bookings.id, bookingId))
      .for('update', { of: bookings });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.cancelledAt !== null) return false;

    if (booking.seatIds.length > 0) {
      await tx
        .update(eventSeats)
        .set({ status: 'available', bookingId: null })
        .where(and(eq(eventSeats.eventId, booking.eventId), inArray(eventSeats.seatId, booking.seatIds), eq(eventSeats.bookingId, bookingId)));
    }
    for (const item of await gaItemsOf(tx, [booking.holdId])) {
      await tx.update(gaBuckets).set({ sold: sql`${gaBuckets.sold} - ${item.quantity}` }).where(eq(gaBuckets.id, item.bucketId));
    }
    const cancelledAt = this.clock.now();
    await tx.update(bookings).set({ cancelledAt }).where(eq(bookings.id, bookingId));
    await cancelTickets(tx, bookingId, cancelledAt);
    await recordEvent(tx, { orgId: booking.orgId, type: 'booking.cancelled', bookingId });
    return true;
  }

  private async confirmInTransaction(tx: Tx, orgId: string, holdId: string, actor: AuditActor, checkoutId: string | null) {
      const hold = await lockHold(tx, holdId, null);
      const now = this.clock.now(); // read after the lock, which may have been waited for
      assertConfirmable(hold, now);
      assertNoOpenPayment(hold, now, checkoutId);

      const booking = oneRow(
        await tx
          .insert(bookings)
          .values({ orgId, eventId: hold.eventId, holdId, totalMinor: hold.totalMinor, currency: hold.currency, createdAt: now })
          .returning({ id: bookings.id, createdAt: bookings.createdAt }),
      );
      const soldSeats = await tx
        .update(eventSeats)
        .set({ status: 'sold', bookingId: booking.id, holdId: null, holdExpiresAt: null })
        .where(seatsStillHeldBy(hold.eventId, [{ id: holdId, seatIds: hold.seatIds }]))
        .returning({ seatId: eventSeats.seatId, sectionId: eventSeats.sectionId, ticketTypeId: eventSeats.ticketTypeId });
      // An API instance whose clock runs ahead may already have given an expired seat of this hold to a new buyer.
      if (soldSeats.length !== hold.seatIds.length) throw new ConflictError('hold.expired', 'This hold has expired');

      const gaItems = await gaItemsOf(tx, [holdId]);
      for (const item of gaItems) {
        await tx
          .update(gaBuckets)
          .set({ held: sql`${gaBuckets.held} - ${item.quantity}`, sold: sql`${gaBuckets.sold} + ${item.quantity}` })
          .where(eq(gaBuckets.id, item.bucketId));
      }
      await tx.update(holds).set({ status: 'confirmed' }).where(eq(holds.id, holdId));
      await issueTickets(tx, {
        orgId,
        eventId: hold.eventId,
        bookingId: booking.id,
        ownerId: hold.buyerId,
        soldAt: now,
        seats: soldSeats,
        generalAdmission: gaItems,
      });
      await recordEvent(tx, { orgId, type: 'booking.confirmed', bookingId: booking.id });

      await this.audit.record(tx, orgId, {
        actor,
        action: 'booking.created',
        target: { type: 'booking', id: booking.id },
        metadata: { holdId, totalMinor: hold.totalMinor, currency: hold.currency },
      });
      return {
        id: booking.id,
        holdId,
        eventId: hold.eventId,
        totalMinor: hold.totalMinor,
        currency: hold.currency,
        createdAt: booking.createdAt,
        seatIds: soldSeats.map((seat) => seat.seatId).toSorted(),
        generalAdmission: quantitiesBySection(gaItems),
      };
  }

  async release(principal: Principal, holdId: string): Promise<void> {
    const buyerId = buyerScope(principal);
    const freed = await this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const hold = await lockHold(tx, holdId, buyerId);
      switch (releaseAction(hold.status)) {
        case 'nothing':
          return null;
        case 'free_inventory': {
          assertNoOpenPayment(hold, this.clock.now(), null);
          const seatIndexes = await freeHeldInventory(tx, hold.eventId, [{ id: holdId, seatIds: hold.seatIds }]);
          await tx.update(holds).set({ status: 'released' }).where(eq(holds.id, holdId));
          return { eventId: hold.eventId, seatIndexes };
        }
      }
    });
    if (freed) this.liveSeats.mark(freed.eventId, freed.seatIndexes, 'free');
  }

  private async placeOnce(orgId: string, eventId: string, buyerId: string | null, input: PlaceHoldDto) {
    const now = this.clock.now();
    const { seatIndexes, ...placed } = await this.tenantDb.withTenant(orgId, async (tx) => {
      const event = await findEventOnSale(tx, eventId);
      const request = normalizeHoldRequest(input, event);
      if (buyerId !== null) await assertNoActiveHold(tx, eventId, buyerId);

      // 1. Check everything the buyer asked for is free, and price it.
      const seats = await lockFreeSeats(tx, eventId, request.seatIds, now);
      const gaLines = await gaPriceLines(tx, eventId, request.generalAdmission);
      const { totalMinor, currency } = holdTotal([...seats.map((seat) => ({ ...seat, quantity: 1 })), ...gaLines]);

      // 2. Take it.
      const [hold] = await tx
        .insert(holds)
        .values({
          orgId,
          eventId,
          buyerId,
          totalMinor,
          currency,
          seatIds: request.seatIds,
          createdAt: now,
          expiresAt: new Date(now.getTime() + event.holdTtlSeconds * 1000),
        })
        // Only holds_buyer_active_unique can conflict: the same buyer's other request got here first.
        .onConflictDoNothing()
        .returning({ id: holds.id, status: holds.status, expiresAt: holds.expiresAt });
      if (!hold) throw alreadyActive();
      if (request.seatIds.length > 0) {
        await tx
          .update(eventSeats)
          .set({ status: 'held', holdId: hold.id, holdExpiresAt: hold.expiresAt })
          .where(and(eq(eventSeats.eventId, eventId), inArray(eventSeats.seatId, request.seatIds)));
      }
      for (const line of request.generalAdmission) {
        const allocation = (await takeFromOneBucket(tx, eventId, line)) ?? (await takeAcrossBuckets(tx, eventId, line));
        await tx.insert(holdGaItems).values(allocation.map((part) => ({ orgId, eventId, holdId: hold.id, ...part })));
      }

      return {
        ...hold,
        eventId,
        totalMinor,
        currency,
        seatIds: request.seatIds,
        generalAdmission: request.generalAdmission,
        seatIndexes: seats.map((seat) => seat.seatIndex),
      };
    });
    this.liveSeats.mark(eventId, seatIndexes, 'taken');
    return placed;
  }

  /**
   * Marks expired holds (all of the event's, or one buyer's) as expired and gives their seats and general admission
   * places back. Returns how many it took back, at most RECLAIM_BATCH.
   */
  reclaimExpiredHolds(orgId: string, eventId: string, buyerId: string | null = null): Promise<number> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      // Two buyers reclaiming at once each take different holds.
      const expired = await tx
        .select({ id: holds.id, seatIds: holds.seatIds })
        .from(holds)
        .where(
          and(
            eq(holds.eventId, eventId),
            eq(holds.status, 'active'),
            lte(holds.expiresAt, now),
            buyerId === null ? undefined : eq(holds.buyerId, buyerId),
          ),
        )
        .orderBy(holds.id)
        .limit(RECLAIM_BATCH)
        .for('update', { skipLocked: true });
      if (expired.length === 0) return 0;

      await freeHeldInventory(tx, eventId, expired);
      await tx.update(holds).set({ status: 'expired' }).where(inArray(holds.id, expired.map((hold) => hold.id)));
      return expired.length;
    });
  }
}

async function findEventOnSale(tx: Tx, eventId: string) {
  const [event] = await tx
    .select({ status: events.status, holdTtlSeconds: events.holdTtlSeconds, maxTicketsPerHold: events.maxTicketsPerHold })
    .from(events)
    .where(eq(events.id, eventId));
  if (!event) throw new NotFoundException('Event not found');
  assertEventOnSale(event.status);
  return event;
}

const alreadyActive = (details?: { holdId: string; expiresAt: Date }) =>
  new ConflictError('hold.already_active', 'You already hold tickets for this event; pay for them or release them first', details);

/** Also throws for the buyer's expired hold, which the caller then takes back. */
async function assertNoActiveHold(tx: Tx, eventId: string, buyerId: string): Promise<void> {
  const active = await findActiveHold(tx, eventId, buyerId);
  if (active) throw alreadyActive(active);
}

async function findActiveHold(tx: Tx, eventId: string, buyerId: string) {
  const [active] = await tx
    .select({ holdId: holds.id, expiresAt: holds.expiresAt })
    .from(holds)
    .where(and(eq(holds.eventId, eventId), eq(holds.buyerId, buyerId), eq(holds.status, 'active')));
  return active ?? null;
}

/** Another buyer's hold does not match, so it is "not found" rather than "forbidden": ids reveal nothing. */
const ownHold = (holdId: string, buyerId: string | null) => and(eq(holds.id, holdId), buyerId === null ? undefined : eq(holds.buyerId, buyerId));

async function lockHold(tx: Tx, holdId: string, buyerId: string | null) {
  const [hold] = await tx
    .select({
      eventId: holds.eventId,
      buyerId: holds.buyerId,
      status: holds.status,
      expiresAt: holds.expiresAt,
      totalMinor: holds.totalMinor,
      currency: holds.currency,
      seatIds: holds.seatIds,
      checkoutId: holds.checkoutId,
    })
    .from(holds)
    .where(ownHold(holdId, buyerId))
    .for('update');
  if (!hold) throw new NotFoundException('Hold not found');
  return hold;
}

/**
 * Locks the requested seats in seat-id order, skipping any another buyer has locked right now, and checks each is free.
 * Throws `hold.unknown_seat` (422) for seats that are not part of the event and `hold.seats_unavailable` (409) for taken ones.
 */
async function lockFreeSeats(tx: Tx, eventId: string, seatIds: string[], now: Date) {
  if (seatIds.length === 0) return [];
  const lockedSeats = await tx
    .select({
      seatId: eventSeats.seatId,
      seatIndex: eventSeats.seatIndex,
      status: eventSeats.status,
      holdExpiresAt: eventSeats.holdExpiresAt,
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
  if (lockedByOthers.length > 0) await assertSeatsBelongToEvent(tx, eventId, lockedByOthers);

  const taken = [...lockedByOthers, ...lockedSeats.filter((seat) => !isSeatFree(seat, now)).map((seat) => seat.seatId)];
  if (taken.length > 0) {
    throw new ConflictError('hold.seats_unavailable', 'Some seats are no longer available', { seatIds: taken.toSorted() });
  }
  return lockedSeats;
}

async function assertSeatsBelongToEvent(tx: Tx, eventId: string, seatIds: string[]): Promise<void> {
  const known = await tx
    .select({ seatId: eventSeats.seatId })
    .from(eventSeats)
    .where(and(eq(eventSeats.eventId, eventId), inArray(eventSeats.seatId, seatIds)));
  const knownIds = new Set(known.map((seat) => seat.seatId));
  const unknown = seatIds.filter((id) => !knownIds.has(id));
  if (unknown.length > 0) throw new DomainError('hold.unknown_seat', 'Some seats are not part of this event', { seatIds: unknown });
}

/** The price of each general admission line. Throws `hold.unknown_section` for a section that is not general admission in this event. */
async function gaPriceLines(tx: Tx, eventId: string, lines: GeneralAdmissionLine[]) {
  if (lines.length === 0) return [];
  // Priced from the event's static section map, never from ga_buckets: every hold and sale rewrites those few rows,
  // and reading them here made concurrent buyers queue on the same pages (7.5 ms a query at 150 checkouts/s).
  const sections = await tx
    .select({ sectionId: eventSections.sectionId, priceMinor: ticketTypes.priceMinor, currency: ticketTypes.currency })
    .from(eventSections)
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
    .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
    .where(
      and(
        eq(eventSections.eventId, eventId),
        inArray(eventSections.sectionId, lines.map((line) => line.sectionId)),
        eq(venueSections.kind, 'general_admission'),
      ),
    );
  const priceBySection = new Map(sections.map(({ sectionId, ...price }) => [sectionId, price]));

  return lines.map((line) => {
    const price = priceBySection.get(line.sectionId);
    if (!price) throw new DomainError('hold.unknown_section', 'Not a general admission section of this event', { sectionId: line.sectionId });
    return { ...price, quantity: line.quantity };
  });
}

/** Fast path: one random bucket that fits the whole quantity and that no other buyer is touching right now. */
async function takeFromOneBucket(tx: Tx, eventId: string, line: GeneralAdmissionLine): Promise<BucketAllocation[] | null> {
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
  if (!bucket) return null;

  await tx.update(gaBuckets).set({ held: sql`${gaBuckets.held} + ${line.quantity}` }).where(eq(gaBuckets.id, bucket.id));
  return [{ bucketId: bucket.id, quantity: line.quantity }];
}

/**
 * Slow path, near sell-out: waits for every bucket of the section, locked in id order so two buyers can never
 * deadlock each other, then spreads the quantity across whatever is left.
 */
async function takeAcrossBuckets(tx: Tx, eventId: string, line: GeneralAdmissionLine): Promise<BucketAllocation[]> {
  const buckets = await tx
    .select({ bucketId: gaBuckets.id, remaining: sql<number>`${gaBuckets.capacity} - ${gaBuckets.held} - ${gaBuckets.sold}`.mapWith(Number) })
    .from(gaBuckets)
    .where(and(eq(gaBuckets.eventId, eventId), eq(gaBuckets.sectionId, line.sectionId)))
    .orderBy(gaBuckets.id)
    .for('update');
  const allocation = allocateAcrossBuckets(buckets, line.quantity);
  if (!allocation) throw new ConflictError('hold.sold_out', 'Not enough places left in this section', { sectionId: line.sectionId });

  for (const part of allocation) {
    await tx.update(gaBuckets).set({ held: sql`${gaBuckets.held} + ${part.quantity}` }).where(eq(gaBuckets.id, part.bucketId));
  }
  return allocation;
}

interface HeldSeats {
  id: string;
  seatIds: string[];
}

/** The seats of these holds that still carry their hold id: a seat re-held by a newer hold is not theirs any more. */
function seatsStillHeldBy(eventId: string, heldSeats: HeldSeats[]) {
  return and(
    eq(eventSeats.eventId, eventId),
    inArray(eventSeats.seatId, heldSeats.flatMap((hold) => hold.seatIds)),
    inArray(eventSeats.holdId, heldSeats.map((hold) => hold.id)),
  );
}

/** Gives back the seats and general admission places of holds that will not be confirmed. Returns the freed seats' indexes. */
async function freeHeldInventory(tx: Tx, eventId: string, heldSeats: HeldSeats[]): Promise<number[]> {
  let freed: { seatIndex: number }[] = [];
  if (heldSeats.some((hold) => hold.seatIds.length > 0)) {
    freed = await tx
      .update(eventSeats)
      .set({ status: 'available', holdId: null, holdExpiresAt: null })
      .where(seatsStillHeldBy(eventId, heldSeats))
      .returning({ seatIndex: eventSeats.seatIndex });
  }
  for (const item of await gaItemsOf(tx, heldSeats.map((hold) => hold.id))) {
    await tx.update(gaBuckets).set({ held: sql`${gaBuckets.held} - ${item.quantity}` }).where(eq(gaBuckets.id, item.bucketId));
  }
  return freed.map((seat) => seat.seatIndex);
}

/** General admission places taken by the holds, one row per bucket, in bucket-id order (the lock order everywhere). */
function gaItemsOf(tx: Tx, holdIds: string[]) {
  return tx
    .select({
      bucketId: holdGaItems.bucketId,
      sectionId: gaBuckets.sectionId,
      ticketTypeId: gaBuckets.ticketTypeId,
      quantity: sql<number>`sum(${holdGaItems.quantity})`.mapWith(Number),
    })
    .from(holdGaItems)
    .innerJoin(gaBuckets, eq(gaBuckets.id, holdGaItems.bucketId))
    .where(inArray(holdGaItems.holdId, holdIds))
    .groupBy(holdGaItems.bucketId, gaBuckets.sectionId, gaBuckets.ticketTypeId)
    .orderBy(holdGaItems.bucketId);
}

function quantitiesBySection(items: { sectionId: string; quantity: number }[]) {
  const totals = new Map<string, number>();
  for (const item of items) totals.set(item.sectionId, (totals.get(item.sectionId) ?? 0) + item.quantity);
  return [...totals].map(([sectionId, quantity]) => ({ sectionId, quantity })).toSorted((a, b) => a.sectionId.localeCompare(b.sectionId));
}
