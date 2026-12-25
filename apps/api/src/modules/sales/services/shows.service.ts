import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, ne, type SQL, sql, sum } from 'drizzle-orm';
import { type ExplorePlace, type Places, type SectionSales, SHOW_OVER_AFTER_HOURS, type ShowList, type ShowListName, type ShowRow, type ShowSales } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import type { Tx } from '@/common/db/db.js';
import { eventEnd, moment } from '@/common/db/event-times.js';
import { exploreColumns } from '@/common/db/explore-state.js';
import { stands, ticketsInHold, waiting } from '@/common/db/hold-size.js';
import { bookings, events, eventSeats, eventSections, gaBuckets, holdGaItems, holds, posterOf, ticketTypes, venues, venueSections } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Principal } from '@/common/types/principal.js';
import { isAllowed } from '@/modules/auth/helpers/permissions.js';
import { StandingService } from '@/modules/discover/services/standing.service.js';
import type { ShowsQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import { receiptsByShow } from '@/modules/sales/services/receipts.js';

const HOUR_MS = 60 * 60 * 1000;

/** How an organizer's shows are selling. */
@Injectable()
export class ShowsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly storage: MediaStorage,
    private readonly standing: StandingService,
  ) {}

  list(principal: Principal, { when, limit, cursor }: ShowsQueryDto): Promise<ShowList> {
    const now = this.clock.now();
    const { where, orderBy } = listed(when, now, cursor);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      // One more than asked for, to know whether there is a next page
      const found = await showRows(tx, where, orderBy, limit + 1);
      const page = found.slice(0, limit);
      return {
        now,
        shows: await this.withSales(tx, page, now, isAllowed(principal, 'order.read')),
        nextCursor: found.length > limit ? (page.at(-1)?.id ?? null) : null,
      };
    });
  }

  sales(principal: Principal, eventId: string): Promise<ShowSales> {
    const now = this.clock.now();
    const seesMoney = isAllowed(principal, 'order.read');
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const found = await showRows(tx, eq(events.id, eventId), [asc(events.id)], 1);
      const [show] = await this.withSales(tx, found, now, seesMoney);
      if (!show) throw new NotFoundException('Event not found');
      const { doorsAt, endIsGuess, description, category, type, suggestedType, minAge, allAges, languages, terms, holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson } = events;
      const [setup] = await tx
        .select({ doorsAt, endIsGuess, description, category, type, suggestedType, minAge, allAges, languages, terms, holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson, place: { venueId: venues.id, city: venues.city, address: venues.address } })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(eq(events.id, eventId));
      const sections = await sectionSales(tx, eventId, now);
      const [receipt] = seesMoney ? await receiptsByShow(tx, eventId) : [];
      return {
        now,
        // Counted once, so the show's numbers are always the sum of its sections
        show: { ...show, ...addUp(sections) },
        ...setup!,
        sections,
        fromExplore: await soldFromExplore(tx, eventId),
        money: receipt && receipt.salesMinor > 0 ? withoutKeys(receipt) : null,
      };
    });
  }

  /** Where people find it at this moment. */
  async onExplore(principal: Principal, eventId: string): Promise<ExplorePlace | null> {
    const [ours] = await this.tenantDb.withTenant(principal.orgId, (tx) => tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)));
    if (!ours) throw new NotFoundException('Event not found');
    return this.standing.of(eventId);
  }

  /** Counted from holds and bookings, not from seats: a list may span grounds of 50,000. */
  // ponytail: adds up a show's bookings on every read; keep counters per show when dashboards slow a big sale down.
  private async withSales(tx: Tx, shows: FoundShow[], now: Date, seesMoney: boolean): Promise<ShowRow[]> {
    const ids = shows.map(({ id }) => id);
    if (ids.length === 0) return [];
    const capacities = await tx
      .select({ eventId: eventSections.eventId, capacity: sum(venueSections.capacity).mapWith(Number), currency: sql<string>`min(${ticketTypes.currency})` })
      .from(eventSections)
      .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
      .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
      .where(inArray(eventSections.eventId, ids))
      .groupBy(eventSections.eventId);
    const hourAgo = new Date(now.getTime() - HOUR_MS).toISOString();
    // One statement, so a hold that becomes a booking meanwhile is counted once
    const counts = await tx
      .select({
        eventId: holds.eventId,
        sold: total(ticketsInHold, stands),
        held: total(ticketsInHold, waiting(now)),
        soldLastHour: total(ticketsInHold, sql`${stands} and ${bookings.createdAt} > ${hourAgo}::timestamptz`),
        grossMinor: total(sql`${bookings.totalMinor}`, stands),
      })
      .from(holds)
      .leftJoin(bookings, eq(bookings.holdId, holds.id))
      .where(inArray(holds.eventId, ids))
      .groupBy(holds.eventId);

    return shows.map((show) => {
      const { capacity, currency } = capacities.find(({ eventId }) => eventId === show.id) ?? { capacity: 0, currency: 'INR' };
      const { sold, held, soldLastHour, grossMinor } = counts.find(({ eventId }) => eventId === show.id) ?? { sold: 0, held: 0, soldLastHour: 0, grossMinor: 0 };
      return { ...show, poster: this.storage.picture(show.poster), capacity, sold, held, available: capacity - sold - held, soldLastHour, sales: seesMoney ? { grossMinor, currency } : null };
    });
  }
}

