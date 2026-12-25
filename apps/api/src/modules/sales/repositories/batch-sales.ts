import { asc, eq, sql } from 'drizzle-orm';
import type { BatchSales } from '@kataar/shared';
import { isActiveHold } from '@/common/db/hold-size.js';
import {
  bookings,
  events,
  holdBatches,
  holds,
  ticketBatches,
  ticketTypes,
} from '@/common/db/schema/index.js';
import { sumWhere } from '@/common/db/sum-where.js';
import type { Tx } from '@/common/types/db.js';
import { findChangeableParts } from '@/modules/inventory/domain/batches.js';

/** What each batch of an event has sold, also one without a number, which nothing counts while it sells. */
export const loadBatchSales = async (tx: Tx, eventId: string, now: Date): Promise<BatchSales[]> => {
  const rows = await tx
    .select({
      batch: {
        id: ticketBatches.id,
        ticketTypeId: ticketBatches.ticketTypeId,
        name: ticketBatches.name,
        priceMinor: ticketBatches.priceMinor,
        opensAt: ticketBatches.opensAt,
        endsAt: ticketBatches.endsAt,
        quantity: ticketBatches.quantity,
        soldOut: sql<boolean>`${ticketBatches.fullAt} is not null`,
      },
      ticketType: ticketTypes.name,
      currency: ticketTypes.currency,
      salesOpenAt: events.salesOpenAt,
      sold: sumWhere(holdBatches.quantity, sql`${bookings.id} is not null`),
      held: sumWhere(holdBatches.quantity, sql`${bookings.id} is null and ${isActiveHold(now)}`),
      hasBuyers: sql<boolean>`coalesce(bool_or(${holds.buyerId} is not null and (${bookings.id} is not null or ${isActiveHold(now)})), false)`,
    })
    .from(ticketBatches)
    .innerJoin(events, eq(events.id, ticketBatches.eventId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, ticketBatches.ticketTypeId))
    .leftJoin(holdBatches, eq(holdBatches.batchId, ticketBatches.id))
    .leftJoin(holds, eq(holds.id, holdBatches.holdId))
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(eq(ticketBatches.eventId, eventId))
    .groupBy(ticketBatches.id, ticketTypes.id, events.id)
    .orderBy(asc(ticketBatches.ticketTypeId), asc(ticketBatches.position));
  const rowsByType = Map.groupBy(rows, ({ batch }) => batch.ticketTypeId);
  return [...rowsByType.values()].flatMap((rowsOfType) => {
    const batchesOfType = rowsOfType.map(({ batch, sold, held, hasBuyers }) => ({
      ...batch,
      isTaken: sold + held > 0,
      hasBuyers,
    }));
    const changes = findChangeableParts(batchesOfType, rowsOfType[0]!.salesOpenAt, now);
    return rowsOfType.map(({ batch, ticketType, currency, sold, held }, index) => ({
      ...batch,
      ticketType,
      currency,
      sold,
      held,
      mayChange: changes[index]!,
    }));
  });
};
