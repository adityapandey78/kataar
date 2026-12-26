import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, lte } from 'drizzle-orm';
import { HOLD_ERROR, HOLD_STATUS, type HoldView, PERMISSION } from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { holds, venueSeats, venueSections } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Buyer, Principal } from '@/common/types/principal.js';
import { buyerScope } from '@/modules/auth/helpers/permissions.js';
import { LIVE_SEAT_STATE, RELEASE_ACTION } from '@/modules/inventory/constants/inventory.js';
import { assertWithinPersonLimit } from '@/modules/inventory/domain/buyer-limits.js';
import {
  assertConfirmable,
  assertNoOpenPayment,
  assertNotCancelledForBuyers,
  assertNotStoppedForBuyers,
  releaseAction,
  visibleHoldStatus,
} from '@/modules/inventory/domain/hold-lifecycle.js';
import { quantitiesBySection } from '@/modules/inventory/domain/hold-request.js';
import type { PlaceHoldDto } from '@/modules/inventory/dto/place-hold.dto.js';
import {
  giveBackHeldInventory,
  loadHeldPlaces,
} from '@/modules/inventory/repositories/held-inventory.js';
import {
  loadBuyerRecord,
  findActiveHold,
  loadSalesState,
  lockHold,
  isHoldOf,
} from '@/modules/inventory/repositories/holds.js';
import { Admissions } from '@/modules/inventory/services/admissions.js';
import { HoldSpeed } from '@/modules/inventory/services/hold-speed.js';
import { LiveSeats } from '@/modules/inventory/services/live-seats.js';
import { alreadyHoldingError, placeHold } from '@/modules/inventory/services/place-hold.js';
import type { WantedHold } from '@/modules/inventory/types/services.js';
import { BotCheck } from '@/modules/shield/services/bot-check.js';

