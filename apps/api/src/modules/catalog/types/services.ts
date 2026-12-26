import type { AuditAction, DateScope } from '@kataar/shared';
import type { eventPeople, events } from '@/common/db/schema/index.js';
import type { toEventColumns } from '@/modules/catalog/helpers/event-columns.js';

export type EventAction = Extract<AuditAction, `event.${string}`>;

export type VenueAction = Extract<AuditAction, `venue.${string}`>;

/** Left out: this event alone. With `DATE_SCOPE.ALL_COMING` also every other date of its series that is still to come. A pass is no date, and what is cancelled does not come. */
export type WhichDates = DateScope | undefined;

export type PersonRow = typeof eventPeople.$inferSelect;

export type EventRow = typeof events.$inferSelect;

export type EventColumns = ReturnType<typeof toEventColumns>;
