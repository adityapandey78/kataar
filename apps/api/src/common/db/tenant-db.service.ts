import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DB, type Db, type Tx } from './db.js';

@Injectable()
export class TenantDb {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Runs `fn` in a transaction scoped to one organization. Row-level security policies read
   * `app.org_id`, so queries inside can only see and write that org's rows. The setting is
   * transaction-local and disappears on commit or rollback, so pooled connections never leak it.
   */
  withTenant<T>(orgId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
      return fn(tx);
    });
  }
}
