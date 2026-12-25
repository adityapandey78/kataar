import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import { DB, PG_POOL, PUBLIC_DB, PUBLIC_POOL, REPORT_DB, REPORT_POOL } from '@/common/db/db.js';
import * as schema from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { ENV, type Env } from '@/config/env.js';

/** Browsing gets a few connections of its own and little time, so however many people browse, holds and checkouts keep theirs. */
const PUBLIC_LIMITS = { max: 4, connectionTimeoutMillis: 2_000, statement_timeout: 2_000 };
/** The same for reports. One query of a large one takes seconds. */
const REPORT_LIMITS = { max: 4, connectionTimeoutMillis: 10_000, statement_timeout: 20_000 };

const openPool = (config: PoolConfig): Pool => {
  const pool = new Pool(config);
  // An idle client can error (e.g. the server restarts); without a listener that crashes the process.
  pool.on('error', (err) => new Logger('Postgres').error(`Idle client error: ${err.message}`));
  return pool;
};

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ENV],
      // ponytail: fixed pools of 20, 4 and 4 connections per instance; make them configurable and put PgBouncer in front when
      // cells are sized for production (PLAN.md section 2.1).
      useFactory: (env: Env) => openPool({ connectionString: env.DATABASE_URL, max: 20 }),
    },
    {
      provide: PUBLIC_POOL,
      inject: [ENV],
      useFactory: (env: Env) => openPool({ connectionString: env.DATABASE_URL, ...PUBLIC_LIMITS }),
    },
    {
      provide: REPORT_POOL,
      inject: [ENV],
      useFactory: (env: Env) => openPool({ connectionString: env.DATABASE_URL, ...REPORT_LIMITS }),
    },
    { provide: DB, inject: [PG_POOL], useFactory: (pool: Pool) => drizzle(pool, { schema }) },
    {
      provide: PUBLIC_DB,
      inject: [PUBLIC_POOL],
      useFactory: (pool: Pool) => drizzle(pool, { schema }),
    },
    {
      provide: REPORT_DB,
      inject: [REPORT_POOL],
      useFactory: (pool: Pool) => drizzle(pool, { schema }),
    },
    TenantDb,
  ],
  exports: [DB, TenantDb],
})
export class DbModule implements OnApplicationShutdown {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(PUBLIC_POOL) private readonly publicPool: Pool,
    @Inject(REPORT_POOL) private readonly reportPool: Pool,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.pool, this.publicPool, this.reportPool].map((pool) => pool.end()));
  }
}
