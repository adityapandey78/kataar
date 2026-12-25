import { createHash } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq, isNotNull } from 'drizzle-orm';
import type { AuditAction, EventSetup, PublicEventStatus } from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { exploreColumns } from '@/common/db/explore-state.js';
import { events, eventSections, posterOf, ticketTypes } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { MediaStorage } from '@/common/storage/media-storage.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { agesOf, assertCanChange, assertEndIsOpen, assertGuessFits, assertNoneStopped, assertNotOpened, assertNotStopped, assertOpensInFuture, assertPublished, assertStillToCome, assertTimesFit, assertUnchanged, classify, nextStatusOnPublish, validateEventSettings, validateTicketTypes } from '@/modules/catalog/domain/event-rules.js';
import type { ChangeEndDto, ChangeEventDto, ChangeOpeningDto, ChangeRulesDto, ChangeTypeDto } from '@/modules/catalog/dto/change-event.dto.js';
import type { CreateEventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { findVenue } from '@/modules/catalog/services/venues.service.js';
import { PicturesService } from '@/modules/media/services/pictures.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';
import { ChecksService } from '@/modules/trust/services/checks.service.js';

type EventAction = Extract<AuditAction, `event.${string}`>;

@Injectable()
export class EventsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly rooms: RoomsService,
    private readonly pictures: PicturesService,
    private readonly checks: ChecksService,
    private readonly storage: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  create(principal: Principal, input: CreateEventDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const fields = this.checked(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      await checkPricing(tx, input);
      const poster = await this.posterFor(tx, input.posterId ?? null);
      const { id } = oneRow(await tx.insert(events).values({ orgId, ...fields, ...poster }).returning({ id: events.id }));
      await priceSections(tx, orgId, id, input.ticketTypes);
      await this.recordChange(tx, principal, 'event.created', id);
      return this.find(tx, id);
    });
  }

  /** Replaces a draft with what is sent, prices included. */
  change(principal: Principal, eventId: string, input: ChangeEventDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const fields = this.checked(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const event = await this.lock(tx, eventId);
      assertCanChange(event.status);
      assertUnchanged(event.version, input.version);
      await checkPricing(tx, input);
      // Left out by whoever does not know of it, it stays as it is: a private event does not get on Explore by that
      await tx.update(events).set({ ...fields, onExplore: input.onExplore ?? event.onExplore }).where(eq(events.id, eventId));
      // With the storage off a form sees no poster. What it sends back is not a wish to take it off
      if (input.posterId !== undefined && (input.posterId !== null || this.storage.isOn)) await this.replacePoster(tx, orgId, eventId, input.posterId);
      // Takes the sections' prices with them
      await tx.delete(ticketTypes).where(eq(ticketTypes.eventId, eventId));
      await priceSections(tx, orgId, eventId, input.ticketTypes);
      await this.recordChange(tx, principal, 'event.updated', eventId);
      return this.find(tx, eventId);
    });
  }

  get(orgId: string, eventId: string) {
    return this.tenantDb.withTenant(orgId, (tx) => this.find(tx, eventId));
  }

  publish(principal: Principal, eventId: string, version?: string) {
    assertCan(principal, 'catalog.write');
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const event = await this.lock(tx, eventId);
      const status = nextStatusOnPublish(event.status);
      await assertNothingStopped(tx);
      assertUnchanged(event.version, version);
      const now = this.clock.now();
      // A draft may have waited past its own start
      assertStillToCome(event, now);
      await tx.update(events).set({ status, publishedAt: now }).where(eq(events.id, eventId));
      await this.inventory.stockEvent(tx, orgId, eventId);
      if (event.onExplore) await this.checks.ask(tx, orgId, eventId);

      await this.recordChange(tx, principal, 'event.published', eventId);
      return this.find(tx, eventId);
    });
  }

  /** Closes or reopens the sales of a published event. Holds already placed can still be paid for. */
  async setSales(principal: Principal, eventId: string, status: PublicEventStatus): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    const changed = await this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = await this.lock(tx, eventId);
      assertPublished(event.status);
      // Also to closing it: they would read that it worked, and Kataar would open it again
      assertNotStopped(event.stoppedBecause);
      if (event.status === status) return event;
      if (status === 'on_sale') await assertNothingStopped(tx);
      await tx.update(events).set({ status }).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, status === 'closed' ? 'event.sales_closed' : 'event.sales_reopened', eventId);
      return this.find(tx, eventId);
    });
    await this.rooms.refresh(principal.orgId, eventId);
    return changed;
  }

  async changeOpening(principal: Principal, eventId: string, { salesOpenAt, waitingRoom }: ChangeOpeningDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    const changed = await this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = await this.lock(tx, eventId);
      assertPublished(event.status);
      const now = this.clock.now();
      assertNotOpened(event.salesOpenAt, now);
      if (salesOpenAt !== null) assertOpensInFuture(new Date(salesOpenAt), now);
      const opening = salesOpenAt === null ? now : new Date(salesOpenAt);
      assertTimesFit({ ...event, salesOpenAt: opening });
      await tx.update(events).set({ salesOpenAt: opening, waitingRoom }).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, 'event.opening_changed', eventId);
      return this.find(tx, eventId);
    });
    await this.rooms.refresh(principal.orgId, eventId);
    return changed;
  }

  changeEnd(principal: Principal, eventId: string, input: ChangeEndDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const endsAt = new Date(input.endsAt);

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = await this.lock(tx, eventId);
      const isSame = event.endsAt?.getTime() === endsAt.getTime();
      if (isSame && !event.endIsGuess) return event;
      if (!isSame) assertEndIsOpen(event, this.clock.now());
      // Sales that were to go on until the end still do
      const salesEndAt = event.salesEndAt && event.salesEndAt.getTime() === event.endsAt?.getTime() ? endsAt : event.salesEndAt;
      assertTimesFit({ ...event, endsAt, salesEndAt });
      await tx.update(events).set({ endsAt, salesEndAt, endIsGuess: false }).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, 'event.end_said', eventId, { endsAt, endsAtBefore: event.endsAt, salesEndAt, salesEndAtBefore: event.salesEndAt });
      return this.find(tx, eventId);
    });
  }

  /** At any time: nobody bought a ticket because of the list it stood in. */
  changeExplore(principal: Principal, eventId: string, onExplore: boolean): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = await this.lock(tx, eventId);
      if (event.onExplore === onExplore) return event;
      await tx.update(events).set({ onExplore }).where(eq(events.id, eventId));
      if (onExplore && event.status !== 'draft') await this.checks.ask(tx, principal.orgId, eventId);
      await this.recordChange(tx, principal, 'event.explore_changed', eventId, { onExplore });
      return this.find(tx, eventId);
    });
  }

  describe(principal: Principal, eventId: string, description: string | null): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await this.lock(tx, eventId);
      await tx.update(events).set({ description }).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, 'event.description_changed', eventId);
      return this.find(tx, eventId);
    });
  }

  changeType(principal: Principal, eventId: string, input: ChangeTypeDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const kind = classify(input);

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await this.lock(tx, eventId);
      await tx.update(events).set(kind).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, 'event.type_changed', eventId);
      return this.find(tx, eventId);
    });
  }

  changeRules(principal: Principal, eventId: string, { languages, terms, ...age }: ChangeRulesDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const said = agesOf(age);

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const before = await this.lock(tx, eventId);
      const { minAge } = said;
      // Software that does not know of it leaves it out, and that is no wish to take back what somebody has said
      const allAges = age.allAges === undefined && minAge === null ? before.allAges : said.allAges;
      await tx.update(events).set({ minAge, allAges, languages, terms }).where(eq(events.id, eventId));
      // Somebody may have bought under the old ones, so what they were stays on record
      await this.recordChange(tx, principal, 'event.rules_changed', eventId, { minAge, minAgeBefore: before.minAge, allAges, allAgesBefore: before.allAges, languagesBefore: before.languages, termsBefore: before.terms });
      return this.find(tx, eventId);
    });
  }

  changePoster(principal: Principal, eventId: string, pictureId: string | null): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await this.lock(tx, eventId);
      const pictureBefore = await this.replacePoster(tx, principal.orgId, eventId, pictureId);
      await this.recordChange(tx, principal, 'event.poster_changed', eventId, { pictureId, pictureBefore });
      return this.find(tx, eventId);
    });
  }

  /** Answers the picture it had, from the table: with the storage off an event is read as if it had none. */
  private async replacePoster(tx: Tx, orgId: string, eventId: string, pictureId: string | null): Promise<string | null> {
    const { before } = oneRow(await tx.select({ before: events.posterId }).from(events).where(eq(events.id, eventId)));
    if (before === pictureId) return before;
    await tx.update(events).set(await this.posterFor(tx, pictureId)).where(eq(events.id, eventId));
    if (before) await this.pictures.letGo(tx, orgId, before);
    return before;
  }

  private async posterFor(tx: Tx, pictureId: string | null) {
    const picture = pictureId === null ? null : await this.pictures.take(tx, pictureId);
    return { posterId: picture?.id ?? null, posterWidth: picture?.width ?? null, posterHeight: picture?.height ?? null };
  }

  private checked({ venueId, name, description, minAge, allAges, languages, terms, type, category, suggestedType, startsAt, endsAt, endIsGuess = false, doorsAt, salesOpenAt, salesEndAt, waitingRoom = false, onExplore = true, holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson }: CreateEventDto) {
    const times = { startsAt: new Date(startsAt), endsAt: said(endsAt), doorsAt: said(doorsAt), salesOpenAt: said(salesOpenAt), salesEndAt: said(salesEndAt) };
    assertStillToCome(times, this.clock.now());
    assertTimesFit(times);
    if (endIsGuess) assertGuessFits(times);
    return { venueId, name, description: description ?? null, ...agesOf({ minAge, allAges }), languages: languages ?? [], terms: terms ?? null, ...classify({ type, category, suggestedType }), ...times, endIsGuess: endIsGuess && times.endsAt !== null, waitingRoom, onExplore, ...validateEventSettings({ holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson }) };
  }

  private recordChange(tx: Tx, principal: Principal, action: EventAction, id: string, metadata?: Record<string, unknown>) {
    return this.audit.record(tx, principal.orgId, { actor: auditActorFor(principal), action, target: { type: 'event', id }, metadata });
  }

  /** Locks the event, so that of two people changing or publishing it one waits and then sees what the other did. Not its key: buyers go on holding tickets. */
  private async lock(tx: Tx, eventId: string): Promise<EventSetup> {
    await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for('no key update');
    return this.find(tx, eventId);
  }

  private async find(tx: Tx, eventId: string): Promise<EventSetup> {
    const [event] = await tx
      .select({
        id: events.id,
        venueId: events.venueId,
        name: events.name,
        poster: posterOf(events),
        description: events.description,
        category: events.category,
        type: events.type,
        suggestedType: events.suggestedType,
        minAge: events.minAge,
        allAges: events.allAges,
        languages: events.languages,
        terms: events.terms,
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
      })
      .from(events)
      .where(eq(events.id, eventId));
    if (!event) throw new NotFoundException('Event not found');
    const { explore, stoppedBecause, ...ours } = event;

    const types = await tx
      .select({ id: ticketTypes.id, name: ticketTypes.name, priceMinor: ticketTypes.priceMinor, currency: ticketTypes.currency })
      .from(ticketTypes)
      .where(eq(ticketTypes.eventId, eventId))
      .orderBy(ticketTypes.id);
    const pricedSections = await tx
      .select({ sectionId: eventSections.sectionId, ticketTypeId: eventSections.ticketTypeId })
      .from(eventSections)
      .where(eq(eventSections.eventId, eventId))
      .orderBy(eventSections.sectionId);

    const setup = {
      ...ours,
      poster: this.storage.picture(ours.poster),
      ticketTypes: types.map((type) => ({
        ...type,
        sectionIds: pricedSections.filter((link) => link.ticketTypeId === type.id).map((link) => link.sectionId),
      })),
    };
    // What Kataar decides meanwhile is no change of the event, so it is not in its version
    return { ...setup, explore, stoppedBecause, version: createHash('sha256').update(JSON.stringify(setup)).digest('base64url') };
  }
}

/** Null and not undefined, so that a change can take it away. Who sends back what the API answered sends null. */
const said = (moment: string | null | undefined) => (moment ? new Date(moment) : null);

async function assertNothingStopped(tx: Tx): Promise<void> {
  const [stopped] = await tx.select({ name: events.name }).from(events).where(isNotNull(events.stoppedBecause)).limit(1);
  assertNoneStopped(stopped?.name ?? null);
}

async function checkPricing(tx: Tx, { venueId, ticketTypes: types }: CreateEventDto): Promise<void> {
  const venue = await findVenue(tx, venueId);
  validateTicketTypes(
    venue.sections.map((section) => section.id),
    types,
  );
}

async function priceSections(tx: Tx, orgId: string, eventId: string, types: CreateEventDto['ticketTypes']): Promise<void> {
  for (const { name, priceMinor, currency, sectionIds } of types) {
    const ticketType = oneRow(await tx.insert(ticketTypes).values({ orgId, eventId, name, priceMinor, currency }).returning({ id: ticketTypes.id }));
    await tx.insert(eventSections).values(sectionIds.map((sectionId) => ({ orgId, eventId, sectionId, ticketTypeId: ticketType.id })));
  }
}
