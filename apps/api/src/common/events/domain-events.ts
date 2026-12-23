import { z } from 'zod';
import { WEBHOOK_EVENTS } from '@kataar/shared';

/** All of them are offered to organizers so far. The first one that is only for us gets a list of its own here. */
export const DOMAIN_EVENT_TYPES = WEBHOOK_EVENTS;

/** The topic every booking event goes to, keyed by booking so one booking's events stay in order. */
export const BOOKING_EVENTS_TOPIC = 'kataar.booking-events.v1';

/** Carries ids only: consumers read the current data, and no personal data sits in Kafka. */
export const domainEventSchema = z.object({
  id: z.uuid(),
  orgId: z.uuid(),
  type: z.enum(DOMAIN_EVENT_TYPES),
  bookingId: z.uuid(),
});

export type DomainEvent = z.infer<typeof domainEventSchema>;
