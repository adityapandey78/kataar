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
import {
  BATCH_CHANGE,
  BATCH_ERROR,
  type BatchChange,
  BUSY_ERROR,
  hasOpenedOnline,
  HOLD_STATUS,
  type TicketBatch,
} from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { batchBuckets, holdBatches, holds, ticketBatches } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import { changesOf } from '@/modules/inventory/domain/batches.js';
import { BATCH_BUCKET_SIZE, planBuckets } from '@/modules/inventory/domain/ga-buckets.js';
import { resizeBatch } from '@/modules/inventory/repositories/batch-buckets.js';

export interface TypeOfEvent {
  orgId: string;
  eventId: string;
  ticketTypeId: string;
}

/** What `catalog` has checked, behind the `from` batches that the type has already. */
export const insertBatches = async (
  tx: Tx,
  type: TypeOfEvent,
  batches: TicketBatch[],
  from = 0,
): Promise<void> => {
  if (batches.length > 0) {
    await tx
      .insert(ticketBatches)
      .values(batches.map((batch, index) => ({ ...type, position: from + index, ...batch })));
  }
};

/** The batches of one date of a series for others, whose ticket types have the same names. Their times keep their distance to the start. */
export const copyBatches = async (tx: Tx, from: string, to: string[]): Promise<void> => {
  await tx.execute(sql`
    insert into ticket_batches (org_id, event_id, ticket_type_id, position, name, price_minor, quantity, opens_at, ends_at)
    select batch.org_id, date.id, copy.id, batch.position, batch.name, batch.price_minor, batch.quantity, batch.opens_at + (date.starts_at - event.starts_at), batch.ends_at + (date.starts_at - event.starts_at)
    from ticket_batches batch
    join events event on event.id = batch.event_id
    join ticket_types type on type.id = batch.ticket_type_id
    join events date on date.id = any(${sql.param(to)}::uuid[])
    join ticket_types copy on copy.event_id = date.id and copy.name = type.name
    where batch.event_id = ${from}`);
};

interface Moment {
  salesOpenAt: Date | null;
  now: Date;
}

/** The batches that `are` meant, in the order they sell, each with what of it can still change. A hold that was let go takes nothing. */
const withChanges = async (tx: Tx, are: SQL, { salesOpenAt, now }: Moment) => {
  // The name of the table is written out: Drizzle leaves it away in a select from one table, and then "id" would be that of the hold
  const isWith = (whom: SQL) =>
    sql<boolean>`exists (select 1 from hold_batches part join holds hold on hold.id = part.hold_id where part.batch_id = ticket_batches.id and hold.status in ('active', 'confirmed') and ${whom})`;
  const found = await tx
    .select({
      ...getTableColumns(ticketBatches),
      soldOut: sql<boolean>`${ticketBatches.fullAt} is not null`,
      isTaken: isWith(sql`true`),
      hasBuyers: isWith(sql`hold.buyer_id is not null`),
    })
    .from(ticketBatches)
    .where(are)
    .orderBy(ticketBatches.ticketTypeId, ticketBatches.position);
  return [...Map.groupBy(found, ({ ticketTypeId }) => ticketTypeId).values()].flatMap((own) => {
    const changes = changesOf(own, salesOpenAt, now);
    return own.map((batch, index) => ({ ...batch, mayChange: changes[index]! }));
  });
};

/** The batches of an event on sale that have not opened online, of all its types: `changeBatches` can still give them other times at least. */
export const unopenedBatches = async (tx: Tx, eventId: string, at: Moment) =>
  (await withChanges(tx, eq(ticketBatches.eventId, eventId), at)).filter(
    ({ mayChange }) => !hasOpenedOnline(mayChange),
  );

/**
 * Other batches for a ticket type of an event that is on sale. `batches` are all of them, and `check` is asked about them with what of each can still change. Those that
 * nobody has tickets of are made anew: whoever is taking one at this moment is asked to try again, because the new ones are other rows. Holds that ran out are to be
 * taken back before.
 */
