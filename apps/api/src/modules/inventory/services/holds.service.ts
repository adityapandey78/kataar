import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, lte } from 'drizzle-orm';
import type { HoldView } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import type { Tx } from '@/common/db/db.js';
import { eventSeats, events, holdGaItems, holds, venueSeats, venueSections } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Buyer, Principal } from '@/common/types/principal.js';
import { buyerScope } from '@/modules/auth/helpers/permissions.js';
import { assertBuyerMayHold, assertWithinPersonLimit, unpaidSince } from '@/modules/inventory/domain/buyer-limits.js';
import { assertAdmitted, assertConfirmable, assertEventOnSale, assertNoOpenPayment, assertNotCancelled, assertNotStopped, assertSalesOpen, assertStillSelling, releaseAction, visibleHoldStatus } from '@/modules/inventory/domain/hold-lifecycle.js';
import { normalizeHoldRequest, quantitiesBySection } from '@/modules/inventory/domain/hold-request.js';
import { holdTotal } from '@/modules/inventory/domain/pricing.js';
import type { PlaceHoldDto } from '@/modules/inventory/dto/place-hold.dto.js';
import { gaPriceLines, lockFreeSeats, takeAcrossBuckets, takeFromOneBucket } from '@/modules/inventory/repositories/free-inventory.js';
import { freeHeldInventory, gaItemsOf } from '@/modules/inventory/repositories/held-inventory.js';
import { buyerRecord, findActiveHold, haltOf, lockHold, ownHold } from '@/modules/inventory/repositories/holds.js';
import { Admissions } from '@/modules/inventory/services/admissions.js';
import { HoldSpeed } from '@/modules/inventory/services/hold-speed.js';
import { LiveSeats } from '@/modules/inventory/services/live-seats.js';
import { BotCheck } from '@/modules/shield/services/bot-check.js';

