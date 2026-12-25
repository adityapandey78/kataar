import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { sumBy } from 'es-toolkit';
import {
  type AvailabilityState,
  type EventAvailability,
  SECOND_MS,
  type SeatMap,
  SECTION_KIND,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { assertEventExists } from '@/common/db/first-or-not-found.js';
import {
  eventSeats,
  eventSections,
  events,
  gaBuckets,
  placesOf,
  ticketBatches,
  venueSeats,
  venueSections,
  venues,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import { countOpenTickets } from '@/modules/inventory/domain/batches.js';
import { planBuckets } from '@/modules/inventory/domain/ga-buckets.js';
import { isSeatFree } from '@/modules/inventory/domain/hold-lifecycle.js';
import { currentOpening } from '@/modules/inventory/domain/sales-windows.js';
import { countFreeInBatches } from '@/modules/inventory/repositories/batch-buckets.js';
import { loadBatchesByType } from '@/modules/inventory/repositories/batches.js';
import { stockBatches } from '@/modules/inventory/services/set-batches.js';
import type { Opening } from '@/modules/inventory/types/domain.js';

@Injectable()
export class InventoryService {
  constructor(
    private readonly tenantDb: TenantDb,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Called inside the publish transaction: one sellable row per reserved seat, and counter buckets per general admission section and per batch with a number. */
  async stockEvent(tx: Tx, orgId: string, eventId: string): Promise<void> {
    await tx.execute(sql`
      insert into event_seats (org_id, event_id, seat_id, section_id, ticket_type_id, seat_index)
      select ${orgId}::uuid, ${eventId}::uuid, seat.id, seat.section_id, priced.ticket_type_id,
        row_number() over (order by seat.section_id, seat.id) - 1 -- ids sort in creation order: row by row, seat by seat
      from venue_seats seat
      join event_sections priced on priced.section_id = seat.section_id and priced.event_id = ${eventId}::uuid`);

    const gaSections = await tx
      .select({
        sectionId: eventSections.sectionId,
        ticketTypeId: eventSections.ticketTypeId,
        capacity: placesOf,
      })
      .from(eventSections)
      .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
      .where(
        and(
          eq(eventSections.eventId, eventId),
          eq(venueSections.kind, SECTION_KIND.GENERAL_ADMISSION),
        ),
      );
    const buckets = gaSections.flatMap((section) =>
      planBuckets(section.capacity).map((capacity, bucketNumber) => ({
        orgId,
        eventId,
        ...section,
        bucketNumber,
        capacity,
      })),
    );
    if (buckets.length > 0) {
      await tx.insert(gaBuckets).values(buckets);
    }
    await stockBatches(tx, eventId);
  }

  /** The opening that counts now, and how many places are on sale then: of the batches that are open, or of the one that is next. Between two batches nothing is, and then it opens again. */
  async loadOpening(
    orgId: string,
    eventId: string,
    { salesOpenAt, holdTtlSeconds }: { salesOpenAt: Date | null; holdTtlSeconds: number },
  ): Promise<Opening & { placesLeft: number }> {
    const now = this.clock.now();
    const { sections } = await this.loadAvailability(orgId, eventId);
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const batchesByType = await loadBatchesByType(tx, eventId, now);
      const types = [...batchesByType.values()];
      const opening = currentOpening(salesOpenAt, types, now, holdTtlSeconds * SECOND_MS);
      const isCounted = types.flat().some(({ quantity }) => quantity !== null);
      const freeByBatch = isCounted
        ? await countFreeInBatches(tx, eventId)
        : new Map<string, number>();
      const freeByType = await countFreeByType(tx, eventId, sections);

      const sellsAt = opening.at && opening.at > now ? opening.at : now;
      const placesLeft = sumBy([...batchesByType], ([typeId, batches]) => {
        const tickets = countOpenTickets(batches, ({ id }) => freeByBatch.get(id) ?? 0, sellsAt);
        return Math.min(freeByType.get(typeId) ?? 0, tickets);
      });
      return { ...opening, placesLeft };
    });
  }

  /** How many seats `stockEvent` would write for these events together. */
  async countSeats(tx: Tx, eventIds: string[]): Promise<number> {
    const [counted] = await tx
      .select({ seats: sql<number>`count(*)`.mapWith(Number) })
      .from(eventSections)
      .innerJoin(venueSeats, eq(venueSeats.sectionId, eventSections.sectionId))
      .where(inArray(eventSections.eventId, eventIds));
    return counted!.seats;
  }

  // For organizers. Buyers watch the live seat map (modules/realtime), which does not count seats per request.
  loadAvailability(orgId: string, eventId: string): Promise<EventAvailability> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      await assertEventExists(tx, eventId);
      const reserved = await tx
        .select({
          sectionId: eventSeats.sectionId,
          capacity: sql<number>`count(*)`.mapWith(Number),
          available: sql<number>`count(*) filter (where ${isFree(now)})`.mapWith(Number),
        })
        .from(eventSeats)
        .where(eq(eventSeats.eventId, eventId))
        .groupBy(eventSeats.sectionId);
      const generalAdmission = await countPlaces(tx, eventId);

      const sections = [
        ...reserved.map((section) => ({ ...section, kind: SECTION_KIND.RESERVED })),
        ...generalAdmission.map((section) => ({
          ...section,
          kind: SECTION_KIND.GENERAL_ADMISSION,
        })),
      ].toSorted((a, b) => a.sectionId.localeCompare(b.sectionId));
      return { eventId, sections };
    });
  }

  /** The venue's sections with their rows by seat index, and where they sit on its map. Only the places on the map can change once the event is published. */
  loadSeatMap(orgId: string, eventId: string): Promise<SeatMap> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [venue] = await tx
        .select({ stage: venues.stage })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(eq(events.id, eventId));
      const sections = await tx
        .select({ id: venueSections.id, placement: venueSections.placement })
        .from(eventSections)
        .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
        .where(eq(eventSections.eventId, eventId))
        .orderBy(venueSections.id);
      const rows = await tx
        .select({
          sectionId: eventSeats.sectionId,
          label: venueSeats.rowLabel,
          firstIndex: sql<number>`min(${eventSeats.seatIndex})`.mapWith(Number),
          seats: sql<number>`count(*)`.mapWith(Number),
        })
        .from(eventSeats)
        .innerJoin(venueSeats, eq(venueSeats.id, eventSeats.seatId))
        .where(eq(eventSeats.eventId, eventId))
        .groupBy(eventSeats.sectionId, venueSeats.rowLabel)
        .orderBy(sql`min(${eventSeats.seatIndex})`);
      const rowsBySection = Map.groupBy(rows, (row) => row.sectionId);
      return {
        seatCount: sumBy(rows, (row) => row.seats),
        stage: venue?.stage ?? null,
        sections: sections.map(({ id, placement }) => ({
          id,
          placement,
          rows: (rowsBySection.get(id) ?? []).map(({ label, firstIndex, seats }) => ({
            label,
            firstIndex,
            seats,
          })),
        })),
      };
    });
  }

  /** The seat ids to hold, for one section in seat index order. */
  loadSeatIds(orgId: string, eventId: string, sectionId: string) {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const seats = await tx
        .select({ seatId: eventSeats.seatId, index: eventSeats.seatIndex })
        .from(eventSeats)
        .where(and(eq(eventSeats.eventId, eventId), eq(eventSeats.sectionId, sectionId)))
        .orderBy(eventSeats.seatIndex);
      const [first] = seats;
      if (!first) {
        throw new NotFoundException('Section not found');
      }
      return { firstIndex: first.index, seatIds: seats.map((seat) => seat.seatId) };
    });
  }

  /** One character per seat in index order, '1' for free. */
  loadFreeSeats(orgId: string, eventId: string): Promise<string> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const [row] = await tx
        .select({
          free: sql<
            string | null
          >`string_agg(case when ${isFree(now)} then '1' else '0' end, '' order by ${eventSeats.seatIndex})`,
        })
        .from(eventSeats)
        .where(eq(eventSeats.eventId, eventId));
      return row?.free ?? '';
    });
  }

  /** Places left per general admission section, and the batches without a ticket left. */
  loadRemainingPlaces(orgId: string, eventId: string): Promise<Omit<AvailabilityState, 'seats'>> {
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const sections = await countPlaces(tx, eventId);
      const fullBatches = await tx
        .select({ id: ticketBatches.id })
        .from(ticketBatches)
        .where(and(eq(ticketBatches.eventId, eventId), isNotNull(ticketBatches.fullAt)))
        .orderBy(ticketBatches.id);
      return {
        places: Object.fromEntries(
          sections.map((section) => [section.sectionId, section.available]),
        ),
        fullBatches: fullBatches.map(({ id }) => id),
      };
    });
  }

  loadSeats(orgId: string, eventId: string, sectionId: string) {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      await assertEventExists(tx, eventId);
      const rows = await tx
        .select({
          seatId: eventSeats.seatId,
          rowLabel: venueSeats.rowLabel,
          seatNumber: venueSeats.seatNumber,
          status: eventSeats.status,
          holdExpiresAt: eventSeats.holdExpiresAt,
        })
        .from(eventSeats)
        .innerJoin(venueSeats, eq(venueSeats.id, eventSeats.seatId))
        .where(and(eq(eventSeats.eventId, eventId), eq(eventSeats.sectionId, sectionId)))
        .orderBy(venueSeats.rowLabel, venueSeats.seatNumber);
      return {
        seats: rows.map(({ status, holdExpiresAt, ...seat }) => ({
          ...seat,
          available: isSeatFree({ status, holdExpiresAt }, now),
        })),
      };
    });
  }
}

