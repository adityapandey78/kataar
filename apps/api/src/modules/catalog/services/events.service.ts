import { Inject, Injectable } from '@nestjs/common';
import { differenceInMilliseconds } from 'date-fns';
import { and, eq, inArray, isNotNull, isNull, ne, not, sql } from 'drizzle-orm';
import {
  type AddedDates,
  AUDIT_ACTION,
  EVENT_STATUS,
  type EventSetup,
  PERMISSION,
  type PublicEventStatus,
  salesEndOf,
} from '@kataar/shared';
import { CLOCK } from '@/common/clock/clock.js';
import { oneRow } from '@/common/db/db.js';
import { isOver } from '@/common/db/event-times.js';
import {
  events,
  eventSections,
  placesOf,
  ticketTypes,
  venueSections,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { shiftDate } from '@/common/helpers/dates.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Clock } from '@/common/types/clock.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import {
  assertBatchesFit,
  assertFewerThanPlaces,
  validateBatches,
} from '@/modules/catalog/domain/batches.js';
import {
  toAgeColumns,
  assertCanChange,
  assertGuessFits,
  assertNeverOnSale,
  assertNoneStopped,
  assertNotOpened,
  assertNotStopped,
  assertOpensInFuture,
  assertPublished,
  assertStillToCome,
  assertTimesFit,
  assertUnchanged,
  classify,
  resolveSectionLimits,
  nextStatusOnPublish,
  validateEventSettings,
  validateTicketTypes,
} from '@/modules/catalog/domain/event-rules.js';
import {
  shiftWithSeries,
  assertFitInOneGo,
  assertHasDates,
  assertIsDate,
  assertPassFits,
  assertPassKeepsDates,
  isSameTime,
} from '@/modules/catalog/domain/series.js';
import type { ChangeEventDto, ChangeOpeningDto } from '@/modules/catalog/dto/change-event.dto.js';
import type {
  CreateEventDto,
  EventDateDto,
  EventDto,
} from '@/modules/catalog/dto/create-event.dto.js';
import { definedVisitFields } from '@/modules/catalog/dto/visit.dto.js';
import { batchesFrom } from '@/modules/catalog/services/batches.service.js';
import { EventVideosService } from '@/modules/catalog/services/event-videos.service.js';
import { PeopleService } from '@/modules/catalog/services/people.service.js';
import { PostersService } from '@/modules/catalog/services/posters.service.js';
import { SetupsService } from '@/modules/catalog/services/setups.service.js';
import { findVenue } from '@/modules/catalog/services/venues.service.js';
import type { EventTimes, SectionLimit, SharedSection } from '@/modules/catalog/types/domain.js';
import type { WhichDates } from '@/modules/catalog/types/services.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { copyBatches, insertBatches } from '@/modules/inventory/services/set-batches.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';

/** From a draft to the end of its sales. What is only said about an event is `DetailsService`'s. */
@Injectable()
export class EventsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly posters: PostersService,
    private readonly videos: EventVideosService,
    private readonly people: PeopleService,
    private readonly inventory: InventoryService,
    private readonly rooms: RoomsService,
    private readonly checks: ChecksService,
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  create(principal: Principal, input: CreateEventDto): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const fields = this.toEventColumns(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const seriesId = input.passFor === undefined ? null : await this.seriesOf(tx, input.passFor);
      const { limits, capacity } = await checkPricing(tx, input, fields, this.clock.now());
      const poster = await this.posters.columnsFor(tx, input.posterId ?? null);
      const video = await this.videos.columnsFor(
        tx,
        input.videoId ?? null,
        input.videoWords ?? null,
      );
      const ofSeries =
        seriesId === null ? {} : { id: newIdInSeries(seriesId), seriesId, isPass: true };
      const { id } = oneRow(
        await tx
          .insert(events)
          .values({ orgId, ...fields, ...poster, ...video, capacity, ...ofSeries })
          .returning({ id: events.id }),
      );
      await priceSections(tx, orgId, id, input.ticketTypes, limits);
      await this.people.replace(tx, principal, [id], input);
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_CREATED, id);
      if (input.moreDates?.length) {
        await this.add(tx, principal, id, input.moreDates);
      }
      return this.setups.find(tx, id);
    });
  }

  /** Replaces a draft with what is sent, prices included. `which` also changes the other drafts of its series: each keeps its day. */
  change(
    principal: Principal,
    eventId: string,
    input: ChangeEventDto,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt, ...fields } =
      this.toEventColumns(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, which);
      assertCanChange(event.status);
      assertUnchanged(event.version, input.version);
      const times = { startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt };
      const { limits, capacity, timezone } = await checkPricing(tx, input, times, this.clock.now());
      const drafts = others.filter(({ status }) => status === EVENT_STATUS.DRAFT);
      for (const one of [event, ...drafts]) {
        const its = one === event ? times : shiftWithSeries(one, event, times, timezone);
        // Whoever keeps the end keeps what is known of it
        const endIsGuess = isSameTime(one, event)
          ? fields.endIsGuess && its.endsAt !== null
          : one.endIsGuess;
        if (one !== event) {
          this.checkTimes(its, endIsGuess);
        }
        // Left out by whoever does not know of it, it stays as it is: a private event does not get on Explore by that
        await tx
          .update(events)
          .set({
            ...fields,
            ...its,
            endIsGuess,
            capacity,
            onExplore: input.onExplore ?? one.onExplore,
          })
          .where(eq(events.id, one.id));
        // With the storage off a form sees no poster and no video. What it sends back is not a wish to take them off
        if (input.posterId !== undefined && (input.posterId !== null || this.storage.isOn)) {
          await this.posters.replace(tx, orgId, one.id, input.posterId);
        }
        if (input.videoId !== undefined && (input.videoId !== null || this.storage.isOn)) {
          await this.videos.replace(tx, orgId, one.id, input.videoId, input.videoWords ?? null);
        }
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_UPDATED, one.id);
      }
      const along = drafts.map(({ id }) => id);
      // Takes the sections' prices with them
      await tx.delete(ticketTypes).where(inArray(ticketTypes.eventId, [eventId, ...along]));
      await priceSections(tx, orgId, eventId, input.ticketTypes, limits);
      await copyPrices(tx, eventId, along);
      await this.people.replace(tx, principal, [eventId, ...along], input);
      await this.setups.checkDates(tx, event.seriesId);
      if (input.moreDates?.length) {
        await this.add(tx, principal, eventId, input.moreDates);
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** A draft that nobody could buy, for good. Of a series, this date alone: the others go on, and so does the address of the series. */
  remove(principal: Principal, eventId: string): Promise<void> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { orgId } = principal;
    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event } = await this.setups.lock(tx, eventId);
      const { seriesId } = event;
      assertNeverOnSale(event);
      if (seriesId !== null) {
        assertPassKeepsDates(
          event,
          await tx
            .select({ isPass: events.isPass })
            .from(events)
            .where(
              and(
                eq(events.seriesId, seriesId),
                ne(events.id, eventId),
                isNull(events.cancelledAt),
              ),
            ),
        );
      }
      // Pictures and a video that nothing else shows are let go, and performers take their greetings along
      await this.posters.replace(tx, orgId, eventId, null);
      await this.videos.replace(tx, orgId, eventId, null, null);
      await this.people.replace(tx, principal, [eventId], { performers: [], sponsors: [] });
      // Its prices go with it
      await tx.delete(events).where(eq(events.id, eventId));
      // The name, because from now on there is nothing left to look it up in
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_DELETED, eventId, {
        name: event.name,
        startsAt: event.startsAt,
      });
    });
  }

  get(orgId: string, eventId: string): Promise<EventSetup> {
    return this.tenantDb.withTenant(orgId, (tx) => this.setups.find(tx, eventId));
  }

  /** Drafts like the event, with its prices and words. They make it a series, if it is none yet. */
  addDates(principal: Principal, eventId: string, dates: EventDateDto[]): Promise<AddedDates> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    return this.tenantDb.withTenant(principal.orgId, (tx) =>
      this.add(tx, principal, eventId, dates),
    );
  }

  async publish(
    principal: Principal,
    eventId: string,
    version: string | undefined,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { orgId } = principal;
    const now = this.clock.now();

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, which);
      const status = nextStatusOnPublish(event.status);
      await assertNothingStopped(tx);
      assertUnchanged(event.version, version);
      const drafts = [event, ...others.filter((other) => other.status === EVENT_STATUS.DRAFT)];
      const ids = drafts.map(({ id }) => id);
      if (drafts.length > 1) {
        assertFitInOneGo(await this.inventory.seatsOf(tx, ids), drafts.length);
      }
      await this.setups.applyToEachDate(
        tx,
        event,
        drafts,
        async ({ id, onExplore, ticketTypes: types, ...times }) => {
          // A draft may have waited past its own start, or past its early bird
          assertStillToCome(times, now);
          assertBatchesFit(types, times, now);
          await tx.update(events).set({ status, publishedAt: now }).where(eq(events.id, id));
          await this.inventory.stockEvent(tx, orgId, id);
          if (onExplore) {
            await this.checks.ask(tx, orgId, id);
          }
          await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_PUBLISHED, id);
        },
      );
      if (event.seriesId !== null) {
        assertPassFits(await this.sharedSections(tx, event.seriesId));
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** Closes or reopens the sales of a published event. Holds already placed can still be paid for. */
  async setSales(
    principal: Principal,
    eventId: string,
    status: PublicEventStatus,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const { setup, changed } = await this.setups.changeDates(
      principal,
      eventId,
      which,
      async (tx, event) => {
        assertPublished(event.status);
        // Also to closing it: they would read that it worked, and Kataar would open it again
        assertNotStopped(event.stoppedBecause);
        if (event.status === status) {
          return;
        }
        if (status === EVENT_STATUS.ON_SALE) {
          await assertNothingStopped(tx);
        }
        await tx.update(events).set({ status }).where(eq(events.id, event.id));
        await this.setups.record(
          tx,
          principal,
          status === EVENT_STATUS.CLOSED
            ? AUDIT_ACTION.EVENT_SALES_CLOSED
            : AUDIT_ACTION.EVENT_SALES_REOPENED,
          event.id,
        );
      },
      (other) => other.status !== EVENT_STATUS.DRAFT && other.stoppedBecause === null,
    );
    await this.refresh(principal, changed);
    return setup;
  }

  async changeOpening(
    principal: Principal,
    eventId: string,
    { salesOpenAt, waitingRoom }: ChangeOpeningDto,
    which: WhichDates,
  ): Promise<EventSetup> {
    assertCan(principal, PERMISSION.CATALOG_WRITE);
    const now = this.clock.now();
    const opening = salesOpenAt === null ? now : new Date(salesOpenAt);
    const { setup, changed } = await this.setups.changeDates(
      principal,
      eventId,
      which,
      async (tx, event) => {
        assertPublished(event.status);
        assertNotOpened(event.salesOpenAt, now);
        if (salesOpenAt !== null) {
          assertOpensInFuture(opening, now);
        }
        assertTimesFit({ ...event, salesOpenAt: opening });
        // Nobody notices by themselves that no early bird is left. No sales have opened, so all of them can still get other times
        for (const type of event.ticketTypes) {
          validateBatches(type, type.batches, { opensAt: opening, endsAt: salesEndOf(event) });
        }
        await tx
          .update(events)
          .set({ salesOpenAt: opening, waitingRoom })
          .where(eq(events.id, event.id));
        await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_OPENING_CHANGED, event.id);
      },
      (other) =>
        other.status !== EVENT_STATUS.DRAFT &&
        other.salesOpenAt !== null &&
        other.salesOpenAt > now,
    );
    await this.refresh(principal, changed);
    return setup;
  }

  private async refresh({ orgId }: Principal, ids: string[]): Promise<void> {
    for (const id of ids) {
      await this.rooms.refresh(orgId, id);
    }
  }

  private async seriesOf(tx: Tx, eventId: string): Promise<string> {
    const { event } = await this.setups.lock(tx, eventId);
    assertHasDates(event);
    return event.seriesId;
  }

  private async add(
    tx: Tx,
    principal: Principal,
    eventId: string,
    dates: EventDateDto[],
  ): Promise<AddedDates> {
    const { event } = await this.setups.lock(tx, eventId);
    assertIsDate(event);
    const seriesId = event.seriesId ?? event.id;
    if (event.seriesId === null) {
      await tx.update(events).set({ seriesId }).where(eq(events.id, eventId));
    }

    const now = this.clock.now();
    const salesOpenAt = event.salesOpenAt && event.salesOpenAt > now ? event.salesOpenAt : null;
    const times = dates
      .map((date) => ({ ...timesOf(date, event), salesOpenAt }))
      .toSorted((a, b) => Number(a.startsAt) - Number(b.startsAt));
    for (const one of times) {
      this.checkTimes(one, event.endIsGuess);
    }

    // What Kataar has said against the event is copied too, so that nobody gets around it with one more date. That somebody picked it is not:
    // nobody has seen this one, and it can become anything before it is published
    const {
      id: _id,
      createdAt: _createdAt,
      ...same
    } = oneRow(await tx.select().from(events).where(eq(events.id, eventId)));
    const fresh = {
      status: 'draft' as const,
      publishedAt: null,
      stoppedBecause: null,
      statusBeforeStop: null,
      cancelledAt: null,
      pickedAt: null,
    };
    const added = await tx
      .insert(events)
      .values(
        times.map((one) => ({
          ...same,
          ...fresh,
          ...one,
          id: newIdInSeries(seriesId),
          endIsGuess: event.endIsGuess && one.endsAt !== null,
        })),
      )
      .returning({ id: events.id, startsAt: events.startsAt });
    await this.setups.checkDates(tx, seriesId);
    const ids = added.map(({ id }) => id);
    await copyPrices(tx, eventId, ids);
    await this.people.copy(tx, eventId, ids);
    for (const id of ids) {
      await this.setups.record(tx, principal, AUDIT_ACTION.EVENT_CREATED, id);
    }
    return { seriesId, added };
  }

  /** The sections that both a pass and a date sell, of all that is published and not over or cancelled. */
  private async sharedSections(tx: Tx, seriesId: string): Promise<SharedSection[]> {
    const ofPasses = sql<number>`sum(${placesOf}) filter (where ${events.isPass})`.mapWith(Number);
    const ofDate = sql<number>`max(${placesOf}) filter (where not ${events.isPass})`.mapWith(
      Number,
    );
    return tx
      .select({ name: venueSections.name, capacity: venueSections.capacity, ofPasses, ofDate })
      .from(events)
      .innerJoin(eventSections, eq(eventSections.eventId, events.id))
      .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
      .where(
        and(
          eq(events.seriesId, seriesId),
          ne(events.status, EVENT_STATUS.DRAFT),
          isNull(events.cancelledAt),
          not(isOver(this.clock.now())),
        ),
      )
      .groupBy(venueSections.id)
      .having(sql`bool_or(${events.isPass}) and not bool_and(${events.isPass})`)
      .orderBy(venueSections.id);
  }

  private toEventColumns({
    venueId,
    name,
    description,
    minAge,
    allAges,
    languages,
    terms,
    type,
    category,
    suggestedType,
    startsAt,
    endsAt,
    endIsGuess = false,
    doorsAt,
    salesOpenAt,
    salesEndAt,
    waitingRoom = false,
    onExplore = true,
    holdTtlSeconds,
    maxTicketsPerHold,
    maxTicketsPerPerson,
    ...rest
  }: EventDto) {
    const times = {
      startsAt: new Date(startsAt),
      endsAt: toDateOrNull(endsAt),
      doorsAt: toDateOrNull(doorsAt),
      salesOpenAt: toDateOrNull(salesOpenAt),
      salesEndAt: toDateOrNull(salesEndAt),
    };
    this.checkTimes(times, endIsGuess);
    return {
      venueId,
      name,
      description: description ?? null,
      ...toAgeColumns({ minAge, allAges }),
      languages: languages ?? [],
      terms: terms ?? null,
      ...definedVisitFields(rest),
      ...classify({ type, category, suggestedType }),
      ...times,
      endIsGuess: endIsGuess && times.endsAt !== null,
      waitingRoom,
      onExplore,
      ...validateEventSettings({ holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson }),
    };
  }

  private checkTimes(times: EventTimes, endIsGuess: boolean): void {
    assertStillToCome(times, this.clock.now());
    assertTimesFit(times);
    if (endIsGuess) {
      assertGuessFits(times);
    }
  }
}

