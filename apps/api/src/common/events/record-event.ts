import type { Tx } from '../db/db.js';
import { outboxEvents } from '../db/schema/index.js';
import type { DomainEvent } from './domain-events.js';

/** Records an event in the transaction that makes it true: it is published if, and only if, that commits. */
export async function recordEvent(tx: Tx, event: Omit<DomainEvent, 'id'>): Promise<void> {
  await tx.insert(outboxEvents).values(event);
}
