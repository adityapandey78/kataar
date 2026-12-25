import { eq, sql } from 'drizzle-orm';
import { sum, sumBy } from 'es-toolkit';
import { BATCH_ERROR, BATCH_OVER_REASON, HOLD_ERROR, isBatchOver } from '@kataar/shared';
import { toTimestamptz } from '@/common/db/event-times.js';
import { batchBuckets, ticketBatches } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import {
  BUCKET_CHOICE,
  type BucketChoice,
  HELD_TICKETS_BECOME,
  type HeldTicketsBecome,
} from '@/modules/inventory/constants/inventory.js';
import { assertBatchOpenToBuyers } from '@/modules/inventory/domain/batches.js';
import { resizeBuckets } from '@/modules/inventory/domain/ga-buckets.js';
import { pricesChangedError } from '@/modules/inventory/repositories/batches.js';
import type { Batch, SkippedBatch } from '@/modules/inventory/types/domain.js';
import type { WantedTickets } from '@/modules/inventory/types/repositories.js';

// Counts the tickets of batches with a number. Every transaction locks in the same order: ticket types by id, their batches in the order they sell,
// and of each batch the buckets by id and then the batch itself.

const FREE = sql`capacity - held - sold`;

/**
 * Takes the tickets from the batch whose price counts: the first that is not over and has all of them in one bucket.
 * Throws `hold.batch_has_lapsed` when holds that ran out may be why it has not.
 */
export const takeFromBatches = async (
  tx: Tx,
  batches: Batch[],
  { quantity, now, isBuyer, isLastTry }: WantedTickets,
): Promise<{ batch: Batch; bucketId: string | null; skippedBatches: SkippedBatch[] }> => {
  const skippedBatches: SkippedBatch[] = [];
  for (const batch of batches) {
    const { id, name } = batch;
    if (isBatchOver({ ...batch, soldOut: false }, now)) {
      skippedBatches.push({ id, name, because: BATCH_OVER_REASON.ENDED, left: 0 });
      continue;
    }
    // One that the door has emptied before it opened is over, and holds nobody up
    if (isBuyer && !batch.soldOut) {
      assertBatchOpenToBuyers(batch, skippedBatches, now);
    }
    if (batch.quantity === null) {
      return { batch, bucketId: null, skippedBatches };
    }
    const bucketId = batch.soldOut ? null : await takeFromBucket(tx, id, quantity, now);
    if (bucketId) {
      return { batch, bucketId, skippedBatches };
    }
    if (batch.hasLapsed && !isLastTry) {
      throw new ConflictError(
        HOLD_ERROR.BATCH_HAS_LAPSED,
        'Some of these tickets come back at this moment. Nothing is held yet. Try again.',
      );
    }
    const left = batch.soldOut ? 0 : await countMostInOneBucket(tx, id);
    // Given back, or the number changed, since we looked
    if (left >= quantity) {
      throw pricesChangedError();
    }
    skippedBatches.push({
      id,
      name,
      because: left === 0 ? BATCH_OVER_REASON.SOLD_OUT : BATCH_OVER_REASON.TOO_FEW,
      left,
    });
  }
  throw new Error('The last batch of a ticket type has an end or a number');
};

/** A bucket nobody else is using, or else waits for one: what somebody is taking right now may still come back. */
const takeFromBucket = async (
  tx: Tx,
  batchId: string,
  quantity: number,
  now: Date,
): Promise<string | null> => {
  const takeFrom = async (choice: BucketChoice) => {
    const { rows } = await tx.execute<{ id: string; free: number }>(sql`
      update batch_buckets set held = held + ${quantity}
      where id = (
        select id from batch_buckets where batch_id = ${batchId} and ${FREE} >= ${quantity}
        order by ${choice === BUCKET_CHOICE.UNUSED ? sql`random()` : sql`id`} limit 1 for update ${choice === BUCKET_CHOICE.UNUSED ? sql`skip locked` : sql``}
      )
      returning id, ${FREE} as free`);
    return rows[0];
  };
  const taken = (await takeFrom(BUCKET_CHOICE.UNUSED)) ?? (await takeFrom(BUCKET_CHOICE.ANY));
  if (taken?.free === 0) {
    await updateBatchFullAt(tx, batchId, now);
  }
  return taken?.id ?? null;
};

const countMostInOneBucket = async (tx: Tx, batchId: string): Promise<number> => {
  const [emptiest] = await tx
    .select({ left: sql<number>`coalesce(max(${FREE}), 0)`.mapWith(Number) })
    .from(batchBuckets)
    .where(eq(batchBuckets.batchId, batchId));
  return emptiest!.left;
};

