import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, arrayContains, count, eq, lte } from 'drizzle-orm';
import { WEBHOOK_EVENT, type WebhookMessage } from '@kataar/shared';
import { bookings, tickets, webhookEndpoints } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { DomainEvent } from '@/common/events/domain-events.js';
import type { Tx } from '@/common/types/db.js';
import { queueDelivery } from '@/common/webhooks/queue-delivery.js';
import { ENV, type Env } from '@/config/env.js';
import { followBookingEvents } from '@/worker/helpers/follow-booking-events.js';

/** Writes down, for each booking event, a message to every address that wants to hear of it. `WebhookSender` sends them. */
@Injectable()
export class WebhookFanOut {
  private readonly logger = new Logger('WebhookFanOut');

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly tenantDb: TenantDb,
  ) {}

  run(signal: AbortSignal): Promise<void> {
    return followBookingEvents({
      name: 'webhooks',
      brokers: this.env.KAFKA_BROKERS,
      logger: this.logger,
      signal,
      handle: (event) => this.handle(event),
    });
  }

  private handle(event: DomainEvent): Promise<void> {
    return this.tenantDb.withTenant(event.orgId, async (tx) => {
      const message = await messageOf(tx, event);
      if (!message) {
        return;
      }
      // Shares its lock, so nobody turns an address off halfway. One turned on after it happened does not get it.
      const endpoints = await tx
        .select({ id: webhookEndpoints.id })
        .from(webhookEndpoints)
        .where(
          and(
            arrayContains(webhookEndpoints.events, [event.type]),
            lte(webhookEndpoints.enabledSince, message.createdAt),
          ),
        )
        .for('share');
      const body = JSON.stringify(message);
      for (const { id: endpointId } of endpoints) {
        await queueDelivery(tx, {
          orgId: event.orgId,
          endpointId,
          eventId: event.id,
          type: event.type,
          body,
          createdAt: message.createdAt,
        });
      }
    });
  }
}

const happenedAt = (
  type: DomainEvent['type'],
  { createdAt, cancelledAt }: typeof bookings.$inferSelect,
): Date => {
  switch (type) {
    case WEBHOOK_EVENT.BOOKING_CONFIRMED:
      return createdAt;
    case WEBHOOK_EVENT.BOOKING_CANCELLED:
      return cancelledAt ?? createdAt;
  }
};

/** Ids and amounts, and nothing about the buyer: who may know that asks the API with a key. */
const messageOf = async (
  tx: Tx,
  { id, type, bookingId }: DomainEvent,
): Promise<WebhookMessage | null> => {
  const [booking] = await tx.select().from(bookings).where(eq(bookings.id, bookingId));
  if (!booking) {
    return null;
  }
  const [sold] = await tx
    .select({ count: count() })
    .from(tickets)
    .where(eq(tickets.bookingId, bookingId));
  const { holdId, eventId, totalMinor, currency } = booking;
  return {
    id,
    type,
    createdAt: happenedAt(type, booking),
    data: {
      bookingId,
      orderId: holdId,
      eventId,
      ticketCount: sold?.count ?? 0,
      totalMinor,
      currency,
    },
  };
};
