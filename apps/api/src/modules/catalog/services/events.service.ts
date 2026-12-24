import { createHash } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { AuditAction, EventSetup, PublicEventStatus } from '@kataar/shared';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { events, eventSections, ticketTypes } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { assertCanChange, assertNotOpened, assertOpensInFuture, assertPublished, assertStillToCome, assertTimesFit, assertUnchanged, classify, nextStatusOnPublish, validateEventSettings, validateTicketTypes } from '@/modules/catalog/domain/event-rules.js';
import type { ChangeEventDto, ChangeOpeningDto, ChangeRulesDto, ChangeTypeDto } from '@/modules/catalog/dto/change-event.dto.js';
import type { CreateEventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { findVenue } from '@/modules/catalog/services/venues.service.js';
import { RoomsService } from '@/modules/rooms/services/rooms.service.js';

type EventAction = Extract<AuditAction, `event.${string}`>;

@Injectable()
export class EventsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly rooms: RoomsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  create(principal: Principal, input: CreateEventDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const fields = this.checked(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      await checkPricing(tx, input);
      const { id } = oneRow(await tx.insert(events).values({ orgId, ...fields }).returning({ id: events.id }));
      await priceSections(tx, orgId, id, input.ticketTypes);
      await this.recordChange(tx, principal, 'event.created', id);
      return findEvent(tx, id);
    });
  }

  /** Replaces a draft with what is sent, prices included. */
  change(principal: Principal, eventId: string, input: ChangeEventDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const fields = this.checked(input);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const event = await lockEvent(tx, eventId);
      assertCanChange(event.status);
      assertUnchanged(event.version, input.version);
      await checkPricing(tx, input);
      await tx.update(events).set(fields).where(eq(events.id, eventId));
      // Takes the sections' prices with them
      await tx.delete(ticketTypes).where(eq(ticketTypes.eventId, eventId));
      await priceSections(tx, orgId, eventId, input.ticketTypes);
      await this.recordChange(tx, principal, 'event.updated', eventId);
      return findEvent(tx, eventId);
    });
  }

  get(orgId: string, eventId: string) {
    return this.tenantDb.withTenant(orgId, (tx) => findEvent(tx, eventId));
  }

  publish(principal: Principal, eventId: string, version?: string) {
    assertCan(principal, 'catalog.write');
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const event = await lockEvent(tx, eventId);
      const status = nextStatusOnPublish(event.status);
      assertUnchanged(event.version, version);
      const now = this.clock.now();
      // A draft may have waited past its own start
      assertStillToCome(event, now);
      await tx.update(events).set({ status, publishedAt: now }).where(eq(events.id, eventId));
      await this.inventory.stockEvent(tx, orgId, eventId);

      await this.recordChange(tx, principal, 'event.published', eventId);
      return findEvent(tx, eventId);
    });
  }

  /** Closes or reopens the sales of a published event. Holds already placed can still be paid for. */
  async setSales(principal: Principal, eventId: string, status: PublicEventStatus): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    const changed = await this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = await lockEvent(tx, eventId);
      assertPublished(event.status);
      if (event.status === status) return event;
      await tx.update(events).set({ status }).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, status === 'closed' ? 'event.sales_closed' : 'event.sales_reopened', eventId);
      return findEvent(tx, eventId);
    });
    await this.rooms.refresh(principal.orgId, eventId);
    return changed;
  }

  async changeOpening(principal: Principal, eventId: string, { salesOpenAt, waitingRoom }: ChangeOpeningDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    const changed = await this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = await lockEvent(tx, eventId);
      assertPublished(event.status);
      const now = this.clock.now();
      assertNotOpened(event.salesOpenAt, now);
      if (salesOpenAt !== null) assertOpensInFuture(new Date(salesOpenAt), now);
      const opening = salesOpenAt === null ? now : new Date(salesOpenAt);
      assertTimesFit({ ...event, salesOpenAt: opening });
      await tx.update(events).set({ salesOpenAt: opening, waitingRoom }).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, 'event.opening_changed', eventId);
      return findEvent(tx, eventId);
    });
    await this.rooms.refresh(principal.orgId, eventId);
    return changed;
  }

  describe(principal: Principal, eventId: string, description: string | null): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await lockEvent(tx, eventId);
      await tx.update(events).set({ description }).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, 'event.description_changed', eventId);
      return findEvent(tx, eventId);
    });
  }

  changeType(principal: Principal, eventId: string, input: ChangeTypeDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');
    const kind = classify(input);

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      await lockEvent(tx, eventId);
      await tx.update(events).set(kind).where(eq(events.id, eventId));
      await this.recordChange(tx, principal, 'event.type_changed', eventId);
      return findEvent(tx, eventId);
    });
  }

  changeRules(principal: Principal, eventId: string, { minAge, languages, terms }: ChangeRulesDto): Promise<EventSetup> {
    assertCan(principal, 'catalog.write');

    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const before = await lockEvent(tx, eventId);
      await tx.update(events).set({ minAge, languages, terms }).where(eq(events.id, eventId));
      // Somebody may have bought under the old ones, so what they were stays on record
      await this.recordChange(tx, principal, 'event.rules_changed', eventId, { minAge, minAgeBefore: before.minAge, languagesBefore: before.languages, termsBefore: before.terms });
      return findEvent(tx, eventId);
    });
  }

  private checked({ venueId, name, description, minAge, languages, terms, type, category, suggestedType, startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt, waitingRoom = false, holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson }: CreateEventDto) {
    const times = { startsAt: new Date(startsAt), endsAt: said(endsAt), doorsAt: said(doorsAt), salesOpenAt: said(salesOpenAt), salesEndAt: said(salesEndAt) };
    assertStillToCome(times, this.clock.now());
    assertTimesFit(times);
    return { venueId, name, description: description ?? null, minAge: minAge ?? null, languages: languages ?? [], terms: terms ?? null, ...classify({ type, category, suggestedType }), ...times, waitingRoom, ...validateEventSettings({ holdTtlSeconds, maxTicketsPerHold, maxTicketsPerPerson }) };
  }

  private recordChange(tx: Tx, principal: Principal, action: EventAction, id: string, metadata?: Record<string, unknown>) {
    return this.audit.record(tx, principal.orgId, { actor: auditActorFor(principal), action, target: { type: 'event', id }, metadata });
  }
}

