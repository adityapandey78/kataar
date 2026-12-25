import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from '@/common/db/schema/index.js';

export type Db = NodePgDatabase<typeof schema>;

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface Vacancy {
  isOver: boolean;
  /** Somebody could buy right now if there were places: sales have opened, and nobody has closed or stopped them. */
  isSelling: boolean;
  hasQueue: boolean;
  free: number;
}
