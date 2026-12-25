import type { Tx } from '@/common/db/db.js';
import { webhookDeliveries, webhookQueue } from '@/common/db/schema/index.js';

type NewDelivery = Pick<
  typeof webhookDeliveries.$inferInsert,
  'orgId' | 'endpointId' | 'eventId' | 'type' | 'isRepeat' | 'body' | 'createdAt'
>;

/** Writes a message down to be sent at once. Null when this address already has this event. */
export const queueDelivery = async (tx: Tx, delivery: NewDelivery) => {
  const [created] = await tx
    .insert(webhookDeliveries)
    .values(delivery)
    .onConflictDoNothing()
    .returning();
  if (!created) {
    return null;
  }
  await tx.insert(webhookQueue).values({
    deliveryId: created.id,
    orgId: created.orgId,
    endpointId: created.endpointId,
    dueAt: created.createdAt,
  });
  return created;
};
