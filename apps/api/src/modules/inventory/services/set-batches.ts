import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  notExists,
  type SQL,
  sql,
} from 'drizzle-orm';
import { partition } from 'es-toolkit';
import {
  BATCH_CHANGE,
  type BatchChange,
  BUSY_ERROR,
  hasOpenedOnline,
  HOLD_STATUS,
  type TicketBatch,
} from '@kataar/shared';
import { batchBuckets, holdBatches, holds, ticketBatches } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import {
  findChangeableParts,
  assertKeepsWhatBuyersKnow,
  changesToCheck,
} from '@/modules/inventory/domain/batches.js';
import { BATCH_BUCKET_SIZE, planBuckets } from '@/modules/inventory/domain/ga-buckets.js';
import { resizeBatch } from '@/modules/inventory/repositories/batch-buckets.js';
import type { SalesMoment, TicketTypeOfEvent } from '@/modules/inventory/types/services.js';

/** Writes batches that `catalog` has checked, after the `firstPosition` ones that the type has already. */
export const insertBatches = async (
  tx: Tx,
  type: TicketTypeOfEvent,
  batches: TicketBatch[],
  firstPosition = 0,
): Promise<void> => {
  if (batches.length > 0) {
    await tx
      .insert(ticketBatches)
      .values(
        batches.map((batch, index) => ({ ...type, position: firstPosition + index, ...batch })),
      );
  }
};

/** The batches of one date of a series for others, whose ticket types have the same names. Their times keep their distance to the start. */
export const copyBatches = async (
  tx: Tx,
  fromEventId: string,
  toEventIds: string[],
): Promise<void> => {
  await tx.execute(sql`
    insert into ticket_batches (org_id, event_id, ticket_type_id, position, name, price_minor, quantity, opens_at, ends_at)
    select batch.org_id, date.id, copy.id, batch.position, batch.name, batch.price_minor, batch.quantity, batch.opens_at + (date.starts_at - event.starts_at), batch.ends_at + (date.starts_at - event.starts_at)
    from ticket_batches batch
    join events event on event.id = batch.event_id
    join ticket_types type on type.id = batch.ticket_type_id
    join events date on date.id = any(${sql.param(toEventIds)}::uuid[])
    join ticket_types copy on copy.event_id = date.id and copy.name = type.name
    where batch.event_id = ${fromEventId}`);
};

/** The name of the table is written out: Drizzle leaves it away in a select from one table, and then "id" would be that of the hold. */
const hasHoldWhere = (condition: SQL) =>
  sql<boolean>`exists (select 1 from hold_batches part join holds hold on hold.id = part.hold_id where part.batch_id = ticket_batches.id and hold.status in ('active', 'confirmed') and ${condition})`;

/** The batches that match, in the order they sell, each with what of it can still change. A hold that was let go takes nothing. */
const loadWithChanges = async (tx: Tx, condition: SQL, { salesOpenAt, now }: SalesMoment) => {
  const batches = await tx
    .select({
      ...getTableColumns(ticketBatches),
      soldOut: sql<boolean>`${ticketBatches.fullAt} is not null`,
      isTaken: hasHoldWhere(sql`true`),
      hasBuyers: hasHoldWhere(sql`hold.buyer_id is not null`),
    })
    .from(ticketBatches)
    .where(condition)
    .orderBy(ticketBatches.ticketTypeId, ticketBatches.position);
  const batchesByType = Map.groupBy(batches, ({ ticketTypeId }) => ticketTypeId);
  return [...batchesByType.values()].flatMap((batchesOfType) => {
    const changes = findChangeableParts(batchesOfType, salesOpenAt, now);
    return batchesOfType.map((batch, index) => ({ ...batch, mayChange: changes[index]! }));
  });
};

type SavedBatch = Awaited<ReturnType<typeof loadWithChanges>>[number];

/** The batches of an event on sale that have not opened online, of all its types: `changeBatches` can still give them other times at least. */
export const loadUnopenedBatches = async (
  tx: Tx,
  eventId: string,
  at: SalesMoment,
): Promise<SavedBatch[]> => {
  const batches = await loadWithChanges(tx, eq(ticketBatches.eventId, eventId), at);
  return batches.filter(({ mayChange }) => !hasOpenedOnline(mayChange));
};

/**
 * Other batches for a ticket type of an event that is on sale. `requestedBatches` are all of them, and `check` is asked about them with what of each can still change. Those that
 * nobody has tickets of are made anew: whoever is taking one at this moment is asked to try again, because the new ones are other rows. Holds that ran out are to be
 * taken back before.
 */