/** How often one request takes back holds that ran out and may be in its way, and tries again. */
const TRIES_AGAIN = 2;
/** Whoever may not hold anything costs as little as possible: they hear why, and nothing is taken back or looked up for them. */
const FINAL_REFUSALS: ReadonlySet<string> = new Set([
  HOLD_ERROR.EVENT_NOT_ON_SALE,
  HOLD_ERROR.EVENT_STARTED,
  HOLD_ERROR.SALES_ENDED,
  HOLD_ERROR.SALES_NOT_OPEN,
  HOLD_ERROR.NOT_ADMITTED,
  HOLD_ERROR.PERSON_LIMIT,
  HOLD_ERROR.ADMISSION_USED,
  HOLD_ERROR.TOO_MANY_UNPAID,
  HOLD_ERROR.BETWEEN_BATCHES,
  HOLD_ERROR.TOO_FEW_IN_BATCH,
  HOLD_ERROR.PRICE_CHANGED,
]);
/** How many expired holds one transaction takes back, and how many of those one call does at most. */
const RECLAIM_AT_ONCE = 100;
const MAX_RECLAIM_ROUNDS = 20;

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
    const { orgId } = principal;
    const buyerId = buyerScope(principal, PERMISSION.SALE_OPERATE);
    if (buyerId === null) {
      return this.placeWithRetries({ orgId, eventId, buyerId, input, admittedAt: null });
    }

    const admittedAt = await this.admissions.verifyAdmission(admission, eventId, buyerId);
    const wanted: WantedHold = { orgId, eventId, buyerId, input, admittedAt };
    if (admittedAt === null) {
      // Before Postgres is asked anything about the event. Whoever waited has solved it before
      await this.botCheck.requirePassed(eventId, buyerId, check);
      return this.placeWithRetries(wanted);
    }
    const hold = await this.speed.measure(eventId, () => this.placeWithRetries(wanted));
    this.admissions.leaveRoom(eventId, buyerId);
    return hold;
  }

  /** When expired holds may be what is in the way, takes them back and tries again. */
  private async placeWithRetries(wanted: WantedHold) {
    for (let triesLeft = TRIES_AGAIN; ; triesLeft--) {
      const isLastTry = triesLeft === 0;
      try {
        return await this.placeOnce(wanted, isLastTry);
      } catch (error) {
        if (!(error instanceof ConflictError) || isLastTry) {
          throw error;
        }
        if (FINAL_REFUSALS.has(error.code)) {
          throw error;
        }
        if (!(await this.canRetryAfterReclaiming(wanted, error))) {
          throw await this.explainRefusal(wanted, error);
        }
      }
    }
  }

  private async placeOnce(wanted: WantedHold, isLastTry: boolean) {
    const { orgId, eventId } = wanted;
    const now = this.clock.now();
    const { seatIndexes, ...hold } = await this.tenantDb.withTenant(orgId, (tx) =>
      placeHold(tx, { ...wanted, now, isLastTry }),
    );
    this.liveSeats.mark(eventId, seatIndexes, LIVE_SEAT_STATE.TAKEN);
    return hold;
  }

  /** Takes back the expired holds that may be the reason for this refusal. */
  private async canRetryAfterReclaiming(
    { orgId, eventId, buyerId }: WantedHold,
    refusal: ConflictError,
  ): Promise<boolean> {
    switch (refusal.code) {
      case HOLD_ERROR.BATCH_HAS_LAPSED:
        await this.reclaimExpiredHolds(orgId, eventId);
        // Also when somebody else has taken them back meanwhile: then the tickets are there
        return true;
      case HOLD_ERROR.SOLD_OUT:
        return (await this.reclaimExpiredHolds(orgId, eventId)) > 0;
      case HOLD_ERROR.ALREADY_ACTIVE:
        return (await this.reclaimExpiredHolds(orgId, eventId, buyerId)) > 0;
      default:
        return false;
    }
  }

  /** The buyer's own other request may be what got in the way: names its hold, so they can go to it. */
  private async explainRefusal(
    { orgId, eventId, buyerId }: WantedHold,
    refusal: ConflictError,
  ): Promise<ConflictError> {
    if (buyerId === null) {
      return refusal;
    }
    const activeHold = await this.tenantDb.withTenant(orgId, (tx) =>
      findActiveHold(tx, eventId, buyerId),
    );
    return activeHold ? alreadyHoldingError(activeHold) : refusal;
  }

  /** For whoever is about to queue for tickets they could not have. The hold itself counts again. */
  async assertMayHaveMore(
    { orgId, userId }: Buyer,
    eventId: string,
    maxTicketsPerPerson: number,
  ): Promise<void> {
    const { tickets } = await this.tenantDb.withTenant(orgId, (tx) =>
      loadBuyerRecord(tx, eventId, userId, {
        turnBeganAt: null,
        countUnpaidSince: this.clock.now(),
      }),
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
          .where(isHoldOf(holdId, buyer.userId)),
        'Hold',
      );
      const generalAdmission = quantitiesBySection(await loadHeldPlaces(tx, [holdId]));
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
    const { stopped, cancelled } = await loadSalesState(tx, hold.eventId, holdId);
    // Also for a payment that is open: whoever pays now gets it back
    if (hold.status === HOLD_STATUS.ACTIVE) {
      assertNotCancelledForBuyers(cancelled);
    }
    if (hold.checkoutId === null) {
      assertConfirmable(hold, this.clock.now());
      assertNotStoppedForBuyers(stopped);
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
      const { eventId, status, seatIds, ...payment } = await lockHold(tx, holdId, buyerId);
      if (releaseAction(status) === RELEASE_ACTION.NOTHING) {
        return null;
      }
      const now = this.clock.now();
      assertNoOpenPayment(payment, now, null);
      const seatIndexes = await giveBackHeldInventory(tx, eventId, [{ id: holdId, seatIds }], now);
      await tx.update(holds).set({ status: HOLD_STATUS.RELEASED }).where(eq(holds.id, holdId));
      return { eventId, seatIndexes };
    });
    if (freed) {
      this.liveSeats.mark(freed.eventId, freed.seatIndexes, LIVE_SEAT_STATE.FREE);
    }
  }

  /** Without this, places in lapsed holds look sold, and nobody would try to buy them. */
  async reclaimAllExpiredHolds(orgId: string, eventId: string): Promise<void> {
    for (let round = 0; round < MAX_RECLAIM_ROUNDS; round++) {
      if ((await this.reclaimExpiredHolds(orgId, eventId)) < RECLAIM_AT_ONCE) {
        return;
      }
    }
  }

  /**
   * Marks expired holds (all of the event's, or one buyer's) as expired and gives their seats and general admission
   * places back. Returns how many it took back, at most RECLAIM_AT_ONCE.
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
        .limit(RECLAIM_AT_ONCE)
        .for('update', { skipLocked: true });
      if (expired.length === 0) {
        return 0;
      }

      await giveBackHeldInventory(tx, eventId, expired, now);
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
