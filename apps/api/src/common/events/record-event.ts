import { outboxEvents } from '@/common/db/schema/index.js';
import type { DomainEvent } from '@/common/events/domain-events.js';
import type { Tx } from '@/common/types/db.js';

/** Records an event in the transaction that makes it true: it is published if, and only if, that commits. */
export const recordEvent = async (tx: Tx, event: Omit<DomainEvent, 'id'>): Promise<void> => {
  await tx.insert(outboxEvents).values(event);
};
