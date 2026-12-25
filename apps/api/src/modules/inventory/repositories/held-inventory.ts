import { and, eq, inArray, sql } from 'drizzle-orm';
import { SEAT_STATUS } from '@/common/constants/inventory.js';
import {
  eventSeats,
  gaBuckets,
  holdBatches,
  holdGaItems,
  ticketTypes,
} from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { HELD_TICKETS_BECOME } from '@/modules/inventory/constants/inventory.js';
import { settleBatchHolds } from '@/modules/inventory/repositories/batch-buckets.js';
import type { HeldSeats } from '@/modules/inventory/types/repositories.js';

/** The seats of these holds that still carry their hold id: a seat re-held by a newer hold is not theirs any more. */
export const seatsStillHeldBy = (eventId: string, heldSeats: HeldSeats[]) => {
  return and(
    eq(eventSeats.eventId, eventId),
    inArray(
      eventSeats.seatId,
      heldSeats.flatMap((hold) => hold.seatIds),
    ),
    inArray(
      eventSeats.holdId,
      heldSeats.map((hold) => hold.id),
    ),
  );
};

/** Gives back the seats and general admission places of holds that will not be confirmed. Returns the freed seats' indexes. */
export const giveBackHeldInventory = async (
  tx: Tx,
  eventId: string,
  heldSeats: HeldSeats[],
  now: Date,
): Promise<number[]> => {
  let freedSeats: { seatIndex: number }[] = [];
  if (heldSeats.some((hold) => hold.seatIds.length > 0)) {
    freedSeats = await tx
      .update(eventSeats)
      .set({ status: SEAT_STATUS.AVAILABLE, holdId: null, holdExpiresAt: null })
      .where(seatsStillHeldBy(eventId, heldSeats))
      .returning({ seatIndex: eventSeats.seatIndex });
  }
  const holdIds = heldSeats.map((hold) => hold.id);
  const places = await loadHeldPlaces(tx, holdIds);
  // After everything that is only read: every buyer wants the few rows that count a batch
  await settleBatchHolds(tx, holdIds, HELD_TICKETS_BECOME.FREE, now);
  for (const { bucketId, quantity } of places) {
    await tx
      .update(gaBuckets)
      .set({ held: sql`${gaBuckets.held} - ${quantity}` })
      .where(eq(gaBuckets.id, bucketId));
  }
  return freedSeats.map((seat) => seat.seatIndex);
};

/** The general admission places of these holds, one row per bucket, by section and then by bucket: the order in which every transaction locks them. */
export const loadHeldPlaces = (tx: Tx, holdIds: string[]) => {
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
    .orderBy(gaBuckets.sectionId, holdGaItems.bucketId);
};

/** What a ticket of each type costs in this hold: the price of the batch it is from, or that of the type. */
export const loadTicketPrices = async (
  tx: Tx,
  eventId: string,
  holdId: string,
): Promise<Map<string, number>> => {
  const types = await tx
    .select({
      id: ticketTypes.id,
      priceMinor:
        sql<number>`coalesce(${holdBatches.priceMinor}, ${ticketTypes.priceMinor})`.mapWith(Number),
    })
    .from(ticketTypes)
    .leftJoin(
      holdBatches,
      and(eq(holdBatches.holdId, holdId), eq(holdBatches.ticketTypeId, ticketTypes.id)),
    )
    .where(eq(ticketTypes.eventId, eventId));
  return new Map(types.map(({ id, priceMinor }) => [id, priceMinor]));
};
