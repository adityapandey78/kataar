import type { webhookDeliveries } from '@/common/db/schema/index.js';

export type NewDelivery = Pick<
  typeof webhookDeliveries.$inferInsert,
  'orgId' | 'endpointId' | 'eventId' | 'type' | 'isRepeat' | 'body' | 'createdAt'
>;
