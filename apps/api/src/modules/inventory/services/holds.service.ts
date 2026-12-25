import { Inject, Injectable } from '@nestjs/common';
import { addSeconds } from 'date-fns';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { HOLD_ERROR, HOLD_STATUS, type HoldView, PERMISSION } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { SEAT_STATUS } from '@/common/constants/inventory.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import {
  eventSeats,
  events,
  holdGaItems,
  holds,
  venueSeats,
  venueSections,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Buyer, Principal } from '@/common/types/principal.js';
import { buyerScope } from '@/modules/auth/helpers/permissions.js';
import { LIVE_SEAT_STATE, RELEASE_ACTION } from '@/modules/inventory/constants/inventory.js';
import {
  assertBuyersCanHave,
  assertPriceSeen,
  bestBatch,
} from '@/modules/inventory/domain/batches.js';
import {
  assertBuyerMayHold,
  assertWithinPersonLimit,
  unpaidSince,
} from '@/modules/inventory/domain/buyer-limits.js';
import {
  assertAdmitted,
  assertConfirmable,
  assertEventOnSale,
  assertNoOpenPayment,
  assertNotCancelled,
  assertNotStopped,
  assertSalesOpen,
  assertStillSelling,
  releaseAction,
  visibleHoldStatus,
} from '@/modules/inventory/domain/hold-lifecycle.js';
import {
  normalizeHoldRequest,
  quantitiesBySection,
} from '@/modules/inventory/domain/hold-request.js';
import { byTicketType, holdTotal } from '@/modules/inventory/domain/pricing.js';
import { currentOpening } from '@/modules/inventory/domain/sales-windows.js';
import type { PlaceHoldDto } from '@/modules/inventory/dto/place-hold.dto.js';
import { takeFromBatches } from '@/modules/inventory/repositories/batch-buckets.js';
import { batchesByType, insertHoldBatches } from '@/modules/inventory/repositories/batches.js';
import {
  gaPriceLines,
  lockFreeSeats,
  takeAcrossBuckets,
  takeFromOneBucket,
} from '@/modules/inventory/repositories/free-inventory.js';
import { freeHeldInventory, gaItemsOf } from '@/modules/inventory/repositories/held-inventory.js';
import {
  buyerRecord,
  findActiveHold,
  eventSalesState,
  lockHold,
  ownHold,
} from '@/modules/inventory/repositories/holds.js';
import { Admissions } from '@/modules/inventory/services/admissions.js';
import { HoldSpeed } from '@/modules/inventory/services/hold-speed.js';
import { LiveSeats } from '@/modules/inventory/services/live-seats.js';
import type { Batch, SkippedBatch } from '@/modules/inventory/types/domain.js';
import type { BatchLine } from '@/modules/inventory/types/repositories.js';
import { BotCheck } from '@/modules/shield/services/bot-check.js';

