import { addSeconds } from 'date-fns';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { HOLD_ERROR } from '@kataar/shared';
import { SEAT_STATUS } from '@/common/constants/inventory.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { events, eventSeats, holdGaItems, holds } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import {
  assertBatchOpenToBuyers,
  assertPriceSeen,
  findBestBatch,
} from '@/modules/inventory/domain/batches.js';
import { assertBuyerMayHold, unpaidSince } from '@/modules/inventory/domain/buyer-limits.js';
import {
  assertAdmitted,
  assertEventOnSale,
  assertSalesOpen,
  assertStillSelling,
} from '@/modules/inventory/domain/hold-lifecycle.js';
import { normalizeHoldRequest } from '@/modules/inventory/domain/hold-request.js';
import { holdTotal, mergeByTicketType } from '@/modules/inventory/domain/pricing.js';
import { openingForAdmission } from '@/modules/inventory/domain/sales-windows.js';
import {
  gaPriceLines,
  lockFreeSeats,
  takeAcrossBuckets,
  takeFromOneBucket,
} from '@/modules/inventory/repositories/available-inventory.js';
import { insertHoldBatches, loadBatchesByType } from '@/modules/inventory/repositories/batches.js';
import { findActiveHold, loadBuyerRecord } from '@/modules/inventory/repositories/holds.js';
import { takeFromBatches } from '@/modules/inventory/services/take-from-batches.js';
import type {
  Batch,
  GeneralAdmissionLine,
  SkippedBatch,
  TypeLine,
} from '@/modules/inventory/types/domain.js';
import type { BatchLine } from '@/modules/inventory/types/repositories.js';
import type { HoldAttempt, PricedLines } from '@/modules/inventory/types/services.js';

/** One try to take everything that was asked for, or nothing. */
export const placeHold = async (tx: Tx, attempt: HoldAttempt) => {
  const { eventId, now } = attempt;
  const event = await findEventOnSale(tx, eventId);
  const batchesByType = event.hasBatches
    ? await loadBatchesByType(tx, eventId, now)
    : new Map<string, Batch[]>();
  const request = normalizeHoldRequest(attempt.input, event);
  // Before a seat is locked, or whoever is refused could keep it from others by asking on
  await assertOpenToBuyer(tx, attempt, event, batchesByType);
  await assertWithinBuyerLimits(tx, attempt, event, request.totalTickets);

  const seats = await lockFreeSeats(tx, eventId, request.seatIds, now);
  const places = await gaPriceLines(tx, eventId, request.generalAdmission);
  const lines = mergeByTicketType([...seats.map((seat) => ({ ...seat, quantity: 1 })), ...places]);

  // Whoever has seen less than these tickets cost at best is refused before waiting for a batch
  assertTotalSeen(attempt, priceAtBest(lines, batchesByType, attempt));
  // The tickets of batches come first, because what they cost depends on which batch still has them
  const { batchLines, ...taken } = await takeBatchTickets(tx, lines, batchesByType, attempt);
  const total = assertTotalSeen(attempt, taken);

  const hold = await insertHold(tx, attempt, {
    ...total,
    seatIds: request.seatIds,
    expiresAt: addSeconds(now, event.holdTtlSeconds),
  });
  // Again, now that this hold keeps the buyer's other requests out: before it, one of them could still buy unseen
  await assertWithinBuyerLimits(tx, attempt, event, request.totalTickets);
  await markSeatsHeld(tx, eventId, request.seatIds, hold);
  if (batchLines.length > 0) {
    await insertHoldBatches(tx, hold, batchLines);
  }
  await takePlaces(tx, attempt, hold.id, request.generalAdmission);

  return {
    ...hold,
    eventId,
    ...total,
    seatIds: request.seatIds,
    generalAdmission: request.generalAdmission,
    seatIndexes: seats.map((seat) => seat.seatIndex),
  };
};

export const alreadyHoldingError = (activeHold?: { holdId: string; expiresAt: Date }) =>
  new ConflictError(
    HOLD_ERROR.ALREADY_ACTIVE,
    'You are already holding tickets for this event. Pay for them, or let them go first.',
    activeHold,
  );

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

type EventOnSale = Awaited<ReturnType<typeof findEventOnSale>>;

/** An organizer sells at the door whenever they want. A buyer waits for the opening and for their turn, and holds tickets once. */
const assertOpenToBuyer = async (
  tx: Tx,
  { eventId, buyerId, admittedAt, now }: HoldAttempt,
  event: EventOnSale,
  batchesByType: Map<string, Batch[]>,
): Promise<void> => {
  if (buyerId === null) {
    return;
  }
  assertSalesOpen(event.salesOpenAt, now);
  assertStillSelling(event, now);
  const salesOpenAt = openingForAdmission(event, [...batchesByType.values()], now);
  assertAdmitted({ waitingRoom: event.waitingRoom, salesOpenAt }, admittedAt);
  // Also refuses for a hold of theirs that ran out, which the caller then takes back
  const activeHold = await findActiveHold(tx, eventId, buyerId);
  if (activeHold) {
    throw alreadyHoldingError(activeHold);
  }
};

