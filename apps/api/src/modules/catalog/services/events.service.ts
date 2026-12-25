import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm';
import type { AddedDates, EventSetup, PublicEventStatus } from '@kataar/shared';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { events, eventSections, ticketTypes } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { agesOf, assertCanChange, assertGuessFits, assertNoneStopped, assertNotOpened, assertNotStopped, assertOpensInFuture, assertPublished, assertStillToCome, assertTimesFit, assertUnchanged, classify, type EventTimes, limited, nextStatusOnPublish, type SectionLimit, validateEventSettings, validateTicketTypes } from '@/modules/catalog/domain/event-rules.js';
import { alongWith, assertDatesFit, assertFitInOneGo, assertHasDates, assertIsDate } from '@/modules/catalog/domain/series.js';
import type { ChangeEventDto, ChangeOpeningDto } from '@/modules/catalog/dto/change-event.dto.js';
import type { CreateEventDto, EventDateDto, EventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { PostersService } from '@/modules/catalog/services/posters.service.js';
import { SetupsService, type WhichDates } from '@/modules/catalog/services/setups.service.js';
import { findVenue } from '@/modules/catalog/services/venues.service.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';

/** From a draft to the end of its sales. What is only said about an event is `DetailsService`'s. */
@Injectable()
export class EventsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly setups: SetupsService,
    private readonly posters: PostersService,
    private readonly inventory: InventoryService,
    private readonly rooms: RoomsService,
    private readonly checks: ChecksService,
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  create(principal: Principal, input: CreateEventDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const fields = this.checked(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const seriesId = input.passFor === undefined ? null : await this.seriesOf(tx, input.passFor);
      const { limits, capacity } = await checkPricing(tx, input);
      const poster = await this.posters.columnsFor(tx, input.posterId ?? null);
      const ofSeries = seriesId === null ? {} : { id: idIn(seriesId), seriesId, isPass: true };
      const { id } = oneRow(await tx.insert(events).values({ orgId, ...fields, ...poster, capacity, ...ofSeries }).returning({ id: events.id }));
      await priceSections(tx, orgId, id, input.ticketTypes, limits);
      await this.setups.record(tx, principal, 'event.created', id);
      if (input.moreDates?.length) await this.add(tx, principal, id, input.moreDates);
      return this.setups.find(tx, id);
    });
  }

  /** Replaces a draft with what is sent, prices included. `which` also changes the other drafts of its series: each keeps its day. */
  change(principal: Principal, eventId: string, input: ChangeEventDto, which: WhichDates): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const { startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt, ...fields } = this.checked(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, which);
      assertCanChange(event.status);
      assertUnchanged(event.version, input.version);
      const { limits, capacity, timezone } = await checkPricing(tx, input);
      const drafts = others.filter(({ status }) => status === 'draft');
      const times = { startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt };
      const starts = others.filter((other) => !drafts.includes(other)).map((other) => other.startsAt);
      for (const one of [event, ...drafts]) {
        const its = one === event ? times : alongWith(one, event, times, timezone);
        starts.push(its.startsAt);
        if (one !== event) this.checkTimes(its, fields.endIsGuess);
        // Left out by whoever does not know of it, it stays as it is: a private event does not get on Explore by that
        await tx.update(events).set({ ...fields, ...its, endIsGuess: fields.endIsGuess && its.endsAt !== null, capacity, onExplore: input.onExplore ?? one.onExplore }).where(eq(events.id, one.id));
        // With the storage off a form sees no poster. What it sends back is not a wish to take it off
        if (input.posterId !== undefined && (input.posterId !== null || this.storage.isOn)) await this.posters.replace(tx, orgId, one.id, input.posterId);
        await this.setups.record(tx, principal, 'event.updated', one.id);
      }
      const along = drafts.map(({ id }) => id);
      // Takes the sections' prices with them
      await tx.delete(ticketTypes).where(inArray(ticketTypes.eventId, [eventId, ...along]));
      await priceSections(tx, orgId, eventId, input.ticketTypes, limits);
      await copyPrices(tx, eventId, along);
      assertDatesFit(starts);
      if (input.moreDates?.length) await this.add(tx, principal, eventId, input.moreDates);
      return this.setups.find(tx, eventId);
    });
  }

  get(orgId: string, eventId: string): Promise<EventSetup> {
    return this.tenantDb.withTenant(orgId, (tx) => this.setups.find(tx, eventId));
  }

  /** Drafts like the event, with its prices and words. They make it a series, if it is none yet. */
  addDates(principal: Principal, eventId: string, dates: EventDateDto[]): Promise<AddedDates> {
    assertCan(principal, 'catalog.write');
    return this.tenantDb.withTenant(principal.orgId, (tx) => this.add(tx, principal, eventId, dates));
  }

  async publish(principal: Principal, eventId: string, version: string | undefined, which: WhichDates): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const { orgId } = principal;
    const now = this.clock.now();

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const { event, others } = await this.setups.lock(tx, eventId, which);
      const status = nextStatusOnPublish(event.status);
      await assertNothingStopped(tx);
      assertUnchanged(event.version, version);
      const drafts = [event, ...others.filter((other) => other.status === 'draft')];
      const ids = drafts.map(({ id }) => id);
      if (drafts.length > 1) assertFitInOneGo(await this.inventory.seatsOf(tx, ids), drafts.length);
      for (const { id, onExplore, ...times } of drafts) {
        // A draft may have waited past its own start
        assertStillToCome(times, now);
        await tx.update(events).set({ status, publishedAt: now }).where(eq(events.id, id));
        await this.inventory.stockEvent(tx, orgId, id);
        if (onExplore) await this.checks.ask(tx, orgId, id);
        await this.setups.record(tx, principal, 'event.published', id);
      }
      return this.setups.find(tx, eventId);
    });
  }

  /** Closes or reopens the sales of a published event. Holds already placed can still be paid for. */
  async setSales(principal: Principal, eventId: string, status: PublicEventStatus, which: WhichDates): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const { setup, changed } = await this.setups.each(
      principal,
      eventId,
      which,
      async (tx, event) => {
        assertPublished(event.status);
        // Also to closing it: they would read that it worked, and Kataar would open it again
        assertNotStopped(event.stoppedBecause);
        if (event.status === status) return;
        if (status === 'on_sale') await assertNothingStopped(tx);
        await tx.update(events).set({ status }).where(eq(events.id, event.id));
        await this.setups.record(tx, principal, status === 'closed' ? 'event.sales_closed' : 'event.sales_reopened', event.id);
      },
      (other) => other.status !== 'draft' && other.stoppedBecause === null,
    );
    await this.refresh(principal, changed);
    return setup;
  }

  async changeOpening(principal: Principal, eventId: string, { salesOpenAt, waitingRoom }: ChangeOpeningDto, which: WhichDates): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const now = this.clock.now();
    const opening = salesOpenAt === null ? now : new Date(salesOpenAt);
    const { setup, changed } = await this.setups.each(
      principal,
      eventId,
      which,
      async (tx, event) => {
        assertPublished(event.status);
        assertNotOpened(event.salesOpenAt, now);
        if (salesOpenAt !== null) assertOpensInFuture(opening, now);
        assertTimesFit({ ...event, salesOpenAt: opening });
        await tx.update(events).set({ salesOpenAt: opening, waitingRoom }).where(eq(events.id, event.id));
        await this.setups.record(tx, principal, 'event.opening_changed', event.id);
      },
      (other) => other.status !== 'draft' && other.salesOpenAt !== null && other.salesOpenAt > now,
    );
    await this.refresh(principal, changed);
    return setup;
  }

  private async refresh({ orgId }: Principal, ids: string[]): Promise<void> {
    for (const id of ids) await this.rooms.refresh(orgId, id);
  }

  private async seriesOf(tx: Tx, eventId: string): Promise<string> {
    const { event } = await this.setups.lock(tx, eventId);
    assertHasDates(event);
    return event.seriesId;
  }

  private async add(tx: Tx, principal: Principal, eventId: string, dates: EventDateDto[]): Promise<AddedDates> {
    const { event } = await this.setups.lock(tx, eventId, 'series');
    assertIsDate(event);
    const seriesId = event.seriesId ?? event.id;
    if (event.seriesId === null) await tx.update(events).set({ seriesId }).where(eq(events.id, eventId));

    const now = this.clock.now();
    const salesOpenAt = event.salesOpenAt && event.salesOpenAt > now ? event.salesOpenAt : null;
    const times = dates.map((date) => ({ startsAt: new Date(date.startsAt), endsAt: said(date.endsAt), doorsAt: said(date.doorsAt), salesEndAt: said(date.salesEndAt), salesOpenAt })).toSorted((a, b) => Number(a.startsAt) - Number(b.startsAt));
    for (const one of times) this.checkTimes(one, event.endIsGuess);
    const coming = await tx.select({ startsAt: events.startsAt }).from(events).where(and(eq(events.seriesId, seriesId), eq(events.isPass, false), gt(events.startsAt, now)));
    assertDatesFit([...coming, ...times].map(({ startsAt }) => startsAt));

    // What Kataar has said about the event is copied too, so that nobody gets around it with one more date
    const { id: _id, createdAt: _createdAt, ...same } = oneRow(await tx.select().from(events).where(eq(events.id, eventId)));
    const fresh = { status: 'draft' as const, publishedAt: null, stoppedBecause: null, statusBeforeStop: null };
    const added = await tx
      .insert(events)
      .values(times.map((one) => ({ ...same, ...fresh, ...one, id: idIn(seriesId), endIsGuess: event.endIsGuess && one.endsAt !== null })))
      .returning({ id: events.id, startsAt: events.startsAt });
    await copyPrices(tx, eventId, added.map(({ id }) => id));
    for (const { id } of added) await this.setups.record(tx, principal, 'event.created', id);
    return { seriesId, added };
  }

  private checked({ venueId, name, description, minAge, allAges, languages, terms, type, category, suggestedType, startsAt, endsAt, endIsGuess = false, doorsAt, salesOpenAt, salesEndAt, waitingRoom = false, onExplore = true, holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson }: EventDto) {
    const times = { startsAt: new Date(startsAt), endsAt: said(endsAt), doorsAt: said(doorsAt), salesOpenAt: said(salesOpenAt), salesEndAt: said(salesEndAt) };
    this.checkTimes(times, endIsGuess);
    return { venueId, name, description: description ?? null, ...agesOf({ minAge, allAges }), languages: languages ?? [], terms: terms ?? null, ...classify({ type, category, suggestedType }), ...times, endIsGuess: endIsGuess && times.endsAt !== null, waitingRoom, onExplore, ...validateEventSettings({ holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson }) };
  }

  private checkTimes(times: EventTimes, endIsGuess: boolean): void {
    assertStillToCome(times, this.clock.now());
    assertTimesFit(times);
    if (endIsGuess) assertGuessFits(times);
  }
}

