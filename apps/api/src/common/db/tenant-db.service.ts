import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { ConflictError } from '@/common/errors/domain-error.js';
import { DB, type Db, type Tx } from '@/common/db/db.js';

/** Postgres codes for "this transaction lost a race and was rolled back": deadlock, serialization failure, lock timeout. */
const LOST_RACE_CODES = new Set(['40P01', '40001', '55P03']);

/** True when Postgres rolled the transaction back only because of a race, so the same request can simply be retried. */
export function isLostRace(error: unknown): boolean {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ('code' in current && LOST_RACE_CODES.has(String(current.code))) return true;
  }
  return false;
}

@Injectable()
export class TenantDb {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Runs `fn` in a transaction scoped to one organization. Row-level security policies read
   * `app.org_id`, so queries inside can only see and write that org's rows. The setting is
   * transaction-local and disappears on commit or rollback, so pooled connections never leak it.
   */
  async withTenant<T>(orgId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
        return fn(tx);
      });
    } catch (error) {
      if (isLostRace(error)) throw new ConflictError('busy.retry', 'Too many requests changed the same data at once; retry');
      throw error;
    }
  }
}
