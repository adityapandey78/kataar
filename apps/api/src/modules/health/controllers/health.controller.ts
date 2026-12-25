import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { DB } from '@/common/db/db.js';
import type { Db } from '@/common/types/db.js';

@Controller()
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(VALKEY) private readonly valkey: Redis,
  ) {}

  /** Liveness: the process is up. */
  @Get('healthz')
  live() {
    return { status: 'ok' };
  }

  /** Readiness: dependencies answer, so the instance can take traffic. */
  @Get('readyz')
  async ready() {
    const [postgres, valkey] = await Promise.allSettled([
      this.db.execute(sql`select 1`),
      this.valkey.ping(),
    ]);
    const checks = {
      postgres: postgres.status === 'fulfilled',
      valkey: valkey.status === 'fulfilled',
    };
    if (!checks.postgres || !checks.valkey) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks });
    }
    return { status: 'ok', checks };
  }
}