/** How often one request takes back holds that ran out and may be in its way, and tries again. */
const TRIES_AGAIN = 2;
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
  async place(
    principal: Principal,
    eventId: string,
    input: PlaceHoldDto,
    { admission, check }: { admission?: string; check?: string } = {},
  ) {
    const buyerId = buyerScope(principal, PERMISSION.SALE_OPERATE);
    const admittedAt =
      buyerId === null ? null : await this.admissions.admittedAt(admission, eventId, buyerId);
    // Whoever waited has solved it before. For the others it comes before Postgres is asked anything about the event
    if (buyerId !== null && admittedAt === null) {
      await this.botCheck.require(eventId, buyerId, check);
    }
    const place = () => this.placeOrReclaim(principal.orgId, eventId, buyerId, input, admittedAt);
    if (buyerId === null || admittedAt === null) {
      return place();
    }

    const hold = await this.speed.measure(eventId, place);
    this.admissions.leave(eventId, buyerId);
    return hold;
  }

  /** When expired holds may be what is in the way, takes them back and tries again. */
  private async placeOrReclaim(
    orgId: string,
    eventId: string,
    buyerId: string | null,
    input: PlaceHoldDto,
    admittedAt: Date | null,
    triesLeft = TRIES_AGAIN,
  ): ReturnType<HoldsService['placeOnce']> {
    const again = () =>
      this.placeOrReclaim(orgId, eventId, buyerId, input, admittedAt, triesLeft - 1);
    try {
      return await this.placeOnce(orgId, eventId, buyerId, input, admittedAt, triesLeft === 0);
    } catch (error) {
      if (!(error instanceof ConflictError) || triesLeft === 0) {
        throw error;
      }
      let reclaimed = 0;
      switch (error.code) {
        // Whoever may not hold anything costs as little as possible, and hears why and not of a hold that ran out
        case HOLD_ERROR.EVENT_NOT_ON_SALE:
        case HOLD_ERROR.EVENT_STARTED:
        case HOLD_ERROR.SALES_ENDED:
        case HOLD_ERROR.SALES_NOT_OPEN:
        case HOLD_ERROR.NOT_ADMITTED:
        case HOLD_ERROR.PERSON_LIMIT:
        case HOLD_ERROR.ADMISSION_USED:
        case HOLD_ERROR.TOO_MANY_UNPAID:
        case HOLD_ERROR.BETWEEN_BATCHES:
        case HOLD_ERROR.TOO_FEW_IN_BATCH:
        case HOLD_ERROR.PRICE_CHANGED:
          throw error;
        case HOLD_ERROR.BATCH_HAS_LAPSED:
          await this.reclaimExpiredHolds(orgId, eventId);
          return again();
        case HOLD_ERROR.SOLD_OUT:
          reclaimed = await this.reclaimExpiredHolds(orgId, eventId);
          break;
        case HOLD_ERROR.ALREADY_ACTIVE:
          reclaimed = await this.reclaimExpiredHolds(orgId, eventId, buyerId);
          break;
      }
      if (reclaimed === 0) {
        // The buyer's own other request may be what got in the way: name its hold, so they can go to it.
        const active =
          buyerId === null
            ? null
            : await this.tenantDb.withTenant(orgId, (tx) => findActiveHold(tx, eventId, buyerId));
        throw active ? alreadyActive(active) : error;
      }
      return again();
    }
  }

  /** For whoever is about to queue for tickets they could not have. The hold itself counts again. */
  async assertMayHaveMore(
    { orgId, userId }: Buyer,
    eventId: string,
    maxTicketsPerPerson: number,
  ): Promise<void> {
    const { tickets } = await this.tenantDb.withTenant(orgId, (tx) =>
      buyerRecord(tx, eventId, userId, null, this.clock.now()),
    );
    assertWithinPersonLimit(maxTicketsPerPerson, tickets, 1);
  }

  get(buyer: Buyer, holdId: string): Promise<HoldView> {
    return this.tenantDb.withTenant(buyer.orgId, async (tx) => {
      const hold = firstOrNotFound(
        await tx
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
          .where(ownHold(holdId, buyer.userId)),
        'Hold',
      );
      const generalAdmission = quantitiesBySection(await gaItemsOf(tx, [holdId]));
      const seats = await tx
        .select({
          section: venueSections.name,
          row: venueSeats.rowLabel,
          number: venueSeats.seatNumber,
        })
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
    const { stopped, cancelled } = await eventSalesState(tx, hold.eventId, holdId);
    // Also for a payment that is open: whoever pays now gets it back
    if (hold.status === HOLD_STATUS.ACTIVE) {
      assertNotCancelled(cancelled);
    }
    if (hold.checkoutId === null) {
      assertConfirmable(hold, this.clock.now());
      assertNotStopped(stopped);
    }
    return {
      checkoutId: hold.checkoutId,
      totalMinor: hold.totalMinor,
      bookingFeeMinor: hold.bookingFeeMinor,
      currency: hold.currency,
      expiresAt: hold.expiresAt,
    };
  }

  /** Until the hold expires, only this checkout can confirm it, and it cannot be released (null frees it again). */
  async setCheckout(tx: Tx, holdId: string, checkoutId: string | null): Promise<void> {
    await tx.update(holds).set({ checkoutId }).where(eq(holds.id, holdId));
  }

  async release(principal: Principal, holdId: string): Promise<void> {
    const buyerId = buyerScope(principal, PERMISSION.SALE_OPERATE);
    const freed = await this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const hold = await lockHold(tx, holdId, buyerId);
      switch (releaseAction(hold.status)) {
        case RELEASE_ACTION.NOTHING:
          return null;
        case RELEASE_ACTION.FREE_INVENTORY: {
          assertNoOpenPayment(hold, this.clock.now(), null);
          const seatIndexes = await freeHeldInventory(
            tx,
            hold.eventId,
            [{ id: holdId, seatIds: hold.seatIds }],
            this.clock.now(),
          );
          await tx.update(holds).set({ status: HOLD_STATUS.RELEASED }).where(eq(holds.id, holdId));
          return { eventId: hold.eventId, seatIndexes };
        }
      }
    });
    if (freed) {
      this.liveSeats.mark(freed.eventId, freed.seatIndexes, LIVE_SEAT_STATE.FREE);
    }
  }

  private async placeOnce(
    orgId: string,
    eventId: string,
    buyerId: string | null,
    input: PlaceHoldDto,
    admittedAt: Date | null,
    isLastTry: boolean,
  ) {
    const now = this.clock.now();
    const { seatIndexes, ...placed } = await this.tenantDb.withTenant(orgId, async (tx) => {
      const event = await findEventOnSale(tx, eventId);
      const types = event.hasBatches
        ? await batchesByType(tx, eventId, now)
        : new Map<string, Batch[]>();
      const request = normalizeHoldRequest(input, event);
      const assertMayHold = async (buyer: string) =>
        assertBuyerMayHold(
          event,
          await buyerRecord(
            tx,
            eventId,
            buyer,
            event.waitingRoom ? admittedAt : null,
            unpaidSince(now, event.holdTtlSeconds),
          ),
          request.totalTickets,
        );
      if (buyerId !== null) {
        assertSalesOpen(event.salesOpenAt, now);
        assertStillSelling(event, now);
        assertAdmitted({ ...event, salesOpenAt: openedAt(event, types, now) }, admittedAt);
        await assertNoActiveHold(tx, eventId, buyerId);
        // Before a seat is locked, or whoever is refused could keep it from others by asking on
        await assertMayHold(buyerId);
      }

      // 1. Check everything the buyer asked for is free, and price it at what it costs at best. A total that is less than that waits for nothing.
      const seats = await lockFreeSeats(tx, eventId, request.seatIds, now);
      const places = await gaPriceLines(tx, eventId, request.generalAdmission);
      const lines = byTicketType([...seats.map((seat) => ({ ...seat, quantity: 1 })), ...places]);
      const assertSeen = (over: SkippedBatch[]) => {
        const total = holdTotal(lines);
        // A buyer has seen what they pay. An organizer has their own prices, and at the door nobody pays a fee
        const seen = buyerId === null ? total.totalMinor : total.totalMinor + total.bookingFeeMinor;
        assertPriceSeen(input.expectedTotalMinor, {
          totalMinor: seen,
          currency: total.currency,
          over,
        });
        return total;
      };
      const overAlready: SkippedBatch[] = [];
      for (const line of lines) {
        const batches = types.get(line.ticketTypeId) ?? [];
        if (batches.length === 0) {
          continue;
        }
        const { batch, over } = bestBatch(batches, { now, isLastTry });
        if (buyerId !== null) {
          assertBuyersCanHave(batch, over, now);
        }
        overAlready.push(...over);
        line.priceMinor = batch.priceMinor;
      }
      assertSeen(overAlready);

      // 2. Take the tickets of its batches, because what they cost depends on it.
      const over: SkippedBatch[] = [];
      const fromBatches: BatchLine[] = [];
      for (const line of lines) {
        const batches = types.get(line.ticketTypeId) ?? [];
        if (batches.length === 0) {
          continue;
        }
        const from = await takeFromBatches(tx, batches, {
          quantity: line.quantity,
          now,
          isBuyer: buyerId !== null,
          isLastTry,
        });
        over.push(...from.over);
        line.priceMinor = from.batch.priceMinor;
        fromBatches.push({ ...line, batchId: from.batch.id, bucketId: from.bucketId });
      }
      const total = assertSeen(over);

      // 3. Take the rest.
      const [hold] = await tx
        .insert(holds)
        .values({
          orgId,
          eventId,
          buyerId,
          ...total,
          seatIds: request.seatIds,
          admittedAt,
          fromExplore: buyerId !== null && input.fromExplore === true,
          createdAt: now,
          expiresAt: addSeconds(now, event.holdTtlSeconds),
        })
        // Only holds_buyer_active_unique can conflict: the same buyer's other request got here first.
        .onConflictDoNothing()
        .returning({ id: holds.id, status: holds.status, expiresAt: holds.expiresAt });
      if (!hold) {
        throw alreadyActive();
      }
      // Again, now that this hold keeps the buyer's other requests out: before it, one of them could still buy unseen
      if (buyerId !== null) {
        await assertMayHold(buyerId);
      }
      if (request.seatIds.length > 0) {
        await tx
          .update(eventSeats)
          .set({ status: SEAT_STATUS.HELD, holdId: hold.id, holdExpiresAt: hold.expiresAt })
          .where(and(eq(eventSeats.eventId, eventId), inArray(eventSeats.seatId, request.seatIds)));
      }
      if (fromBatches.length > 0) {
        await insertHoldBatches(tx, hold, fromBatches);
      }
      for (const line of request.generalAdmission) {
        const allocation =
          (await takeFromOneBucket(tx, eventId, line)) ??
          (await takeAcrossBuckets(tx, eventId, line));
        await tx
          .insert(holdGaItems)
          .values(allocation.map((part) => ({ orgId, eventId, holdId: hold.id, ...part })));
      }

      return {
        ...hold,
        eventId,
        ...total,
        seatIds: request.seatIds,
        generalAdmission: request.generalAdmission,
        seatIndexes: seats.map((seat) => seat.seatIndex),
      };
    });
    this.liveSeats.mark(eventId, seatIndexes, LIVE_SEAT_STATE.TAKEN);
    return placed;
  }

  /** Without this, places in lapsed holds look sold, and nobody would try to buy them. */
  async reclaimAllExpiredHolds(orgId: string, eventId: string): Promise<void> {
    for (let batch = 0; batch < MAX_RECLAIM_BATCHES; batch++) {
      if ((await this.reclaimExpiredHolds(orgId, eventId)) < RECLAIM_BATCH) {
        return;
      }
    }
  }

  /**
   * Marks expired holds (all of the event's, or one buyer's) as expired and gives their seats and general admission
   * places back. Returns how many it took back, at most RECLAIM_BATCH.
   */
  private reclaimExpiredHolds(
    orgId: string,
    eventId: string,
    buyerId: string | null = null,
  ): Promise<number> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      // Two buyers reclaiming at once each take different holds.
      const expired = await tx
        .select({ id: holds.id, seatIds: holds.seatIds })
        .from(holds)
        .where(
          and(
            eq(holds.eventId, eventId),
            eq(holds.status, HOLD_STATUS.ACTIVE),
            lte(holds.expiresAt, now),
            buyerId === null ? undefined : eq(holds.buyerId, buyerId),
          ),
        )
        .orderBy(holds.id)
        .limit(RECLAIM_BATCH)
        .for('update', { skipLocked: true });
      if (expired.length === 0) {
        return 0;
      }

      await freeHeldInventory(tx, eventId, expired, now);
      await tx
        .update(holds)
        .set({ status: HOLD_STATUS.EXPIRED })
        .where(
          inArray(
            holds.id,
            expired.map((hold) => hold.id),
          ),
        );
      return expired.length;
    });
  }
}

