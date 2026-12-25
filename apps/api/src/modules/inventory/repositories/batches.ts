import { and, asc, eq, sql } from 'drizzle-orm';
import { BUSY_ERROR } from '@kataar/shared';
import { toTimestamptz } from '@/common/db/event-times.js';
import { ticketBatches, ticketTypes } from '@/common/db/schema/index.js';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import type { Batch } from '@/modules/inventory/types/domain.js';
import type { BatchLine } from '@/modules/inventory/types/repositories.js';

/** The batches of each ticket type of the event, in the order they sell. None for a type that has one price. */
export const loadBatchesByType = async (
  tx: Tx,
  eventId: string,
  now: Date,
): Promise<Map<string, Batch[]>> => {
  const rows = await tx
    .select({
      ticketTypeId: ticketTypes.id,
      batch: {
        id: ticketBatches.id,
        name: ticketBatches.name,
        priceMinor: ticketBatches.priceMinor,
        opensAt: ticketBatches.opensAt,
        endsAt: ticketBatches.endsAt,
        quantity: ticketBatches.quantity,
        fullAt: ticketBatches.fullAt,
        soldOut: sql<boolean>`${ticketBatches.fullAt} is not null`,
        hasLapsed: sql<boolean>`exists (select 1 from hold_batches part where part.batch_id = ${ticketBatches.id} and part.held_until <= ${toTimestamptz(now)})`,
        // In this statement, because two can see two moments: a ticket that somebody takes between them would be gone and not held
        isHeld: sql<boolean>`${ticketBatches.fullAt} is not null and exists (select 1 from batch_buckets bucket where bucket.batch_id = ${ticketBatches.id} and bucket.held > 0)`,
      },
    })
    .from(ticketTypes)
    .leftJoin(
      ticketBatches,
      and(
        eq(ticketBatches.eventId, ticketTypes.eventId),
        eq(ticketBatches.ticketTypeId, ticketTypes.id),
      ),
    )
    .where(eq(ticketTypes.eventId, eventId))
    .orderBy(asc(ticketTypes.id), asc(ticketBatches.position));
  const rowsByType = Map.groupBy(rows, ({ ticketTypeId }) => ticketTypeId);
  return new Map(
    [...rowsByType].map(([typeId, rowsOfType]) => [
      typeId,
      rowsOfType.flatMap(({ batch }) => batch ?? []),
    ]),
  );
};

/** Writes down what a hold costs and which places of a batch it has, one line for each ticket type with batches. */
export const insertHoldBatches = async (
  tx: Tx,
  hold: { id: string; expiresAt: Date },
  lines: BatchLine[],
): Promise<void> => {
  const batchIds = sql.param(lines.map(({ batchId }) => batchId));
  const bucketIds = sql.param(lines.map(({ bucketId }) => bucketId));
  const quantities = sql.param(lines.map(({ quantity }) => quantity));
  const prices = sql.param(lines.map(({ priceMinor }) => priceMinor));
  const { rowCount } = await tx.execute(sql`
    insert into hold_batches (org_id, event_id, hold_id, ticket_type_id, batch_id, bucket_id, held_until, quantity, price_minor)
    select batch.org_id, batch.event_id, ${hold.id}, batch.ticket_type_id, batch.id, line.bucket_id, case when line.bucket_id is not null then ${toTimestamptz(hold.expiresAt)} end, line.quantity, line.price_minor
    from unnest(${batchIds}::uuid[], ${bucketIds}::uuid[], ${quantities}::integer[], ${prices}::bigint[])
      line (batch_id, bucket_id, quantity, price_minor)
    join ticket_batches batch on batch.id = line.batch_id
    for key share of batch`);
  // The organizer took a batch away in the moment it opened
  if (rowCount !== lines.length) {
    throw pricesChangedError();
  }
};

export const pricesChangedError = () =>
  new ConflictError(
    BUSY_ERROR.RETRY,
    'The prices of this event have just changed. Nothing is held yet. Try again.',
  );
