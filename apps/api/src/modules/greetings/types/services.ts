import type { eventGreetings } from '@/common/db/schema/index.js';

export type GreetingRow = typeof eventGreetings.$inferSelect;