const findEventOnSale = async (tx: Tx, eventId: string) => {
  const event = firstOrNotFound(
    await tx
      .select({
        status: events.status,
        startsAt: events.startsAt,
        salesEndAt: events.salesEndAt,
        holdTtlSeconds: events.holdTtlSeconds,
        maxTicketsPerHold: events.maxTicketsPerHold,
        maxTicketsPerPerson: events.maxTicketsPerPerson,
        salesOpenAt: events.salesOpenAt,
        waitingRoom: events.waitingRoom,
        hasBatches: sql<boolean>`exists (select 1 from ticket_batches batch where batch.event_id = events.id)`,
      })
      .from(events)
      .where(eq(events.id, eventId)),
    'Event',
  );
  assertEventOnSale(event.status);
  return event;
};

/** When buyers could buy again after a time in which they could not. While nothing is on sale, that is what they hear, and not that they need another turn. */
const openedAt = (
  { salesOpenAt, holdTtlSeconds }: { salesOpenAt: Date | null; holdTtlSeconds: number },
  types: Map<string, Batch[]>,
  now: Date,
): Date | null => {
  if (types.size === 0) {
    return salesOpenAt;
  }
  const { at } = currentOpening(salesOpenAt, [...types.values()], now, holdTtlSeconds * 1000);
  return at && at > now ? salesOpenAt : at;
};

const alreadyActive = (details?: { holdId: string; expiresAt: Date }) =>
  new ConflictError(
    HOLD_ERROR.ALREADY_ACTIVE,
    'You are already holding tickets for this event. Pay for them, or let them go first.',
    details,
  );

/** Also throws for the buyer's expired hold, which the caller then takes back. */
const assertNoActiveHold = async (tx: Tx, eventId: string, buyerId: string): Promise<void> => {
  const active = await findActiveHold(tx, eventId, buyerId);
  if (active) {
    throw alreadyActive(active);
  }
};
