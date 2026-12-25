import { Inject, Injectable } from '@nestjs/common';
import { subHours } from 'date-fns';
import { and, asc, desc, eq, inArray, not, sql, sum } from 'drizzle-orm';
import { sumBy } from 'es-toolkit';
import {
  type ExplorePlace,
  PERMISSION,
  type Places,
  type Receipt,
  SHOW_LIST,
  type ShowDates,
  type ShowList,
  type ShowListName,
  type ShowNames,
  type ShowRow,
  type ShowSales,
  WAITING_STEP,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { peopleOf } from '@/common/db/event-people.js';
import { assertEventExists, firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { isActiveHold, isSoldAndNotCancelled, ticketsInHold } from '@/common/db/hold-size.js';
import {
  bookings,
  events,
  eventSections,
  holds,
  placesOf,
  ticketTypes,
  ticketWaits,
  venues,
  venueSections,
  visitOf,
} from '@/common/db/schema/index.js';
import { sumWhere } from '@/common/db/sum-where.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { toPage } from '@/common/db/to-page.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { isAllowed } from '@/modules/auth/helpers/permissions.js';
import { ExplorePlaceService } from '@/modules/discover/services/explore-place.service.js';
import type { ShowsQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import { loadBatchSales } from '@/modules/sales/repositories/batch-sales.js';
import { loadReceiptsByShow } from '@/modules/sales/repositories/receipts.js';
import { loadSectionSales } from '@/modules/sales/repositories/section-sales.js';
import {
  type FoundShow,
  loadSeriesRows,
  loadShowRows,
  showListQuery,
} from '@/modules/sales/repositories/show-rows.js';

/** ponytail: no paging. A weekly series passes this after four years; then its oldest dates need a page of their own. */
const MOST_DATES = 200;
/** ponytail: no paging. Whoever has had more events than this finds the oldest by their page; then the choice needs a search of its own. */
const MOST_NAMES = 500;

/** How an organizer's shows are selling. */
@Injectable()
export class ShowsService {
  constructor(
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly tenantDb: TenantDb,
    private readonly storage: MediaStorage,
    private readonly explorePlace: ExplorePlaceService,
  ) {}

  list(principal: Principal, { when, limit, cursor, group }: ShowsQueryDto): Promise<ShowList> {
    const now = this.clock.now();
    const seesMoney = isAllowed(principal, PERMISSION.ORDER_READ);
    const query = showListQuery(when, now, cursor);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      // One more than asked for, to know whether there is a next page
      const rows = group
        ? await loadSeriesRows(tx, query, limit + 1)
        : await loadShowRows(tx, and(query.condition, query.afterCursor), query.orderBy, limit + 1);
      const { page, nextCursor } = toPage(rows, limit);
      return { now, shows: await this.addSales(tx, page, now, seesMoney), nextCursor };
    });
  }

  /** Only what a choice of them needs, because the numbers of a list are added up for every row. */
  listNames(principal: Principal): Promise<ShowNames> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const upcoming = await loadShowNames(tx, SHOW_LIST.UPCOMING, now, MOST_NAMES);
      const over = await loadShowNames(tx, SHOW_LIST.OVER, now, MOST_NAMES - upcoming.length);
      return { shows: [...upcoming, ...over] };
    });
  }

  listDates(principal: Principal, eventId: string): Promise<ShowDates> {
    const now = this.clock.now();
    const seesMoney = isAllowed(principal, PERMISSION.ORDER_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { id, seriesId } = firstOrNotFound(
        await tx
          .select({ id: events.id, seriesId: events.seriesId })
          .from(events)
          .where(eq(events.id, eventId)),
        'Event',
      );
      // The latest of them, so that what is still to come is never cut off
      const latestFirst = await loadShowRows(
        tx,
        seriesId === null ? eq(events.id, id) : eq(events.seriesId, seriesId),
        [desc(events.startsAt), desc(events.id)],
        MOST_DATES,
      );
      return { now, shows: await this.addSales(tx, latestFirst.toReversed(), now, seesMoney) };
    });
  }

  async loadSales(principal: Principal, eventId: string): Promise<ShowSales> {
    const now = this.clock.now();
    const { orgId } = principal;
    const seesMoney = isAllowed(principal, PERMISSION.ORDER_READ);
    const sales = await this.tenantDb.withTenant(orgId, async (tx) => {
      const rows = await loadShowRows(tx, eq(events.id, eventId), [asc(events.id)], 1);
      const show = firstOrNotFound(await this.addSales(tx, rows, now, seesMoney), 'Event');
      const setup = await loadSetup(tx, eventId);
      const people = await peopleOf(tx, this.storage, [eventId]);
      const batches = await loadBatchSales(tx, eventId, now);
      const sections = await loadSectionSales(tx, eventId, batches, now);
      return {
        now,
        // Counted once, so the show's numbers are always the sum of its sections
        show: { ...show, ...addUp(sections) },
        ...setup,
        ...people(eventId),
        sections,
        batches,
        fromExplore: await countSoldFromExplore(tx, eventId),
        money: seesMoney ? await loadMoney(tx, eventId) : null,
      };
    });
    return { ...sales, waiting: await this.countWaiting(orgId, eventId) };
  }

  /** Where people find it at this moment. */
  async findOnExplore(principal: Principal, eventId: string): Promise<ExplorePlace | null> {
    await this.tenantDb.withTenant(principal.orgId, (tx) => assertEventExists(tx, eventId));
    return this.explorePlace.explainPlace(eventId);
  }

  /** Call it only for an event that was found in the organization. */
  private async countWaiting(orgId: string, eventId: string): Promise<number> {
    // Theirs alone, so their rows are not open to the organization
    const waiting = await this.tenantDb.asKataar(orgId, (tx) =>
      tx.$count(ticketWaits, and(eq(ticketWaits.eventId, eventId), not(ticketWaits.stopped))),
    );
    // An exact number goes down by one when somebody who waited buys, and their order says who that was
    return waiting - (waiting % WAITING_STEP);
  }

  private async addSales(
    tx: Tx,
    rows: FoundShow[],
    now: Date,
    seesMoney: boolean,
  ): Promise<ShowRow[]> {
    const eventIds = rows.flatMap((row) => row.ids);
    if (eventIds.length === 0) {
      return [];
    }
    const capacities = await loadCapacities(tx, eventIds);
    const counts = await countTickets(tx, eventIds, now);

    return rows.map(({ ids, ...show }) => {
      const countsOfShow = ids.flatMap((id) => counts.get(id) ?? []);
      const capacity = sumBy(ids, (id) => capacities.get(id)?.capacity ?? 0);
      const sold = sumBy(countsOfShow, (count) => count.sold);
      const held = sumBy(countsOfShow, (count) => count.held);
      const grossMinor = sumBy(countsOfShow, (count) => count.grossMinor);
      const currency = capacities.get(show.id)?.currency ?? 'INR';
      return {
        ...show,
        poster: this.storage.toPicture(show.poster),
        capacity,
        sold,
        held,
        available: capacity - sold - held,
        dates: ids.length,
        soldLastHour: sumBy(countsOfShow, (count) => count.soldLastHour),
        sales: seesMoney ? { grossMinor, currency } : null,
      };
    });
  }
}