/** Null and not undefined, so that a change can take it away. Who sends back what the API answered sends null. */
const said = (moment: string | null | undefined) => (moment ? new Date(moment) : null);

/** A new id for one more event of a series. It ends like that of the first, and the drawn poster is made of that end, so all of them look alike wherever they show. */
const idIn = (seriesId: string) => sql<string>`(left(uuidv7()::text, 24) || right(${seriesId}::text, 12))::uuid`;

async function assertNothingStopped(tx: Tx): Promise<void> {
  const [stopped] = await tx.select({ name: events.name }).from(events).where(isNotNull(events.stoppedBecause)).limit(1);
  assertNoneStopped(stopped?.name ?? null);
}

async function checkPricing(tx: Tx, { venueId, ticketTypes: types, sectionLimits }: EventDto) {
  const { sections, timezone } = await findVenue(tx, venueId);
  validateTicketTypes(
    sections.map((section) => section.id),
    types,
  );
  return { ...limited(sections, sectionLimits ?? []), timezone };
}

async function priceSections(tx: Tx, orgId: string, eventId: string, types: EventDto['ticketTypes'], limits: SectionLimit[]): Promise<void> {
  const places = new Map(limits.map((limit) => [limit.sectionId, limit.places]));
  for (const { name, priceMinor, currency, sectionIds } of types) {
    const ticketType = oneRow(await tx.insert(ticketTypes).values({ orgId, eventId, name, priceMinor, currency }).returning({ id: ticketTypes.id }));
    await tx.insert(eventSections).values(sectionIds.map((sectionId) => ({ orgId, eventId, sectionId, ticketTypeId: ticketType.id, places: places.get(sectionId) ?? null })));
  }
}

/** Two statements, however many dates there are. A ticket type's name is unique in its event. */
async function copyPrices(tx: Tx, from: string, to: string[]): Promise<void> {
  if (to.length === 0) return;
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
}