/** Of a further date. What is left out is as far from its start as on the `first`; null is said, and means none. */
const timesOf = (
  date: EventDateDto,
  first: Pick<EventTimes, 'startsAt' | 'endsAt' | 'doorsAt' | 'salesEndAt'>,
) => {
  const startsAt = new Date(date.startsAt);
  const daysApartMs = differenceInMilliseconds(startsAt, first.startsAt);
  const ownOrShifted = (own: string | null | undefined, ofFirst: Date | null) =>
    own === undefined ? shiftDate(ofFirst, daysApartMs) : toDateOrNull(own);
  return {
    startsAt,
    endsAt: ownOrShifted(date.endsAt, first.endsAt),
    doorsAt: ownOrShifted(date.doorsAt, first.doorsAt),
    salesEndAt: ownOrShifted(date.salesEndAt, first.salesEndAt),
  };
};

/** Null and not undefined, so that a change can take it away. Who sends back what the API answered sends null. */
const toDateOrNull = (moment: string | null | undefined) => (moment ? new Date(moment) : null);

/** A new id for one more event of a series. It ends like that of the first, and the drawn poster is made of that end, so all of them look alike wherever they show. */
const newIdInSeries = (seriesId: string) =>
  sql<string>`(left(uuidv7()::text, 24) || right(${seriesId}::text, 12))::uuid`;

