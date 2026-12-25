import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { subHours } from 'date-fns';
import { and, asc, desc, eq, inArray, ne, not, type SQL, sql, sum } from 'drizzle-orm';
import {
  EVENT_STATUS,
  type ExplorePlace,
  PERMISSION,
  type Places,
  type SectionSales,
  SHOW_LIST,
  SHOW_OVER_AFTER_HOURS,
  type ShowDates,
  type ShowList,
  type ShowListName,
  type ShowNames,
  type ShowRow,
  type ShowSales,
  WAITING_STEP,
  withCurrentPrice,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { peopleOf } from '@/common/db/event-people.js';
import { isCancelled, isOver } from '@/common/db/event-times.js';
import { exploreColumns } from '@/common/db/explore-state.js';
import { isSoldAndNotCancelled, ticketsInHold, isActiveHold } from '@/common/db/hold-size.js';
import {
  bookings,
  events,
  eventSeats,
  eventSections,
  gaBuckets,
  holdGaItems,
  holds,
  placesOf,
  posterOf,
  ticketTypes,
  ticketWaits,
  venues,
  venueSections,
  visitOf,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { isAllowed } from '@/modules/auth/helpers/permissions.js';
import { StandingService } from '@/modules/discover/services/standing.service.js';
import type { ShowsQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import { batchSales } from '@/modules/sales/services/batch-sales.js';
import { receiptsByShow } from '@/modules/sales/services/receipts.js';
import type { List } from '@/modules/sales/types/services.js';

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
    private readonly standing: StandingService,
  ) {}

  list(principal: Principal, { when, limit, cursor, group }: ShowsQueryDto): Promise<ShowList> {
    const now = this.clock.now();
    const { which, after, orderBy, nearest } = listed(when, now, cursor);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      // One more than asked for, to know whether there is a next page
      const found = await (group
        ? seriesRows(tx, which, nearest, after, orderBy, limit + 1)
        : showRows(tx, and(which, after), orderBy, limit + 1));
      const page = found.slice(0, limit);
      return {
        now,
        shows: await this.withSales(tx, page, now, isAllowed(principal, PERMISSION.ORDER_READ)),
        nextCursor: found.length > limit ? (page.at(-1)?.id ?? null) : null,
      };
    });
  }

  /** Only what a choice of them needs, because the numbers of a list are added up for every row. */
  names(principal: Principal): Promise<ShowNames> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const namesOf = (when: ShowListName, limit: number) => {
        const { which, orderBy } = listed(when, now, undefined);
        return tx
          .select({
            id: events.id,
            name: events.name,
            startsAt: events.startsAt,
            timezone: venues.timezone,
          })
          .from(events)
          .innerJoin(venues, eq(venues.id, events.venueId))
          .where(which)
          .orderBy(...orderBy)
          .limit(limit);
      };
      const coming = await namesOf(SHOW_LIST.UPCOMING, MOST_NAMES);
      return { shows: [...coming, ...(await namesOf(SHOW_LIST.OVER, MOST_NAMES - coming.length))] };
    });
  }

  dates(principal: Principal, eventId: string): Promise<ShowDates> {
    const now = this.clock.now();
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const [event] = await tx
        .select({ id: events.id, seriesId: events.seriesId })
        .from(events)
        .where(eq(events.id, eventId));
      if (!event) {
        throw new NotFoundException('Event not found');
      }
      // The latest of them, so that what is still to come is never cut off
      const found = await showRows(
        tx,
        event.seriesId === null ? eq(events.id, event.id) : eq(events.seriesId, event.seriesId),
        [desc(events.startsAt), desc(events.id)],
        MOST_DATES,
      );
      return {
        now,
        shows: await this.withSales(
          tx,
          found.toReversed(),
          now,
          isAllowed(principal, PERMISSION.ORDER_READ),
        ),
      };
    });
  }

  async sales(principal: Principal, eventId: string): Promise<ShowSales> {
    const now = this.clock.now();
    const seesMoney = isAllowed(principal, PERMISSION.ORDER_READ);
    const sales = await this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const found = await showRows(tx, eq(events.id, eventId), [asc(events.id)], 1);
      const [show] = await this.withSales(tx, found, now, seesMoney);
      if (!show) {
        throw new NotFoundException('Event not found');
      }
      const {
        doorsAt,
        endIsGuess,
        description,
        category,
        type,
        suggestedType,
        minAge,
        allAges,
        languages,
        terms,
        holdTtlSeconds,
        maxTicketsPerHold,
        maxTicketsPerPerson,
      } = events;
      const [setup] = await tx
        .select({
          doorsAt,
          endIsGuess,
          description,
          category,
          type,
          suggestedType,
          minAge,
          allAges,
          languages,
          terms,
          ...visitOf(events),
          holdTtlSeconds,
          maxTicketsPerHold,
          maxTicketsPerPerson,
          place: { venueId: venues.id, city: venues.city, address: venues.address },
        })
        .from(events)
        .innerJoin(venues, eq(venues.id, events.venueId))
        .where(eq(events.id, eventId));
      const people = await peopleOf(tx, this.storage, [eventId]);
      const batches = await batchSales(tx, eventId, now);
      const sections = (await sectionSales(tx, eventId, now)).map((section) =>
        withCurrentPrice(
          section,
          batches.filter(({ ticketType }) => ticketType === section.ticketType),
          now,
        ),
      );
      const [receipt] = seesMoney ? await receiptsByShow(tx, eventId) : [];
      return {
        now,
        // Counted once, so the show's numbers are always the sum of its sections
        show: { ...show, ...addUp(sections) },
        ...setup!,
        ...people(eventId),
        sections,
        batches,
        fromExplore: await soldFromExplore(tx, eventId),
        money: receipt && receipt.salesMinor > 0 ? withoutKeys(receipt) : null,
      };
    });
    // Theirs alone, so their rows are not open in here. The event is this organization's, or it would not have been found above
    const waiting = await this.tenantDb.asKataar(principal.orgId, (tx) =>
      tx.$count(ticketWaits, and(eq(ticketWaits.eventId, eventId), not(ticketWaits.stopped))),
    );
    // An exact number goes down by one when somebody who waited buys, and their order says who that was
    return { ...sales, waiting: waiting - (waiting % WAITING_STEP) };
  }

  /** Where people find it at this moment. */
  async onExplore(principal: Principal, eventId: string): Promise<ExplorePlace | null> {
    const [ours] = await this.tenantDb.withTenant(principal.orgId, (tx) =>
      tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)),
    );
    if (!ours) {
      throw new NotFoundException('Event not found');
    }
    return this.standing.of(eventId);
  }

  /** Counted from holds and bookings, not from seats: a list may span grounds of 50,000. */
  // ponytail: adds up a show's bookings on every read; keep counters per show when dashboards slow a big sale down.
  private async withSales(
    tx: Tx,
    shows: FoundShow[],
    now: Date,
    seesMoney: boolean,
  ): Promise<ShowRow[]> {
    const ids = shows.flatMap((show) => show.ids);
    if (ids.length === 0) {
      return [];
    }
    const capacities = await tx
      .select({
        eventId: eventSections.eventId,
        capacity: sum(placesOf).mapWith(Number),
        currency: sql<string>`min(${ticketTypes.currency})`,
      })
      .from(eventSections)
      .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
      .innerJoin(ticketTypes, eq(ticketTypes.id, eventSections.ticketTypeId))
      .where(inArray(eventSections.eventId, ids))
      .groupBy(eventSections.eventId);
    const hourAgo = subHours(now, 1).toISOString();
    // One statement, so a hold that becomes a booking meanwhile is counted once
    const counts = await tx
      .select({
        eventId: holds.eventId,
        sold: total(ticketsInHold, isSoldAndNotCancelled),
        held: total(ticketsInHold, isActiveHold(now)),
        soldLastHour: total(
          ticketsInHold,
          sql`${isSoldAndNotCancelled} and ${bookings.createdAt} > ${hourAgo}::timestamptz`,
        ),
        grossMinor: total(sql`${bookings.totalMinor}`, isSoldAndNotCancelled),
      })
      .from(holds)
      .leftJoin(bookings, eq(bookings.holdId, holds.id))
      .where(inArray(holds.eventId, ids))
      .groupBy(holds.eventId);

    const capacityOf = new Map(capacities.map((one) => [one.eventId, one]));
    const countsOf = new Map(counts.map((one) => [one.eventId, one]));
    return shows.map(({ ids: its, ...show }) => {
      const sumOf = (figure: (id: string) => number | undefined) =>
        its.reduce((sum, id) => sum + (figure(id) ?? 0), 0);
      const capacity = sumOf((id) => capacityOf.get(id)?.capacity);
      const sold = sumOf((id) => countsOf.get(id)?.sold);
      const held = sumOf((id) => countsOf.get(id)?.held);
      const soldLastHour = sumOf((id) => countsOf.get(id)?.soldLastHour);
      const grossMinor = sumOf((id) => countsOf.get(id)?.grossMinor);
      const currency = capacityOf.get(show.id)?.currency ?? 'INR';
      return {
        ...show,
        poster: this.storage.picture(show.poster),
        capacity,
        sold,
        held,
        available: capacity - sold - held,
        dates: its.length,
        soldLastHour,
        sales: seesMoney ? { grossMinor, currency } : null,
      };
    });
  }
}

