import type { webhookDeliveries, webhookEndpoints } from '@/common/db/schema/index.js';

export type Delivery = typeof webhookDeliveries.$inferSelect;

export type Endpoint = typeof webhookEndpoints.$inferSelect;
