import { sql } from 'drizzle-orm';
import type { Tx } from '@/common/types/db.js';

/** For the rest of the transaction, others with this id (of an organization, of an event) that ask for the same wait. Several that count at once would all find room. */
export const lockUntilCommit = (tx: Tx, id: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`);
