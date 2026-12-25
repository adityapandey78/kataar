import { and, asc, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { EVENT_STATUS, MEDIA_FILE_STATUS } from '@kataar/shared';
import { coordinatesOf } from '@/common/db/coordinates.js';
import { isCancelled, openingAhead, publicStatus } from '@/common/db/event-times.js';
import { greetingsOf, isGreetingOfPerson } from '@/common/db/greeting-of-person.js';
import { nextTicketsAt } from '@/common/db/on-sale-now.js';
import {
  eventGreetings,
  eventPeople,
  events,
  eventSections,
  isItsVideo,
  mediaFiles,
  organizerProfiles,
  placesOf,
  posterOf,
  profileFields,
  ticketBatches,
  ticketTypes,
  venueGates,
  venues,
  venueSections,
  videoFile,
  videoOf,
  visitOf,
} from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';

/** Nothing of a draft leaves the store, and `publicStatus` holds only for the others. */
export const isPublished = ne(events.status, EVENT_STATUS.DRAFT);

export const findPublishedEvent = (tx: Tx, eventId: string, now: Date) =>
  tx
    .select({
      id: events.id,
      seriesId: events.seriesId,
      isPass: events.isPass,
      venueId: events.venueId,
      name: events.name,
      poster: posterOf(events),
      video: videoOf(events),
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      endIsGuess: events.endIsGuess,
      status: publicStatus(now),
      stopped: sql<boolean>`${events.stoppedBecause} is not null`,
      cancelled: isCancelled,
      doorsAt: events.doorsAt,
      description: events.description,
      minAge: events.minAge,
      languages: events.languages,
      terms: events.terms,
      ...visitOf(events),
      category: events.category,
      type: events.type,
      maxTicketsPerHold: events.maxTicketsPerHold,
      maxTicketsPerPerson: events.maxTicketsPerPerson,
      salesOpenAt: openingAhead(now),
      nextTicketsAt: nextTicketsAt(now),
      waitingRoom: events.waitingRoom,
      venue: {
        name: venues.name,
        city: venues.city,
        timezone: venues.timezone,
        address: venues.address,
        coordinates: coordinatesOf(venues),
      },
      seller: profileFields,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .leftJoin(organizerProfiles, eq(organizerProfiles.orgId, events.orgId))
    .leftJoin(mediaFiles, isItsVideo)
    .where(and(eq(events.id, eventId), isPublished));

export const findGates = (tx: Tx, venueId: string) =>
  tx
    .select({
      id: venueGates.id,
      name: venueGates.name,
      coordinates: coordinatesOf(venueGates),
      note: venueGates.note,
    })
    .from(venueGates)
    .where(eq(venueGates.venueId, venueId))
    .orderBy(asc(venueGates.id));

export const findSections = (tx: Tx, eventId: string) =>
  tx
    .select({
      id: venueSections.id,
      name: venueSections.name,
      kind: venueSections.kind,
      capacity: placesOf,
      gateId: venueSections.gateId,
      ticketTypeId: ticketTypes.id,
      ticketType: ticketTypes.name,
      priceMinor: ticketTypes.priceMinor,
      currency: ticketTypes.currency,
      placement: venueSections.placement,
    })
    .from(eventSections)
    .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
    .where(eq(eventSections.eventId, eventId))
    .orderBy(asc(venueSections.id));

export const findBatches = (tx: Tx, eventId: string) =>
  tx
    .select({
      id: ticketBatches.id,
      ticketTypeId: ticketBatches.ticketTypeId,
      name: ticketBatches.name,
      priceMinor: ticketBatches.priceMinor,
      opensAt: ticketBatches.opensAt,
      endsAt: ticketBatches.endsAt,
      quantity: ticketBatches.quantity,
      soldOut: sql<boolean>`${ticketBatches.fullAt} is not null`,
    })
    .from(ticketBatches)
    .where(eq(ticketBatches.eventId, eventId))
    .orderBy(asc(ticketBatches.ticketTypeId), asc(ticketBatches.position));

/** Only those its organizer has said yes to. */
export const findShownGreetings = (tx: Tx, event: { id: string; seriesId: string | null }) =>
  tx
    .select({
      id: eventGreetings.id,
      performer: eventPeople.name,
      words: eventGreetings.words,
      file: videoFile,
    })
    .from(eventGreetings)
    .innerJoin(eventPeople, isGreetingOfPerson)
    .innerJoin(
      mediaFiles,
      and(eq(mediaFiles.id, eventGreetings.fileId), eq(mediaFiles.status, MEDIA_FILE_STATUS.READY)),
    )
    .where(and(greetingsOf(tx, event), isNotNull(eventGreetings.shownAt)))
    .orderBy(asc(eventGreetings.shownAt));
