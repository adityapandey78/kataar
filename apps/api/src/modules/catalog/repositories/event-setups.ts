import { inArray } from 'drizzle-orm';
import { exploreColumns } from '@/common/db/explore-state.js';
import {
  events,
  eventSections,
  isItsVideo,
  mediaFiles,
  posterOf,
  ticketBatches,
  ticketTypes,
  videoOf,
  visitOf,
} from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import type { EventPrices } from '@/modules/catalog/types/repositories.js';

/** The soonest first. An event's version is made of these columns in this order (`computeEventVersion`), so a new one goes to the end. */
export const findEventRows = (tx: Tx, eventIds: string[]) =>
  tx
    .select({
      id: events.id,
      seriesId: events.seriesId,
      isPass: events.isPass,
      venueId: events.venueId,
      name: events.name,
      poster: posterOf(events),
      video: videoOf(events),
      description: events.description,
      category: events.category,
      type: events.type,
      suggestedType: events.suggestedType,
      minAge: events.minAge,
      allAges: events.allAges,
      languages: events.languages,
      terms: events.terms,
      visit: visitOf(events),
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      endIsGuess: events.endIsGuess,
      doorsAt: events.doorsAt,
      status: events.status,
      holdTtlSeconds: events.holdTtlSeconds,
      maxTicketsPerHold: events.maxTicketsPerHold,
      maxTicketsPerPerson: events.maxTicketsPerPerson,
      salesOpenAt: events.salesOpenAt,
      salesEndAt: events.salesEndAt,
      waitingRoom: events.waitingRoom,
      onExplore: events.onExplore,
      publishedAt: events.publishedAt,
      createdAt: events.createdAt,
      explore: exploreColumns,
      stoppedBecause: events.stoppedBecause,
      cancelledAt: events.cancelledAt,
    })
    .from(events)
    .leftJoin(mediaFiles, isItsVideo)
    .where(inArray(events.id, eventIds))
    .orderBy(events.startsAt, events.id);

/** What each of these events sells, and for how much. */
export const findPrices = async (
  tx: Tx,
  eventIds: string[],
): Promise<(eventId: string) => EventPrices> => {
  const types = await findTicketTypes(tx, eventIds);
  const batches = await findBatches(tx, eventIds);
  const sections = await findPricedSections(tx, eventIds);
  const typesByEvent = Map.groupBy(types, ({ eventId }) => eventId);
  const batchesByType = Map.groupBy(batches, ({ ticketTypeId }) => ticketTypeId);
  const sectionsByEvent = Map.groupBy(sections, ({ eventId }) => eventId);

  return (eventId) => {
    const pricedSections = sectionsByEvent.get(eventId) ?? [];
    return {
      ticketTypes: (typesByEvent.get(eventId) ?? []).map(({ id, name, priceMinor, currency }) => ({
        id,
        name,
        priceMinor,
        currency,
        sectionIds: pricedSections
          .filter(({ ticketTypeId }) => ticketTypeId === id)
          .map(({ sectionId }) => sectionId),
        batches: (batchesByType.get(id) ?? []).map(
          ({ ticketTypeId: _ticketTypeId, ...batch }) => batch,
        ),
      })),
      sectionLimits: pricedSections.flatMap(({ sectionId, places }) =>
        places === null ? [] : [{ sectionId, places }],
      ),
    };
  };
};

const findTicketTypes = (tx: Tx, eventIds: string[]) =>
  tx
    .select({
      eventId: ticketTypes.eventId,
      id: ticketTypes.id,
      name: ticketTypes.name,
      priceMinor: ticketTypes.priceMinor,
      currency: ticketTypes.currency,
    })
    .from(ticketTypes)
    .where(inArray(ticketTypes.eventId, eventIds))
    .orderBy(ticketTypes.id);

const findBatches = (tx: Tx, eventIds: string[]) =>
  tx
    .select({
      ticketTypeId: ticketBatches.ticketTypeId,
      name: ticketBatches.name,
      priceMinor: ticketBatches.priceMinor,
      opensAt: ticketBatches.opensAt,
      endsAt: ticketBatches.endsAt,
      quantity: ticketBatches.quantity,
    })
    .from(ticketBatches)
    .where(inArray(ticketBatches.eventId, eventIds))
    .orderBy(ticketBatches.ticketTypeId, ticketBatches.position);

const findPricedSections = (tx: Tx, eventIds: string[]) =>
  tx
    .select({
      eventId: eventSections.eventId,
      sectionId: eventSections.sectionId,
      ticketTypeId: eventSections.ticketTypeId,
      places: eventSections.places,
    })
    .from(eventSections)
    .where(inArray(eventSections.eventId, eventIds))
    .orderBy(eventSections.sectionId);