/** Null and not undefined, so that a change can take it away. Who sends back what the API answered sends null. */
const said = (moment: string | null | undefined) => (moment ? new Date(moment) : null);

/** Locks the event, so that of two people changing or publishing it one waits and then sees what the other did. Not its key: buyers go on holding tickets. */
async function lockEvent(tx: Tx, eventId: string): Promise<EventSetup> {
  await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for('no key update');
  return findEvent(tx, eventId);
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

async function findEvent(tx: Tx, eventId: string): Promise<EventSetup> {
  const [event] = await tx
    .select({
      id: events.id,
      venueId: events.venueId,
      name: events.name,
      description: events.description,
      category: events.category,
      type: events.type,
      suggestedType: events.suggestedType,
      minAge: events.minAge,
      languages: events.languages,
      terms: events.terms,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      doorsAt: events.doorsAt,
      status: events.status,
      holdTtlSeconds: events.holdTtlSeconds,
      maxTicketsPerHold: events.maxTicketsPerHold,
      maxTicketsPerPerson: events.maxTicketsPerPerson,
      salesOpenAt: events.salesOpenAt,
      salesEndAt: events.salesEndAt,
      waitingRoom: events.waitingRoom,
      publishedAt: events.publishedAt,
      createdAt: events.createdAt,
    })
    .from(events)
    .where(eq(events.id, eventId));
  if (!event) throw new NotFoundException('Event not found');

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
    ...event,
    ticketTypes: types.map((type) => ({
      ...type,
      sectionIds: pricedSections.filter((link) => link.ticketTypeId === type.id).map((link) => link.sectionId),
    })),
  };
  return { ...setup, version: createHash('sha256').update(JSON.stringify(setup)).digest('base64url') };
}
