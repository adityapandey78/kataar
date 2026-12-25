import { sql } from 'drizzle-orm';
import type { Tx } from '@/common/db/db.js';

/** For the rest of the transaction, others of this organization that ask for the same wait. Several that count at once would all find room. */
export const oneAtATime = (tx: Tx, orgId: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${orgId}, 0))`);
