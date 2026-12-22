import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { ENV, type Env } from '@/config/env.js';
import { DB, PG_POOL } from '@/common/db/db.js';
import * as schema from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ENV],
      useFactory: (env: Env) => {
        // ponytail: fixed pool of 20 connections per instance; make it configurable and put PgBouncer in front when
        // cells are sized for production (PLAN.md section 2.1).
        const pool = new Pool({ connectionString: env.DATABASE_URL, max: 20 });
        // An idle client can error (e.g. the server restarts); without a listener that crashes the process.
        pool.on('error', (err) => new Logger('Postgres').error(`Idle client error: ${err.message}`));
        return pool;
      },
    },
    { provide: DB, inject: [PG_POOL], useFactory: (pool: Pool) => drizzle(pool, { schema }) },
    TenantDb,
  ],
  exports: [DB, TenantDb],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