export const changeBatches = async (
  tx: Tx,
  type: TicketTypeOfEvent,
  requestedBatches: TicketBatch[],
  at: SalesMoment,
  check: (changes: BatchChange[]) => void,
): Promise<void> => {
  const savedBatches = await lockChangeableBatches(tx, type, at);
  for (const [index, savedBatch] of savedBatches.entries()) {
    assertKeepsWhatBuyersKnow(savedBatch, requestedBatches[index]);
  }
  check(changesToCheck(savedBatches, requestedBatches));

  // Those that may change in every way are the last ones, and are made anew
  const [replaced, kept] = partition(
    savedBatches,
    ({ mayChange }) => mayChange === BATCH_CHANGE.ALL,
  );
  for (const savedBatch of kept) {
    await updateKeptBatch(tx, savedBatch, requestedBatches[savedBatch.position]!, at.now);
  }
  await deleteBatches(tx, type.eventId, replaced);
  await insertBatches(tx, type, requestedBatches.slice(kept.length), kept.length);
  await stockBatches(tx, type.eventId);
};

/** After this nobody can take the first ticket of a batch that may still change unseen. */
const lockChangeableBatches = async (
  tx: Tx,
  type: TicketTypeOfEvent,
  at: SalesMoment,
): Promise<SavedBatch[]> => {
  const isOfType = eq(ticketBatches.ticketTypeId, type.ticketTypeId);
  const beforeLock = await loadWithChanges(tx, isOfType, at);
  const changeableIds = beforeLock
    .filter(({ mayChange }) => mayChange !== BATCH_CHANGE.NOTHING)
    .map(({ id }) => id);
  // In the order in which a hold takes them
  await tx
    .select({ id: batchBuckets.id })
    .from(batchBuckets)
    .where(inArray(batchBuckets.batchId, changeableIds))
    .orderBy(batchBuckets.id)
    .for('update');
  await tx
    .select({ id: ticketBatches.id })
    .from(ticketBatches)
    .where(inArray(ticketBatches.id, changeableIds))
    .orderBy(ticketBatches.position)
    .for('update');

  const locked = await loadWithChanges(tx, isOfType, at);
  // A ticket of the one before it has come back, and this one is locked by nobody
  const hasUnlocked = locked.some(
    ({ mayChange }, index) =>
      mayChange !== BATCH_CHANGE.NOTHING && beforeLock[index]!.mayChange === BATCH_CHANGE.NOTHING,
  );
  if (hasUnlocked) {
    throw new ConflictError(
      BUSY_ERROR.RETRY,
      'Somebody is buying these tickets at this moment. Try again.',
    );
  }
  return locked;
};

const updateKeptBatch = async (
  tx: Tx,
  savedBatch: SavedBatch,
  { opensAt, endsAt, quantity }: TicketBatch,
  now: Date,
): Promise<void> => {
  const isThisBatch = eq(ticketBatches.id, savedBatch.id);
  switch (savedBatch.mayChange) {
    case BATCH_CHANGE.NOTHING:
    case BATCH_CHANGE.ALL:
      return;
    case BATCH_CHANGE.TIMES:
      await tx.update(ticketBatches).set({ opensAt, endsAt }).where(isThisBatch);
      return;
    case BATCH_CHANGE.QUANTITY_AND_END:
      await tx.update(ticketBatches).set({ endsAt }).where(isThisBatch);
      if (quantity !== null && quantity !== savedBatch.quantity) {
        await resizeBatch(tx, savedBatch, quantity, now);
      }
      return;
  }
};

const deleteBatches = async (tx: Tx, eventId: string, batches: SavedBatch[]): Promise<void> => {
  const batchIds = batches.map(({ id }) => id);
  // Of holds that were let go or ran out, which nobody asks for a price any more. A row of any other would stay, and with it the batch: the database refuses
  const endedHolds = tx
    .select({ id: holds.id })
    .from(holds)
    .where(
      and(
        eq(holds.eventId, eventId),
        inArray(holds.status, [HOLD_STATUS.RELEASED, HOLD_STATUS.EXPIRED]),
      ),
    );
  await tx
    .delete(holdBatches)
    .where(and(inArray(holdBatches.batchId, batchIds), inArray(holdBatches.holdId, endedHolds)));
  await tx.delete(ticketBatches).where(inArray(ticketBatches.id, batchIds));
};

/** Gives every batch with a number the buckets that count its tickets. Those that have some already keep them. */
export const stockBatches = async (tx: Tx, eventId: string): Promise<void> => {
  const unstocked = await tx
    .select({
      batchId: ticketBatches.id,
      orgId: ticketBatches.orgId,
      quantity: ticketBatches.quantity,
    })
    .from(ticketBatches)
    .where(
      and(
        eq(ticketBatches.eventId, eventId),
        isNotNull(ticketBatches.quantity),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(batchBuckets)
            .where(eq(batchBuckets.batchId, ticketBatches.id)),
        ),
      ),
    )
    .orderBy(asc(ticketBatches.ticketTypeId), asc(ticketBatches.position));
  const buckets = unstocked.flatMap(({ batchId, orgId, quantity }) =>
    planBuckets(quantity!, BATCH_BUCKET_SIZE).map((capacity) => ({
      orgId,
      eventId,
      batchId,
      capacity,
    })),
  );
  if (buckets.length > 0) {
    await tx.insert(batchBuckets).values(buckets);
  }
};
