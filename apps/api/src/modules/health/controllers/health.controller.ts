import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { assertConnected, VALKEY } from '@/common/cache/valkey.module.js';
import { DB } from '@/common/db/db.js';
import type { Db } from '@/common/types/db.js';

@Controller()
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(VALKEY) private readonly valkey: Redis,
  ) {}

  @Get('healthz')
  live() {
    return { status: 'ok' };
  }

  /**
   * Only Postgres decides. Without Valkey most of the API works, and every process misses it at once: a load balancer that takes
   * them all out would make an outage of what is a nuisance.
   */
  @Get('readyz')
  async ready() {
    const [postgres, valkey] = await Promise.allSettled([
      this.db.execute(sql`select 1`),
      this.askValkey(),
    ]);
    const checks = {
      postgres: postgres.status === 'fulfilled',
      valkey: valkey.status === 'fulfilled',
    };
    if (!checks.postgres) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks });
    }
    return { status: 'ok', checks };
  }

  private async askValkey(): Promise<void> {
    assertConnected(this.valkey);
    await this.valkey.ping();
  }
}
