import { sql } from 'drizzle-orm';
import type { Tx } from '@/common/types/db.js';

/**
 * From here on this transaction waits for a lock as long as a buyer's page may take, and not longer. For those who wait until the orders of an
 * event are written: during a rush there is always one more, and whoever orders next would wait behind them. They are told to try again (`busy.retry`).
 */
export const setShortLockTimeout = (tx: Tx) => tx.execute(sql`set local lock_timeout = '2s'`);
