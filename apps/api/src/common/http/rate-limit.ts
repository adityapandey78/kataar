import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { incrementWithExpiry } from '@/common/cache/valkey.module.js';
import { describeError } from '@/common/errors/describe-error.js';

const WINDOW_SECONDS = 60;
const logger = new Logger('RateLimit');

/**
 * Counts one request under `key`, and answers how many seconds the caller has to wait: 0 while it is within `limit` per minute
 * (0: no limit).
 * ponytail: one fixed window, so around its end a caller can send twice the limit; a sliding one if that ever hurts.
 */
export async function countRequest(valkey: Redis, key: string, limit: number): Promise<number> {
  if (limit === 0) return 0;
  try {
    // While it reconnects, the client would hold every request for up to 15 seconds before it gives up.
    if (valkey.status !== 'ready') throw new Error('Valkey is not connected');
    const count = await incrementWithExpiry(valkey, key, WINDOW_SECONDS);
    if (count <= limit) return 0;
    return Math.max(1, await valkey.ttl(key));
  } catch (error) {
    // Fail open: a Valkey hiccup must not take the whole API down.
    logger.warn(`Rate limit check skipped: ${describeError(error)}`);
    return 0;
  }
}

/** What a refused caller reads. Goes with status 429 and a `retry-after` header. */
export const tooManyRequests = (message: string) => ({ statusCode: 429, code: 'rate_limited', message });