const withoutKeys = ({
  eventId: _eventId,
  owedToBuyersMinor: _owed,
  ...receipt
}: Awaited<ReturnType<typeof receiptsByShow>>[number]) => receipt;

const addUp = (sections: Places[]): Places => {
  const total: Places = { capacity: 0, sold: 0, held: 0, available: 0 };
  for (const section of sections) {
    for (const name of Object.keys(total) as (keyof Places)[]) {
      total[name] += section[name];
    }
  }
  return total;
};

/** Which shows a list has, in which order, and after which one it continues. */
const listed = (when: ShowListName, now: Date, cursor: string | undefined): List => {
  const over = isOver(subHours(now, SHOW_OVER_AFTER_HOURS));
  const published = ne(events.status, EVENT_STATUS.DRAFT);
  const first = [asc(events.startsAt), asc(events.id)];
  const latest = [desc(events.startsAt), desc(events.id)];
  const last = sql`(select last.starts_at, last.id from ${events} last where last.id = ${cursor})`;
  switch (when) {
    case SHOW_LIST.UPCOMING:
      return {
        which: and(published, not(over)),
        after: cursor === undefined ? undefined : sql`(${events.startsAt}, ${events.id}) > ${last}`,
        orderBy: first,
        nearest: first,
      };
    case SHOW_LIST.OVER:
      return {
        which: and(published, over),
        after: cursor === undefined ? undefined : sql`(${events.startsAt}, ${events.id}) < ${last}`,
        orderBy: latest,
        nearest: latest,
      };
    case SHOW_LIST.DRAFT:
      return {
        which: eq(events.status, EVENT_STATUS.DRAFT),
        after: cursor === undefined ? undefined : sql`${events.id} < ${cursor}`,
        orderBy: [desc(events.id)],
        nearest: first,
      };
  }
};