export const changeBatches = async (
  tx: Tx,
  type: TypeOfEvent,
  batches: TicketBatch[],
  at: Moment,
  check: (changes: BatchChange[]) => void,
): Promise<void> => {
  const ofType = eq(ticketBatches.ticketTypeId, type.ticketTypeId);
  // In the order in which a hold takes them. After that nobody can take the first ticket of one of these unseen
  const before = await withChanges(tx, ofType, at);
  const ids = before.flatMap(({ id, mayChange }) => (mayChange === BATCH_CHANGE.NOTHING ? [] : id));
  await tx
    .select({ id: batchBuckets.id })
    .from(batchBuckets)
    .where(inArray(batchBuckets.batchId, ids))
    .orderBy(batchBuckets.id)
    .for('update');
  await tx
    .select({ id: ticketBatches.id })
    .from(ticketBatches)
    .where(inArray(ticketBatches.id, ids))
    .orderBy(ticketBatches.position)
    .for('update');

  const own = await withChanges(tx, ofType, at);
  // A ticket of the one before it has come back, and this one is locked by nobody
  if (
    own.some(
      ({ mayChange }, index) =>
        mayChange !== BATCH_CHANGE.NOTHING && before[index]!.mayChange === BATCH_CHANGE.NOTHING,
    )
  ) {
    throw new ConflictError(
      BUSY_ERROR.RETRY,
      'Somebody is buying these tickets at this moment. Try again.',
    );
  }
  for (const [index, was] of own.entries()) {
    assertKept(was, batches[index]);
  }
  // An end that was fine when it was typed may be after the end of sales by now. Nobody is asked for another one unless they change it
  check(
    own.map((was, index) =>
      was.mayChange === BATCH_CHANGE.QUANTITY_AND_END &&
      isSameMoment(was.endsAt, batches[index]!.endsAt)
        ? BATCH_CHANGE.NOTHING
        : was.mayChange,
    ),
  );

  const kept = own.filter(({ mayChange }) => mayChange !== BATCH_CHANGE.ALL);
  for (const was of kept) {
    const { opensAt, endsAt, quantity } = batches[was.position]!;
    switch (was.mayChange) {
      case BATCH_CHANGE.NOTHING:
      case BATCH_CHANGE.ALL:
        break;
      case BATCH_CHANGE.TIMES:
        await tx.update(ticketBatches).set({ opensAt, endsAt }).where(eq(ticketBatches.id, was.id));
        break;
      case BATCH_CHANGE.QUANTITY_AND_END:
        await tx.update(ticketBatches).set({ endsAt }).where(eq(ticketBatches.id, was.id));
        if (quantity !== null && quantity !== was.quantity) {
          await resizeBatch(tx, was, quantity, at.now);
        }
        break;
    }
  }
  const gone = own.slice(kept.length).map(({ id }) => id);
  // Of holds that were let go or ran out, which nobody asks for a price any more. A row of any other would stay, and with it the batch: the database refuses
  const over = tx
    .select({ id: holds.id })
    .from(holds)
    .where(
      and(
        eq(holds.eventId, type.eventId),
        inArray(holds.status, [HOLD_STATUS.RELEASED, HOLD_STATUS.EXPIRED]),
      ),
    );
  await tx
    .delete(holdBatches)
    .where(and(inArray(holdBatches.batchId, gone), inArray(holdBatches.holdId, over)));
  await tx.delete(ticketBatches).where(inArray(ticketBatches.id, gone));
  await insertBatches(tx, type, batches.slice(kept.length), kept.length);
  await stockBatches(tx, type.eventId);
};

const isSameMoment = (one: Date | null, other: Date | null) => one?.getTime() === other?.getTime();

/** Refuses a change of what buyers already know about a batch. */
const assertKept = (
  was: TicketBatch & { mayChange: BatchChange },
  is: TicketBatch | undefined,
): void => {
  const batch = was.name;
  const isSameOffer = is !== undefined && was.name === is.name && was.priceMinor === is.priceMinor;
  const isSameQuantity = was.quantity === is?.quantity;
  const isSameOpening = is !== undefined && isSameMoment(was.opensAt, is.opensAt);

  switch (was.mayChange) {
    case BATCH_CHANGE.ALL:
      return;
    case BATCH_CHANGE.TIMES:
      if (isSameOffer && isSameQuantity) {
        return;
      }
      throw new ConflictError(
        BATCH_ERROR.ALREADY_SOLD,
        `Only the times of "${batch}" can change. Its name, price, number and place in the list stay, because somebody has tickets of it or of a batch after it, or one after it is over.`,
        { batch },
      );
    case BATCH_CHANGE.QUANTITY_AND_END: {
      const stillHasNumber = (was.quantity === null) === (is?.quantity === null);
      if (isSameOffer && isSameOpening && stillHasNumber) {
        return;
      }
      const canChange = was.quantity === null ? 'its end' : 'its number of tickets and its end';
      throw new ConflictError(
        BATCH_ERROR.ALREADY_OPEN,
        `"${batch}" is on sale, so only ${canChange} can change. Look at the batches again.`,
        { batch },
      );
    }
    case BATCH_CHANGE.NOTHING:
      if (isSameOffer && isSameQuantity && isSameOpening && isSameMoment(was.endsAt, is.endsAt)) {
        return;
      }
      throw new ConflictError(
        BATCH_ERROR.ALREADY_OPEN,
        `"${batch}" has opened or ended already, so it stays as it is. Look at the batches again.`,
        { batch },
      );
  }
};

/** The buckets that count the batches of an event on sale. Those that have some already keep them. */
export const stockBatches = async (tx: Tx, eventId: string): Promise<void> => {
  const counted = await tx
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
  const buckets = counted.flatMap(({ batchId, orgId, quantity }) =>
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
