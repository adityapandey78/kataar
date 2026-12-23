import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import { ENV, type Env } from '@/config/env.js';
import { DB, PG_POOL, PUBLIC_DB, PUBLIC_POOL } from '@/common/db/db.js';
import * as schema from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';

/** Browsing gets a few connections of its own and little time, so however many people browse, holds and checkouts keep theirs. */
const PUBLIC_LIMITS = { max: 4, connectionTimeoutMillis: 2_000, statement_timeout: 2_000 };

function openPool(config: PoolConfig): Pool {
  const pool = new Pool(config);
  // An idle client can error (e.g. the server restarts); without a listener that crashes the process.
  pool.on('error', (err) => new Logger('Postgres').error(`Idle client error: ${err.message}`));
  return pool;
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ENV],
      // ponytail: fixed pools of 20 and 4 connections per instance; make them configurable and put PgBouncer in front when
      // cells are sized for production (PLAN.md section 2.1).
      useFactory: (env: Env) => openPool({ connectionString: env.DATABASE_URL, max: 20 }),
    },
    { provide: PUBLIC_POOL, inject: [ENV], useFactory: (env: Env) => openPool({ connectionString: env.DATABASE_URL, ...PUBLIC_LIMITS }) },
    { provide: DB, inject: [PG_POOL], useFactory: (pool: Pool) => drizzle(pool, { schema }) },
    { provide: PUBLIC_DB, inject: [PUBLIC_POOL], useFactory: (pool: Pool) => drizzle(pool, { schema }) },
    TenantDb,
  ],
  exports: [DB, TenantDb],
})
export class DbModule implements OnApplicationShutdown {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(PUBLIC_POOL) private readonly publicPool: Pool,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.pool.end(), this.publicPool.end()]);
  }
}