type FoundShow = Awaited<ReturnType<typeof showRows>>[number];

/** Each event for itself. */
const showRows = (tx: Tx, where: SQL | undefined, orderBy: SQL[], limit: number) =>
  rowsOf(tx, sql<string[]>`array[${events.id}::text]`)
    .where(where)
    .orderBy(...orderBy)
    .limit(limit);

/** One for all dates of a series. A pass is no date, so it stays by itself. A cancelled date neither counts nor stands for the others, unless all of them are off. */
const seriesRows = (
  tx: Tx,
  which: SQL | undefined,
  nearest: SQL[],
  after: SQL | undefined,
  orderBy: SQL[],
  limit: number,
) => {
  const ofOne = sql`partition by case when ${events.isPass} then ${events.id} else coalesce(${events.seriesId}, ${events.id}) end`;
  const one = tx
    .select({
      id: events.id,
      ids: sql<
        string[]
      >`coalesce(array_agg(${events.id}::text) filter (where ${events.cancelledAt} is null) over (${ofOne}), array[${events.id}::text])`.as(
        'ids',
      ),
      nth: sql<number>`row_number() over (${ofOne} order by ${sql.join([isCancelled, ...nearest], sql`, `)})`.as(
        'nth',
      ),
    })
    .from(events)
    .where(which)
    .as('one');
  return rowsOf(tx, one.ids)
    .innerJoin(one, and(eq(one.id, events.id), eq(one.nth, 1)))
    .where(after)
    .orderBy(...orderBy)
    .limit(limit);
};

/** `ids` are the events whose numbers are added up in a row. */
const rowsOf = (tx: Tx, ids: SQL<string[]> | SQL.Aliased<string[]>) =>
  tx
    .select({
      id: events.id,
      ids,
      seriesId: events.seriesId,
      isPass: events.isPass,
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
      cancelledAt: events.cancelledAt,
      explore: exploreColumns,
      venue: { name: venues.name, timezone: venues.timezone },
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .$dynamic();

const soldFromExplore = async (tx: Tx, eventId: string): Promise<number> => {
  const [found] = await tx
    .select({
      tickets: total(ticketsInHold, sql`${isSoldAndNotCancelled} and ${holds.fromExplore}`),
    })
    .from(holds)
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(eq(holds.eventId, eventId));
  return found?.tickets ?? 0;
};

const total = (size: SQL, where: SQL) =>
  sql<number>`coalesce(sum(${size}) filter (where ${where}), 0)`.mapWith(Number);

const sectionSales = async (tx: Tx, eventId: string, now: Date): Promise<SectionSales[]> => {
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
      sold: sql<number>`coalesce(sum(${holdGaItems.quantity}) filter (where ${isSoldAndNotCancelled}), 0)::int`,
      held: sql<number>`coalesce(sum(${holdGaItems.quantity}) filter (where ${isActiveHold(now)}), 0)::int`,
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
};