/** Whether a batch is full. Asked when a bucket has none left, and when one that had none gets some back. */
const updateBatchFullAt = async (tx: Tx, batchId: string, now: Date): Promise<void> => {
  await tx
    .select({ id: ticketBatches.id })
    .from(ticketBatches)
    .where(eq(ticketBatches.id, batchId))
    .for('no key update');
  // A statement of its own: only so it sees what the one who had this row before has counted
  await tx
    .update(ticketBatches)
    .set({
      fullAt: sql`case when exists (select 1 from batch_buckets where batch_id = ${batchId} and ${FREE} > 0) then null else coalesce(${ticketBatches.fullAt}, ${toTimestamptz(now)}) end`,
    })
    .where(eq(ticketBatches.id, batchId));
};

/** Gives a batch another number of tickets, never fewer than are sold or held. With exactly that many it is full, and the next one opens. */
export const resizeBatch = async (
  tx: Tx,
  batch: { id: string; orgId: string; eventId: string; name: string },
  quantity: number,
  now: Date,
): Promise<void> => {
  const buckets = await tx
    .select()
    .from(batchBuckets)
    .where(eq(batchBuckets.batchId, batch.id))
    .orderBy(batchBuckets.id)
    .for('update');
  const takenPerBucket = buckets.map(({ held, sold }) => held + sold);
  const taken = sum(takenPerBucket);
  if (quantity < taken) {
    throw new ConflictError(
      BATCH_ERROR.FEWER_THAN_TAKEN,
      `${taken} tickets of "${batch.name}" are sold or being paid for, so it cannot have fewer.`,
      { batch: batch.name, taken },
    );
  }

  const { orgId, eventId, id: batchId } = batch;
  for (const [index, capacity] of resizeBuckets(takenPerBucket, quantity).entries()) {
    const bucket = buckets[index];
    if (!bucket) {
      await tx.insert(batchBuckets).values({ orgId, eventId, batchId, capacity });
    } else if (bucket.capacity !== capacity) {
      await tx.update(batchBuckets).set({ capacity }).where(eq(batchBuckets.id, bucket.id));
    }
  }
  await tx.update(ticketBatches).set({ quantity }).where(eq(ticketBatches.id, batchId));
  await updateBatchFullAt(tx, batchId, now);
};

/** What these holds have of batches with a number is sold, or goes back on sale. Once: they do not hold it any more after that. */
export const endBatchHolds = async (
  tx: Tx,
  holdIds: string[],
  become: HeldTicketsBecome,
  now: Date,
): Promise<void> => {
  const { rows } = await tx.execute<{
    type_id: string;
    position: number;
    batch_id: string;
    bucket_id: string;
    quantity: number;
  }>(sql`
    update hold_batches part set held_until = null
    from ticket_batches batch
    where batch.id = part.batch_id and part.hold_id = any(${sql.param(holdIds)}::uuid[]) and part.held_until is not null
    returning batch.ticket_type_id as type_id, batch.position, part.batch_id, part.bucket_id, part.quantity`);
  const inOrder = rows.toSorted(
    (a, b) =>
      a.type_id.localeCompare(b.type_id) ||
      a.position - b.position ||
      a.bucket_id.localeCompare(b.bucket_id),
  );
  for (const [batchId, parts] of Map.groupBy(inOrder, ({ batch_id }) => batch_id)) {
    let wasFull = false;
    for (const [bucketId, partsOfBucket] of Map.groupBy(parts, ({ bucket_id }) => bucket_id)) {
      const quantity = sumBy(partsOfBucket, (part) => part.quantity);
      const { rows: buckets } = await tx.execute<{ free: number }>(sql`
        update batch_buckets set held = held - ${quantity}, sold = sold + ${become === HELD_TICKETS_BECOME.SOLD ? quantity : 0} where id = ${bucketId} returning ${FREE} as free`);
      wasFull ||= become === HELD_TICKETS_BECOME.FREE && buckets[0]!.free === quantity;
    }
    if (wasFull) {
      await updateBatchFullAt(tx, batchId, now);
    }
  }
};

/** Free tickets of each batch with a number. By way of the batches, because the buckets have no index by event. */
export const countFreeInBatches = async (tx: Tx, eventId: string): Promise<Map<string, number>> => {
  const counts = await tx
    .select({
      batchId: batchBuckets.batchId,
      free: sql<number>`sum(batch_buckets.capacity - batch_buckets.held - batch_buckets.sold)`.mapWith(
        Number,
      ),
    })
    .from(ticketBatches)
    .innerJoin(batchBuckets, eq(batchBuckets.batchId, ticketBatches.id))
    .where(eq(ticketBatches.eventId, eventId))
    .groupBy(batchBuckets.batchId);
  return new Map(counts.map(({ batchId, free }) => [batchId, free]));
};
