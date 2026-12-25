import type { AuditAction, DateScope } from '@kataar/shared';
import type { eventPeople, events } from '@/common/db/schema/index.js';

export type EventAction = Extract<AuditAction, `event.${string}`>;

/** With `DATE_SCOPE.ALL_COMING` also for every other date of its series that is still to come. A pass is no date, and what is cancelled does not come. */
export type WhichDates = DateScope | undefined;

export type Row = typeof eventPeople.$inferSelect;

export type Kind = Row['kind'];

export type Event = typeof events.$inferSelect;