/** How many expired holds one transaction takes back, and how many of those one call does at most. */
const RECLAIM_BATCH = 100;
const MAX_RECLAIM_BATCHES = 20;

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
    private readonly liveSeats: LiveSeats,
    private readonly admissions: Admissions,
    private readonly speed: HoldSpeed,
    private readonly botCheck: BotCheck,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** `admission` is what the gate gave a buyer who waited, for an event with a waiting room. `check` is what their browser has solved. */
  async place(principal: Principal, eventId: string, input: PlaceHoldDto, { admission, check }: { admission?: string; check?: string } = {}) {
    const buyerId = buyerScope(principal, 'sale.operate');
    const admittedAt = buyerId === null ? null : await this.admissions.admittedAt(admission, eventId, buyerId);
    // Whoever waited has solved it before. For the others it comes before Postgres is asked anything about the event
    if (buyerId !== null && admittedAt === null) await this.botCheck.require(eventId, buyerId, check);
    const place = () => this.placeOrReclaim(principal.orgId, eventId, buyerId, input, admittedAt);
    if (buyerId === null || admittedAt === null) return place();

    const hold = await this.speed.measure(eventId, place);
    this.admissions.leave(eventId, buyerId);
    return hold;
  }

  /** When expired holds may be what is in the way, takes them back and tries once more. */
  private async placeOrReclaim(orgId: string, eventId: string, buyerId: string | null, input: PlaceHoldDto, admittedAt: Date | null) {
    try {
      return await this.placeOnce(orgId, eventId, buyerId, input, admittedAt);
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      let reclaimed = 0;
      switch (error.code) {
        // Whoever may not hold anything costs as little as possible, and hears why and not of a hold that ran out
        case 'hold.event_not_on_sale':
        case 'hold.event_started':
        case 'hold.sales_ended':
        case 'hold.sales_not_open':
        case 'hold.not_admitted':
        case 'hold.person_limit':
        case 'hold.admission_used':
        case 'hold.too_many_unpaid':
          throw error;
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
      return this.placeOnce(orgId, eventId, buyerId, input, admittedAt);
    }
  }

  /** For whoever is about to queue for tickets they could not have. The hold itself counts again. */
  async assertMayHaveMore({ orgId, userId }: Buyer, eventId: string, maxTicketsPerPerson: number): Promise<void> {
    const { tickets } = await this.tenantDb.withTenant(orgId, (tx) => buyerRecord(tx, eventId, userId, null, this.clock.now()));
    assertWithinPersonLimit(maxTicketsPerPerson, tickets, 1);
  }

  get(buyer: Buyer, holdId: string): Promise<HoldView> {
    return this.tenantDb.withTenant(buyer.orgId, async (tx) => {
      const [hold] = await tx
        .select({
          id: holds.id,
          eventId: holds.eventId,
          status: holds.status,
          totalMinor: holds.totalMinor,
          bookingFeeMinor: holds.bookingFeeMinor,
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
      return { ...hold, status: visibleHoldStatus(hold, now), seats, generalAdmission, now };
    });
  }

  /**
   * Locks a hold a checkout is starting for, and says which checkout already owns it. A hold no checkout owns yet must
   * still be confirmable.
   */
  async lockForCheckout(tx: Tx, holdId: string, buyerId: string | null) {
    const hold = await lockHold(tx, holdId, buyerId);
    const { stopped, cancelled } = await haltOf(tx, hold.eventId, holdId);
    // Also for a payment that is open: whoever pays now gets it back
    if (hold.status === 'active') assertNotCancelled(cancelled);
    if (hold.checkoutId === null) {
      assertConfirmable(hold, this.clock.now());
      assertNotStopped(stopped);
    }
    return { checkoutId: hold.checkoutId, totalMinor: hold.totalMinor, bookingFeeMinor: hold.bookingFeeMinor, currency: hold.currency, expiresAt: hold.expiresAt };
  }

  /** Until the hold expires, only this checkout can confirm it, and it cannot be released (null frees it again). */
  async setCheckout(tx: Tx, holdId: string, checkoutId: string | null): Promise<void> {
    await tx.update(holds).set({ checkoutId }).where(eq(holds.id, holdId));
  }

  async release(principal: Principal, holdId: string): Promise<void> {
    const buyerId = buyerScope(principal, 'sale.operate');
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

  private async placeOnce(orgId: string, eventId: string, buyerId: string | null, input: PlaceHoldDto, admittedAt: Date | null) {
    const now = this.clock.now();
    const { seatIndexes, ...placed } = await this.tenantDb.withTenant(orgId, async (tx) => {
      const event = await findEventOnSale(tx, eventId);
      const request = normalizeHoldRequest(input, event);
      const assertMayHold = async (buyer: string) =>
        assertBuyerMayHold(event, await buyerRecord(tx, eventId, buyer, event.waitingRoom ? admittedAt : null, unpaidSince(now, event.holdTtlSeconds)), request.totalTickets);
      if (buyerId !== null) {
        assertSalesOpen(event.salesOpenAt, now);
        assertStillSelling(event, now);
        assertAdmitted(event, admittedAt);
        await assertNoActiveHold(tx, eventId, buyerId);
        // Before a seat is locked, or whoever is refused could keep it from others by asking on
        await assertMayHold(buyerId);
      }

      // 1. Check everything the buyer asked for is free, and price it.
      const seats = await lockFreeSeats(tx, eventId, request.seatIds, now);
      const gaLines = await gaPriceLines(tx, eventId, request.generalAdmission);
      const { totalMinor, bookingFeeMinor, currency } = holdTotal([...seats.map((seat) => ({ ...seat, quantity: 1 })), ...gaLines]);

      // 2. Take it.
      const [hold] = await tx
        .insert(holds)
        .values({
          orgId,
          eventId,
          buyerId,
          totalMinor,
          bookingFeeMinor,
          currency,
          seatIds: request.seatIds,
          admittedAt,
          fromExplore: buyerId !== null && input.fromExplore === true,
          createdAt: now,
          expiresAt: new Date(now.getTime() + event.holdTtlSeconds * 1000),
        })
        // Only holds_buyer_active_unique can conflict: the same buyer's other request got here first.
        .onConflictDoNothing()
        .returning({ id: holds.id, status: holds.status, expiresAt: holds.expiresAt });
      if (!hold) throw alreadyActive();
      // Again, now that this hold keeps the buyer's other requests out: before it, one of them could still buy unseen
      if (buyerId !== null) await assertMayHold(buyerId);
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
        bookingFeeMinor,
        currency,
        seatIds: request.seatIds,
        generalAdmission: request.generalAdmission,
        seatIndexes: seats.map((seat) => seat.seatIndex),
      };
    });
    this.liveSeats.mark(eventId, seatIndexes, 'taken');
    return placed;
  }

  /** Without this, places in lapsed holds look sold, and nobody would try to buy them. */
  async reclaimAllExpiredHolds(orgId: string, eventId: string): Promise<void> {
    for (let batch = 0; batch < MAX_RECLAIM_BATCHES; batch++) {
      if ((await this.reclaimExpiredHolds(orgId, eventId)) < RECLAIM_BATCH) return;
    }
  }

  /**
   * Marks expired holds (all of the event's, or one buyer's) as expired and gives their seats and general admission
   * places back. Returns how many it took back, at most RECLAIM_BATCH.
   */
  private reclaimExpiredHolds(orgId: string, eventId: string, buyerId: string | null = null): Promise<number> {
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
    .select({ status: events.status, startsAt: events.startsAt, salesEndAt: events.salesEndAt, holdTtlSeconds: events.holdTtlSeconds, maxTicketsPerHold: events.maxTicketsPerHold, maxTicketsPerPerson: events.maxTicketsPerPerson, salesOpenAt: events.salesOpenAt, waitingRoom: events.waitingRoom })
    .from(events)
    .where(eq(events.id, eventId));
  if (!event) throw new NotFoundException('Event not found');
  assertEventOnSale(event.status);
  return event;
}

const alreadyActive = (details?: { holdId: string; expiresAt: Date }) =>
  new ConflictError('hold.already_active', 'You are already holding tickets for this event. Pay for them, or let them go first.', details);

/** Also throws for the buyer's expired hold, which the caller then takes back. */
async function assertNoActiveHold(tx: Tx, eventId: string, buyerId: string): Promise<void> {
  const active = await findActiveHold(tx, eventId, buyerId);
  if (active) throw alreadyActive(active);
}