/** `isSeatFree` of the business rules, as a query asks it. */
const isFree = (now: Date) =>
  sql`(${eventSeats.status} = 'available' or (${eventSeats.status} = 'held' and ${eventSeats.holdExpiresAt} <= ${now}))`;

/** Of each general admission section. Counts places in expired holds as taken until they are reclaimed. */
const countPlaces = (tx: Tx, eventId: string) => {
  return tx
    .select({
      sectionId: gaBuckets.sectionId,
      capacity: sql<number>`sum(${gaBuckets.capacity})`.mapWith(Number),
      available:
        sql<number>`sum(${gaBuckets.capacity} - ${gaBuckets.held} - ${gaBuckets.sold})`.mapWith(
          Number,
        ),
    })
    .from(gaBuckets)
    .where(eq(gaBuckets.eventId, eventId))
    .groupBy(gaBuckets.sectionId);
};

/** What is free in the sections of each ticket type together. */
const countFreeByType = async (
  tx: Tx,
  eventId: string,
  sections: EventAvailability['sections'],
): Promise<Map<string, number>> => {
  const typeOfSections = await tx
    .select({ sectionId: eventSections.sectionId, ticketTypeId: eventSections.ticketTypeId })
    .from(eventSections)
    .where(eq(eventSections.eventId, eventId));
  const freeBySection = new Map(sections.map((section) => [section.sectionId, section.available]));
  const freeByType = new Map<string, number>();
  for (const { sectionId, ticketTypeId } of typeOfSections) {
    const free = freeBySection.get(sectionId) ?? 0;
    freeByType.set(ticketTypeId, (freeByType.get(ticketTypeId) ?? 0) + free);
  }
  return freeByType;
};
