import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../../config/env.js';

/** Injection token for the shared Valkey client (Redis protocol). */
export const VALKEY = Symbol('VALKEY');

/**
 * Counts a hit and returns the new count. The TTL is set only when the counter is created (EXPIRE NX),
 * so a rate-limit window never slides forward while hits keep coming.
 */
export async function incrementWithExpiry(client: Redis, key: string, ttlSeconds: number): Promise<number> {
  const results = await client.multi().incr(key).expire(key, ttlSeconds, 'NX').exec();
  const [incrError, count] = results?.[0] ?? [new Error('Valkey transaction aborted')];
  if (incrError) throw incrError;
  return Number(count);
}

@Global()
@Module({
  providers: [
    {
      provide: VALKEY,
      inject: [ENV],
      useFactory: (env: Env) => new Redis(env.VALKEY_URL, { maxRetriesPerRequest: 2 }),
    },
  ],
  exports: [VALKEY],
})
export class ValkeyModule implements OnApplicationShutdown {
  constructor(@Inject(VALKEY) private readonly client: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client.quit();
  }
}
