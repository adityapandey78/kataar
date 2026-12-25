import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { assertConnected, incrementWithExpiry } from '@/common/cache/valkey.module.js';
import { describeError } from '@/common/errors/describe-error.js';

const MINUTE = 60;
const logger = new Logger('RateLimit');

/**
 * Counts one request under `key`, and answers how many seconds the caller has to wait: 0 while it is within `limit` in a
 * window of so many seconds (0: no limit).
 * ponytail: one fixed window, so around its end a caller can send twice the limit; a sliding one if that ever hurts.
 */
export const countRequest = async (
  valkey: Redis,
  key: string,
  limit: number,
  windowSeconds = MINUTE,
): Promise<number> => {
  if (limit === 0) {
    return 0;
  }
  try {
    assertConnected(valkey);
    const count = await incrementWithExpiry(valkey, key, windowSeconds);
    if (count <= limit) {
      return 0;
    }
    return Math.max(1, await valkey.ttl(key));
  } catch (error) {
    // Fail open: a Valkey hiccup must not take the whole API down.
    logger.warn(`Rate limit check skipped: ${describeError(error)}`);
    return 0;
  }
};

/** What a refused caller reads. Goes with status 429 and a `retry-after` header. */
export const tooManyRequests = (message: string) => ({
  statusCode: 429,
  code: 'rate_limited',
  message,
});