/** How many tickets one person may have, how often they may hold some without buying, and that a turn is good for one purchase. */
const assertWithinBuyerLimits = async (
  tx: Tx,
  { eventId, buyerId, admittedAt, now }: HoldAttempt,
  event: EventOnSale,
  totalTickets: number,
): Promise<void> => {
  if (buyerId === null) {
    return;
  }
  const record = await loadBuyerRecord(tx, eventId, buyerId, {
    turnBeganAt: event.waitingRoom ? admittedAt : null,
    countUnpaidSince: unpaidSince(now, event.holdTtlSeconds),
  });
  assertBuyerMayHold(event, record, totalTickets);
};

/** What the lines cost if every ticket is still there. Nothing is locked for it, and it is never more than they cost in the end. */
const priceAtBest = (
  lines: TypeLine[],
  batchesByType: Map<string, Batch[]>,
  { buyerId, now, isLastTry }: HoldAttempt,
): PricedLines => {
  const pricedLines: TypeLine[] = [];
  const skippedBatches: SkippedBatch[] = [];
  for (const line of lines) {
    const batches = batchesByType.get(line.ticketTypeId) ?? [];
    if (batches.length === 0) {
      pricedLines.push(line);
      continue;
    }
    const best = findBestBatch(batches, { now, isLastTry });
    if (buyerId !== null) {
      assertBatchOpenToBuyers(best.batch, best.skippedBatches, now);
    }
    pricedLines.push({ ...line, priceMinor: best.batch.priceMinor });
    skippedBatches.push(...best.skippedBatches);
  }
  return { lines: pricedLines, skippedBatches };
};

/** Takes the tickets of every type that is sold in batches, type by type, at the price of the batch that has them. */
const takeBatchTickets = async (
  tx: Tx,
  lines: TypeLine[],
  batchesByType: Map<string, Batch[]>,
  { buyerId, now, isLastTry }: HoldAttempt,
): Promise<PricedLines & { batchLines: BatchLine[] }> => {
  const pricedLines: TypeLine[] = [];
  const skippedBatches: SkippedBatch[] = [];
  const batchLines: BatchLine[] = [];
  for (const line of lines) {
    const batches = batchesByType.get(line.ticketTypeId) ?? [];
    if (batches.length === 0) {
      pricedLines.push(line);
      continue;
    }
    const taken = await takeFromBatches(tx, batches, {
      quantity: line.quantity,
      now,
      isBuyer: buyerId !== null,
      isLastTry,
    });
    const pricedLine = { ...line, priceMinor: taken.batch.priceMinor };
    pricedLines.push(pricedLine);
    skippedBatches.push(...taken.skippedBatches);
    batchLines.push({ ...pricedLine, batchId: taken.batch.id, bucketId: taken.bucketId });
  }
  return { lines: pricedLines, skippedBatches, batchLines };
};

/** What the lines cost together. Refuses when that is more than whoever asks has seen. */
const assertTotalSeen = (
  { buyerId, input }: HoldAttempt,
  { lines, skippedBatches }: PricedLines,
) => {
  const total = holdTotal(lines);
  // A buyer has seen what they pay. An organizer has their own prices, and at the door nobody pays a fee
  const totalMinor = buyerId === null ? total.totalMinor : total.totalMinor + total.bookingFeeMinor;
  assertPriceSeen(input.expectedTotalMinor, {
    totalMinor,
    currency: total.currency,
    over: skippedBatches,
  });
  return total;
};

const insertHold = async (
  tx: Tx,
  { orgId, eventId, buyerId, input, admittedAt, now }: HoldAttempt,
  hold: ReturnType<typeof holdTotal> & { seatIds: string[]; expiresAt: Date },
) => {
  const [inserted] = await tx
    .insert(holds)
    .values({
      orgId,
      eventId,
      buyerId,
      ...hold,
      admittedAt,
      fromExplore: buyerId !== null && input.fromExplore === true,
      createdAt: now,
    })
    // Only holds_buyer_active_unique can conflict: the same buyer's other request got here first.
    .onConflictDoNothing()
    .returning({ id: holds.id, status: holds.status, expiresAt: holds.expiresAt });
  if (!inserted) {
    throw alreadyHoldingError();
  }
  return inserted;
};

const markSeatsHeld = async (
  tx: Tx,
  eventId: string,
  seatIds: string[],
  hold: { id: string; expiresAt: Date },
): Promise<void> => {
  if (seatIds.length === 0) {
    return;
  }
  await tx
    .update(eventSeats)
    .set({ status: SEAT_STATUS.HELD, holdId: hold.id, holdExpiresAt: hold.expiresAt })
    .where(and(eq(eventSeats.eventId, eventId), inArray(eventSeats.seatId, seatIds)));
};

const takePlaces = async (
  tx: Tx,
  { orgId, eventId }: HoldAttempt,
  holdId: string,
  generalAdmission: GeneralAdmissionLine[],
): Promise<void> => {
  for (const line of generalAdmission) {
    const allocation =
      (await takeFromOneBucket(tx, eventId, line)) ?? (await takeAcrossBuckets(tx, eventId, line));
    await tx
      .insert(holdGaItems)
      .values(allocation.map((part) => ({ orgId, eventId, holdId, ...part })));
  }
};
