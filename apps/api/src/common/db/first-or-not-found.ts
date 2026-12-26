import { NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { events } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';

/** The one row that was asked for. Without it the request ends with 404, also for what belongs to somebody else. */
export const firstOrNotFound = <Row>([row]: Row[], what: string): Row => {
  if (row === undefined) {
    throw new NotFoundException(`${what} not found`);
  }
  return row;
};

export const assertEventExists = async (tx: Tx, eventId: string): Promise<void> => {
  firstOrNotFound(
    await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)),
    'Event',
  );
};
