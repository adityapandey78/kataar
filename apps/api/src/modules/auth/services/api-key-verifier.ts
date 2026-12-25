import { defaultKeyHasher } from '@better-auth/api-key';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { CLOCK } from '@/common/clock/clock.js';
import { DB } from '@/common/db/db.js';
import { apikey } from '@/common/db/schema/index.js';
import type { Clock } from '@/common/types/clock.js';
import type { Db } from '@/common/types/db.js';
import type { VerifiedKey } from '@/modules/auth/types/services.js';

/** How long a verified key is trusted without another database read. */
const CACHE_TTL_MS = 10_000;

/**
 * Verifies organization API keys on the hot path. The auth library writes `last_request` on every verification,
 * which serializes all traffic of one key on a single row lock (one organizer's server during a flash sale).
 * Here the key is looked up by its hash, cached briefly, and `last_request` is written only on a cache refresh.
 *
 * We use neither per-key usage limits nor per-key permissions; if we ever do, they must be checked here too.
 */
@Injectable()
export class ApiKeyVerifier {
  /** Key hash -> one shared lookup. Concurrent requests with the same key wait for the same database read. */
  private readonly cache = new Map<
    string,
    { lookup: Promise<VerifiedKey | null>; trustedUntil: number }
  >();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async verify(rawKey: string): Promise<VerifiedKey | null> {
    const hash = await defaultKeyHasher(rawKey);
    const now = this.clock.now();
    const cached = this.cache.get(hash);
    if (cached && cached.trustedUntil > now.getTime()) {
      return cached.lookup;
    }

    // ponytail: the cache lives in this process, so on other instances a revoked key keeps working for up to 10 s;
    // broadcast revocations over Valkey pub/sub once more than one API instance runs.
    const lookup = this.lookUp(hash, now);
    this.cache.set(hash, { lookup, trustedUntil: now.getTime() + CACHE_TTL_MS });
    try {
      const key = await lookup;
      // Never remember a miss: a key created a moment later must work at once.
      if (!key) {
        this.cache.delete(hash);
      }
      return key;
    } catch (error) {
      this.cache.delete(hash);
      throw error;
    }
  }

  /** Called when a key is revoked, so this instance stops accepting it immediately. Revocations are rare. */
  forgetAll(): void {
    this.cache.clear();
  }

  private async lookUp(hash: string, now: Date): Promise<VerifiedKey | null> {
    const [key] = await this.db
      .select({
        id: apikey.id,
        orgId: apikey.referenceId,
        enabled: apikey.enabled,
        expiresAt: apikey.expiresAt,
      })
      .from(apikey)
      .where(eq(apikey.key, hash))
      .limit(1);
    const isUsable =
      key !== undefined && key.enabled !== false && (key.expiresAt === null || key.expiresAt > now);
    if (!isUsable) {
      return null;
    }

    await this.db.update(apikey).set({ lastRequest: now }).where(eq(apikey.id, key.id));
    return { keyId: key.id, orgId: key.orgId };
  }
}
