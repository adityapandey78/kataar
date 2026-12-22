import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { auditActorFor } from '@/common/audit/audit-actor.js';
import { AuditService } from '@/common/audit/audit.service.js';
import { CLOCK, type Clock } from '@/common/clock/clock.js';
import { oneRow, type Tx } from '@/common/db/db.js';
import { events, eventSections, ticketTypes } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { assertManager } from '@/modules/auth/helpers/permissions.js';
import { InventoryService } from '@/modules/inventory/services/inventory.service.js';
import { assertStartsInFuture, nextStatusOnPublish, validateEventSettings, validateTicketTypes } from '@/modules/catalog/domain/event-rules.js';
import type { CreateEventDto } from '@/modules/catalog/dto/create-event.dto.js';
import { findVenue } from '@/modules/catalog/services/venues.service.js';

@Injectable()
export class EventsService {
  constructor(
    private readonly tenantDb: TenantDb,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  create(principal: Principal, input: CreateEventDto) {
    assertManager(principal);
    const startsAt = new Date(input.startsAt);
    assertStartsInFuture(startsAt, this.clock.now());
    const settings = validateEventSettings({ holdTtlSeconds: input.holdTtlSeconds, maxTicketsPerHold: input.maxTicketsPerHold });
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      const venue = await findVenue(tx, input.venueId);
      validateTicketTypes(
        venue.sections.map((section) => section.id),
        input.ticketTypes,
      );

      const event = oneRow(
        await tx
          .insert(events)
          .values({ orgId, venueId: venue.id, name: input.name, startsAt, ...settings })
          .returning({ id: events.id }),
      );

      for (const type of input.ticketTypes) {
        const ticketType = oneRow(
          await tx
            .insert(ticketTypes)
            .values({ orgId, eventId: event.id, name: type.name, priceMinor: type.priceMinor, currency: type.currency })
            .returning({ id: ticketTypes.id }),
        );
        await tx
          .insert(eventSections)
          .values(type.sectionIds.map((sectionId) => ({ orgId, eventId: event.id, sectionId, ticketTypeId: ticketType.id })));
      }

      await this.audit.record(tx, orgId, {
        actor: auditActorFor(principal),
        action: 'event.created',
        target: { type: 'event', id: event.id },
      });
      return findEvent(tx, event.id);
    });
  }

  get(orgId: string, eventId: string) {
    return this.tenantDb.withTenant(orgId, (tx) => findEvent(tx, eventId));
  }

  publish(principal: Principal, eventId: string) {
    assertManager(principal);
    const { orgId } = principal;

    return this.tenantDb.withTenant(orgId, async (tx) => {
      // Lock the row so two publish calls cannot both see a draft.
      const [event] = await tx.select({ status: events.status }).from(events).where(eq(events.id, eventId)).for('update');
      if (!event) throw new NotFoundException('Event not found');

      const status = nextStatusOnPublish(event.status);
      await tx.update(events).set({ status, publishedAt: this.clock.now() }).where(eq(events.id, eventId));
      await this.inventory.stockEvent(tx, orgId, eventId);

      await this.audit.record(tx, orgId, {
        actor: auditActorFor(principal),
        action: 'event.published',
        target: { type: 'event', id: eventId },
      });
      return findEvent(tx, eventId);
    });
  }
}

async function findEvent(tx: Tx, eventId: string) {
  const [event] = await tx
    .select({
      id: events.id,
      venueId: events.venueId,
      name: events.name,
      startsAt: events.startsAt,
      status: events.status,
      holdTtlSeconds: events.holdTtlSeconds,
      maxTicketsPerHold: events.maxTicketsPerHold,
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

  return {
    ...event,
    ticketTypes: types.map((type) => ({
      ...type,
      sectionIds: pricedSections.filter((link) => link.ticketTypeId === type.id).map((link) => link.sectionId),
    })),
  };
}
