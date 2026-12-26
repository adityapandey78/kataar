import { type SQL, sql } from 'drizzle-orm';
import { toTimestamptz, salesNotEnded } from '@/common/db/event-times.js';
import { events } from '@/common/db/schema/index.js';

/** `currentBatch` of the shared helpers, as a query asks it: one row for each ticket type, of its batch that sells now or opens next, or of the type itself when it has none. */
const sellsNow = (now: Date): SQL => sql`
  select coalesce(batch.price_minor, type.price_minor) as price, coalesce(batch.opens_at > ${toTimestamptz(now)}, false) as waits, batch.opens_at
  from ticket_types type
  left join lateral (
    select price_minor, opens_at from ticket_batches
    where event_id = type.event_id and ticket_type_id = type.id and full_at is null and (ends_at is null or ends_at > ${toTimestamptz(now)})
    order by position limit 1
  ) batch on true
  where type.event_id = ${events.id}`;

/** Most events have none. One look at an index says so, and asking each of their types instead made Explore's filter by price 176 ms slower with 10,000 events on sale. */
const hasBatches = sql`exists (select 1 from ticket_batches where event_id = ${events.id})`;
/** Not written into the query below: in a select from `events` alone, Drizzle leaves the name of the table away from a column that is not nested. */
const cheapestType = sql`(select min(price_minor) from ticket_types where event_id = ${events.id})`;

/** The lowest price somebody can buy at now. While nothing is on sale, the lowest of what opens first. Correlated, so that an event is one row however many prices it has. */
export const cheapestNow = (now: Date) =>
  sql<number>`(case when ${hasBatches}
    then (select price from (${sellsNow(now)}) sells order by waits, case when waits then opens_at end, price limit 1)
    else ${cheapestType} end)`.mapWith(Number);

/** When the next batch opens, while nothing is on sale. Before sales have opened, `openingAhead` says when they do. None once online sales are over, which a move can bring forward to before a batch. */
export const nextTicketsAt = (now: Date) =>
  sql<Date | null>`(case when ${events.status} = 'on_sale' and ${salesNotEnded(now)} and (${events.salesOpenAt} is null or ${events.salesOpenAt} <= ${toTimestamptz(now)}) and ${hasBatches}
    then (select case when bool_and(waits) then min(opens_at) end from (${sellsNow(now)}) sells) end)`.mapWith(
    events.salesOpenAt,
  );
