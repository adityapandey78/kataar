import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../../../common/db/db.js';
import { eventSeats, gaBuckets, holdGaItems } from '../../../common/db/schema/index.js';

// What holds have already taken.

interface HeldSeats {
  id: string;
  seatIds: string[];
}

/** The seats of these holds that still carry their hold id: a seat re-held by a newer hold is not theirs any more. */
export function seatsStillHeldBy(eventId: string, heldSeats: HeldSeats[]) {
  return and(
    eq(eventSeats.eventId, eventId),
    inArray(eventSeats.seatId, heldSeats.flatMap((hold) => hold.seatIds)),
    inArray(eventSeats.holdId, heldSeats.map((hold) => hold.id)),
  );
}

/** Gives back the seats and general admission places of holds that will not be confirmed. Returns the freed seats' indexes. */
export async function freeHeldInventory(tx: Tx, eventId: string, heldSeats: HeldSeats[]): Promise<number[]> {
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
export function gaItemsOf(tx: Tx, holdIds: string[]) {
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
