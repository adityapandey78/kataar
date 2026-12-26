import { webhookDeliveries, webhookQueue } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import type { NewDelivery } from '@/common/types/webhooks.js';

/** Null when this address already has this event. */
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
