import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { CLOCK, type Clock } from '../../common/clock/clock.js';
import type { Tx } from '../../common/db/db.js';
import { eventSeats, eventSections, events, gaBuckets, venueSeats, venueSections } from '../../common/db/schema/index.js';
import { TenantDb } from '../../common/db/tenant-db.service.js';
import { planBuckets } from './domain/ga-buckets.js';
import { isSeatFree } from './domain/hold-lifecycle.js';

@Injectable()
export class InventoryService {
  constructor(
    private readonly tenantDb: TenantDb,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Called inside the publish transaction: one sellable row per reserved seat, and counter buckets per general admission section. */
  async stockEvent(tx: Tx, orgId: string, eventId: string): Promise<void> {
    await tx.execute(sql`
      insert into event_seats (org_id, event_id, seat_id, section_id, ticket_type_id)
      select ${orgId}::uuid, ${eventId}::uuid, seat.id, seat.section_id, priced.ticket_type_id
      from venue_seats seat
      join event_sections priced on priced.section_id = seat.section_id and priced.event_id = ${eventId}::uuid`);

    const gaSections = await tx
      .select({ sectionId: eventSections.sectionId, ticketTypeId: eventSections.ticketTypeId, capacity: venueSections.capacity })
      .from(eventSections)
      .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
      .where(and(eq(eventSections.eventId, eventId), eq(venueSections.kind, 'general_admission')));
    const buckets = gaSections.flatMap((section) =>
      planBuckets(section.capacity).map((capacity, bucketNumber) => ({ orgId, eventId, ...section, bucketNumber, capacity })),
    );
    if (buckets.length > 0) await tx.insert(gaBuckets).values(buckets);
  }

  // ponytail: counts come straight from Postgres on every call; serve them from Valkey bitsets (PLAN.md 3.3) before
  // on-sale traffic hits this endpoint. General admission counts also include expired holds until a buyer triggers a reclaim.
  availability(orgId: string, eventId: string) {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      await assertEventVisible(tx, eventId);
      const reservedCounts = await tx
        .select({
          sectionId: eventSeats.sectionId,
          capacity: sql<number>`count(*)`.mapWith(Number),
          available: sql<number>`count(*) filter (where ${eventSeats.status} = 'available'
            or (${eventSeats.status} = 'held' and ${eventSeats.holdExpiresAt} <= ${now}))`.mapWith(Number),
        })
        .from(eventSeats)
        .where(eq(eventSeats.eventId, eventId))
        .groupBy(eventSeats.sectionId);
      const gaCounts = await tx
        .select({
          sectionId: gaBuckets.sectionId,
          capacity: sql<number>`sum(${gaBuckets.capacity})`.mapWith(Number),
          available: sql<number>`sum(${gaBuckets.capacity} - ${gaBuckets.held} - ${gaBuckets.sold})`.mapWith(Number),
        })
        .from(gaBuckets)
        .where(eq(gaBuckets.eventId, eventId))
        .groupBy(gaBuckets.sectionId);

      const sections = [
        ...reservedCounts.map((section) => ({ ...section, kind: 'reserved' as const })),
        ...gaCounts.map((section) => ({ ...section, kind: 'general_admission' as const })),
      ].toSorted((a, b) => a.sectionId.localeCompare(b.sectionId));
      return { eventId, sections };
    });
  }

  seats(orgId: string, eventId: string, sectionId: string) {
    const now = this.clock.now();
    return this.tenantDb.withTenant(orgId, async (tx) => {
      await assertEventVisible(tx, eventId);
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
        seats: rows.map(({ status, holdExpiresAt, ...seat }) => ({ ...seat, available: isSeatFree({ status, holdExpiresAt }, now) })),
      };
    });
  }
}

async function assertEventVisible(tx: Tx, eventId: string): Promise<void> {
  const [event] = await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId));
  if (!event) throw new NotFoundException('Event not found');
}