const assertNothingStopped = async (tx: Tx): Promise<void> => {
  const [stopped] = await tx
    .select({ name: events.name })
    .from(events)
    .where(isNotNull(events.stoppedBecause))
    .limit(1);
  assertNoneStopped(stopped?.name ?? null);
};

const checkPricing = async (
  tx: Tx,
  { venueId, ticketTypes: types, sectionLimits }: EventDto,
  times: EventTimes,
  now: Date,
) => {
  const { sections, timezone } = await findVenue(tx, venueId);
  validateTicketTypes(
    sections.map((section) => section.id),
    types,
  );
  const { limits, capacity } = resolveSectionLimits(sections, sectionLimits ?? []);
  const inBatches = types.map((type) => ({ ...type, batches: batchesFrom(type.batches) }));
  assertBatchesFit(inBatches, times, now);
  for (const type of inBatches) {
    assertFewerThanPlaces(type, type.batches, sections, limits);
  }
  return { limits, capacity, timezone };
};

const priceSections = async (
  tx: Tx,
  orgId: string,
  eventId: string,
  types: EventDto['ticketTypes'],
  limits: SectionLimit[],
): Promise<void> => {
  const places = new Map(limits.map((limit) => [limit.sectionId, limit.places]));
  for (const { name, priceMinor, currency, sectionIds, batches } of types) {
    const ticketType = oneRow(
      await tx
        .insert(ticketTypes)
        .values({ orgId, eventId, name, priceMinor, currency })
        .returning({ id: ticketTypes.id }),
    );
    await tx.insert(eventSections).values(
      sectionIds.map((sectionId) => ({
        orgId,
        eventId,
        sectionId,
        ticketTypeId: ticketType.id,
        places: places.get(sectionId) ?? null,
      })),
    );
    await insertBatches(tx, { orgId, eventId, ticketTypeId: ticketType.id }, batchesFrom(batches));
  }
};

/** A few statements, however many dates there are. A ticket type's name is unique in its event. */
const copyPrices = async (tx: Tx, from: string, to: string[]): Promise<void> => {
  if (to.length === 0) {
    return;
  }
  await tx.execute(sql`
    insert into ticket_types (org_id, event_id, name, price_minor, currency)
    select type.org_id, date.id, type.name, type.price_minor, type.currency
    from ticket_types type cross join unnest(${sql.param(to)}::uuid[]) date (id)
    where type.event_id = ${from}
    order by date.id, type.id`);
  await tx.execute(sql`
    insert into event_sections (org_id, event_id, section_id, ticket_type_id, places)
    select priced.org_id, copy.event_id, priced.section_id, copy.id, priced.places
    from event_sections priced
    join ticket_types type on type.id = priced.ticket_type_id
    join ticket_types copy on copy.name = type.name and copy.event_id = any(${sql.param(to)}::uuid[])
    where priced.event_id = ${from}`);
  await copyBatches(tx, from, to);
};