const loadShowNames = (tx: Tx, when: ShowListName, now: Date, limit: number) => {
  const { condition, orderBy } = showListQuery(when, now, undefined);
  return tx
    .select({
      id: events.id,
      name: events.name,
      startsAt: events.startsAt,
      timezone: venues.timezone,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(condition)
    .orderBy(...orderBy)
    .limit(limit);
};

/** Of events that were found. */
const loadCapacities = async (tx: Tx, eventIds: string[]) => {
  const capacities = await tx
    .select({
      eventId: eventSections.eventId,
      capacity: sum(placesOf).mapWith(Number),
      currency: sql<string>`min(${ticketTypes.currency})`,
    })
    .from(eventSections)
    .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
    .where(inArray(eventSections.eventId, eventIds))
    .groupBy(eventSections.eventId);
  return new Map(capacities.map((capacity) => [capacity.eventId, capacity]));
};

/** Counted from holds and bookings, not from seats: a list may span grounds of 50,000. */
// ponytail: adds up a show's bookings on every read; keep counters per show when dashboards slow a big sale down.
const countTickets = async (tx: Tx, eventIds: string[], now: Date) => {
  const hourAgo = subHours(now, 1).toISOString();
  // One statement, so a hold that becomes a booking meanwhile is counted once
  const counts = await tx
    .select({
      eventId: holds.eventId,
      sold: sumWhere(ticketsInHold, isSoldAndNotCancelled),
      held: sumWhere(ticketsInHold, isActiveHold(now)),
      soldLastHour: sumWhere(
        ticketsInHold,
        sql`${isSoldAndNotCancelled} and ${bookings.createdAt} > ${hourAgo}::timestamptz`,
      ),
      grossMinor: sumWhere(sql`${bookings.totalMinor}`, isSoldAndNotCancelled),
    })
    .from(holds)
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(inArray(holds.eventId, eventIds))
    .groupBy(holds.eventId);
  return new Map(counts.map((count) => [count.eventId, count]));
};

/** What the organizer has said about the event. */
const loadSetup = async (tx: Tx, eventId: string) => {
  const [setup] = await tx
    .select({
      doorsAt: events.doorsAt,
      endIsGuess: events.endIsGuess,
      description: events.description,
      category: events.category,
      type: events.type,
      suggestedType: events.suggestedType,
      minAge: events.minAge,
      allAges: events.allAges,
      languages: events.languages,
      terms: events.terms,
      ...visitOf(events),
      holdTtlSeconds: events.holdTtlSeconds,
      maxTicketsPerHold: events.maxTicketsPerHold,
      maxTicketsPerPerson: events.maxTicketsPerPerson,
      place: { venueId: venues.id, city: venues.city, address: venues.address },
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(eq(events.id, eventId));
  return setup!;
};

const loadMoney = async (tx: Tx, eventId: string): Promise<Receipt | null> => {
  const [row] = await loadReceiptsByShow(tx, eventId);
  if (!row || row.salesMinor <= 0) {
    return null;
  }
  const { eventId: _eventId, owedToBuyersMinor: _owedToBuyersMinor, ...receipt } = row;
  return receipt;
};

const countSoldFromExplore = async (tx: Tx, eventId: string): Promise<number> => {
  const [counted] = await tx
    .select({
      tickets: sumWhere(ticketsInHold, sql`${isSoldAndNotCancelled} and ${holds.fromExplore}`),
    })
    .from(holds)
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(eq(holds.eventId, eventId));
  return counted?.tickets ?? 0;
};

const addUp = (sections: Places[]): Places => ({
  capacity: sumBy(sections, (section) => section.capacity),
  sold: sumBy(sections, (section) => section.sold),
  held: sumBy(sections, (section) => section.held),
  available: sumBy(sections, (section) => section.available),
});