const withoutKeys = ({ eventId: _eventId, owedToBuyersMinor: _owed, ...receipt }: Awaited<ReturnType<typeof receiptsByShow>>[number]) => receipt;

function addUp(sections: Places[]): Places {
  const total: Places = { capacity: 0, sold: 0, held: 0, available: 0 };
  for (const section of sections) for (const name of Object.keys(total) as (keyof Places)[]) total[name] += section[name];
  return total;
}

/** Which shows a list has, in which order, and after which one it continues. */
function listed(when: ShowListName, now: Date, cursor: string | undefined): { where: SQL | undefined; orderBy: SQL[] } {
  const over = moment(new Date(now.getTime() - SHOW_OVER_AFTER_HOURS * HOUR_MS));
  const published = ne(events.status, 'draft');
  const last = sql`(select last.starts_at, last.id from ${events} last where last.id = ${cursor})`;
  switch (when) {
    case 'upcoming':
      return {
        where: and(published, sql`${eventEnd} > ${over}`, cursor === undefined ? undefined : sql`(${events.startsAt}, ${events.id}) > ${last}`),
        orderBy: [asc(events.startsAt), asc(events.id)],
      };
    case 'over':
      return {
        where: and(published, sql`${eventEnd} <= ${over}`, cursor === undefined ? undefined : sql`(${events.startsAt}, ${events.id}) < ${last}`),
        orderBy: [desc(events.startsAt), desc(events.id)],
      };
    case 'draft':
      return { where: and(eq(events.status, 'draft'), cursor === undefined ? undefined : sql`${events.id} < ${cursor}`), orderBy: [desc(events.id)] };
  }
}

type FoundShow = Awaited<ReturnType<typeof showRows>>[number];

function showRows(tx: Tx, where: SQL | undefined, orderBy: SQL[], limit: number) {
  return tx
    .select({
      id: events.id,
      name: events.name,
      poster: posterOf(events),
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      status: events.status,
      publishedAt: events.publishedAt,
      salesOpenAt: events.salesOpenAt,
      salesEndAt: events.salesEndAt,
      waitingRoom: events.waitingRoom,
      stoppedBecause: events.stoppedBecause,
      explore: exploreColumns,
      venue: { name: venues.name, timezone: venues.timezone },
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(where)
    .orderBy(...orderBy)
    .limit(limit);
}

async function soldFromExplore(tx: Tx, eventId: string): Promise<number> {
  const [found] = await tx.select({ tickets: total(ticketsInHold, sql`${stands} and ${holds.fromExplore}`) }).from(holds).leftJoin(bookings, eq(bookings.holdId, holds.id)).where(eq(holds.eventId, eventId));
  return found?.tickets ?? 0;
}

const total = (size: SQL, where: SQL) => sql<number>`coalesce(sum(${size}) filter (where ${where}), 0)`.mapWith(Number);

async function sectionSales(tx: Tx, eventId: string, now: Date): Promise<SectionSales[]> {
  const sections = await tx
    .select({
      id: venueSections.id,
      name: venueSections.name,
      kind: venueSections.kind,
      ticketType: ticketTypes.name,
      priceMinor: ticketTypes.priceMinor,
      currency: ticketTypes.currency,
      capacity: venueSections.capacity,
    })
    .from(eventSections)
    .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
    .where(eq(eventSections.eventId, eventId))
    .orderBy(asc(venueSections.id));
  const seated = await tx
    .select({
      sectionId: eventSeats.sectionId,
      sold: sql<number>`count(*) filter (where ${eventSeats.status} = 'sold')::int`,
      held: sql<number>`count(*) filter (where ${eventSeats.status} = 'held' and ${eventSeats.holdExpiresAt} > ${now.toISOString()}::timestamptz)::int`,
    })
    .from(eventSeats)
    .where(eq(eventSeats.eventId, eventId))
    .groupBy(eventSeats.sectionId);
  const standing = await tx
    .select({
      sectionId: gaBuckets.sectionId,
      sold: sql<number>`coalesce(sum(${holdGaItems.quantity}) filter (where ${stands}), 0)::int`,
      held: sql<number>`coalesce(sum(${holdGaItems.quantity}) filter (where ${waiting(now)}), 0)::int`,
    })
    .from(holds)
    .innerJoin(holdGaItems, eq(holdGaItems.holdId, holds.id))
    .innerJoin(gaBuckets, eq(gaBuckets.id, holdGaItems.bucketId))
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(eq(holds.eventId, eventId))
    .groupBy(gaBuckets.sectionId);
  const taken = new Map([...seated, ...standing].map((counts) => [counts.sectionId, counts]));
  return sections.map((section) => {
    const { sold, held } = taken.get(section.id) ?? { sold: 0, held: 0 };
    return { ...section, sold, held, available: section.capacity - sold - held };
  });
}
