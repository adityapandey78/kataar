import { asc, eq, sql } from 'drizzle-orm';
import { type BatchSales, type SectionSales, withCurrentPrice } from '@kataar/shared';
import { isActiveHold, isSoldAndNotCancelled } from '@/common/db/hold-size.js';
import {
  bookings,
  eventSeats,
  eventSections,
  gaBuckets,
  holdGaItems,
  holds,
  placesOf,
  ticketTypes,
  venueSections,
} from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';

/** What each section of an event has sold, at the price that its tickets have now. `batches` are all of the event. */
export const loadSectionSales = async (
  tx: Tx,
  eventId: string,
  batches: BatchSales[],
  now: Date,
): Promise<SectionSales[]> => {
  const sections = await tx
    .select({
      id: venueSections.id,
      name: venueSections.name,
      kind: venueSections.kind,
      ticketType: ticketTypes.name,
      priceMinor: ticketTypes.priceMinor,
      currency: ticketTypes.currency,
      capacity: placesOf,
    })
    .from(eventSections)
    .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
    .where(eq(eventSections.eventId, eventId))
    .orderBy(asc(venueSections.id));
  const seats = await countTakenSeats(tx, eventId, now);
  const places = await countTakenPlaces(tx, eventId, now);
  const takenBySection = new Map([...seats, ...places].map((taken) => [taken.sectionId, taken]));

  return sections.map((section) => {
    const { sold, held } = takenBySection.get(section.id) ?? { sold: 0, held: 0 };
    const batchesOfType = batches.filter(({ ticketType }) => ticketType === section.ticketType);
    return withCurrentPrice(
      { ...section, sold, held, available: section.capacity - sold - held },
      batchesOfType,
      now,
    );
  });
};

const countTakenSeats = (tx: Tx, eventId: string, now: Date) =>
  tx
    .select({
      sectionId: eventSeats.sectionId,
      sold: sql<number>`count(*) filter (where ${eventSeats.status} = 'sold')::int`,
      held: sql<number>`count(*) filter (where ${eventSeats.status} = 'held' and ${eventSeats.holdExpiresAt} > ${now.toISOString()}::timestamptz)::int`,
    })
    .from(eventSeats)
    .where(eq(eventSeats.eventId, eventId))
    .groupBy(eventSeats.sectionId);

/** Of general admission. */
const countTakenPlaces = (tx: Tx, eventId: string, now: Date) =>
  tx
    .select({
      sectionId: gaBuckets.sectionId,
      sold: sql<number>`coalesce(sum(${holdGaItems.quantity}) filter (where ${isSoldAndNotCancelled}), 0)::int`,
      held: sql<number>`coalesce(sum(${holdGaItems.quantity}) filter (where ${isActiveHold(now)}), 0)::int`,
    })
    .from(holds)
    .innerJoin(holdGaItems, eq(holdGaItems.holdId, holds.id))
    .innerJoin(gaBuckets, eq(gaBuckets.id, holdGaItems.bucketId))
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(eq(holds.eventId, eventId))
    .groupBy(gaBuckets.sectionId);
